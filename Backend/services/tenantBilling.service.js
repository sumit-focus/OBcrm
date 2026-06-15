const BillingProfile = require('../models/BillingProfile');
const Company = require('../models/Company');
const Subscription = require('../models/Subscription');
const TenantBillingInvoice = require('../models/TenantBillingInvoice');
const { clearSubscriptionCache } = require('./subscription.service');

const ACTIVE_SUBSCRIPTION_STATUSES = new Set(['trial', 'active', 'past_due']);

const normalizeDateValue = (value) => {
  if (!value) {
    return null;
  }

  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
};

const normalizeInvoiceStatus = (status, dueDate) => {
  const normalized = String(status || '')
    .trim()
    .toLowerCase();

  if (normalized === 'draft' || normalized === 'due') {
    return 'pending';
  }
  if (normalized === 'failed' || normalized === 'past_due') {
    return 'overdue';
  }

  if (['pending', 'paid', 'overdue', 'void'].includes(normalized)) {
    return normalized;
  }

  const resolvedDueDate = normalizeDateValue(dueDate);
  return resolvedDueDate && resolvedDueDate.getTime() < Date.now() ? 'overdue' : 'pending';
};

const buildInvoicePeriodLabel = ({ billingPeriodLabel, billingPeriodStart, billingPeriodEnd }) => {
  if (String(billingPeriodLabel || '').trim()) {
    return String(billingPeriodLabel).trim();
  }

  const start = normalizeDateValue(billingPeriodStart);
  const end = normalizeDateValue(billingPeriodEnd);

  if (start && end) {
    return `${start.toISOString().slice(0, 10)} to ${end.toISOString().slice(0, 10)}`;
  }

  if (start) {
    return `${start.toISOString().slice(0, 10)} onward`;
  }

  return '';
};

const mapInvoiceToPaymentHistory = (invoice) => ({
  amount: Number(invoice.amount || 0),
  currency: invoice.currency || 'USD',
  status: invoice.status,
  invoiceNumber: invoice.invoiceNumber || '',
  providerInvoiceId: '',
  hostedInvoiceUrl: '',
  dueAt: invoice.dueDate || null,
  paidAt: invoice.paidAt || null,
  notes: invoice.notes || '',
});

const buildInvoiceSummary = (invoices = []) =>
  invoices.reduce(
    (accumulator, invoice) => {
      const amount = Number(invoice.amount || 0);
      accumulator.total += amount;

      if (invoice.status === 'paid') {
        accumulator.paid += amount;
        accumulator.paidCount += 1;
      }

      if (invoice.status === 'pending') {
        accumulator.pending += amount;
        accumulator.pendingCount += 1;
      }

      if (invoice.status === 'overdue') {
        accumulator.overdue += amount;
        accumulator.overdueCount += 1;
      }

      if (invoice.status === 'void') {
        accumulator.voidCount += 1;
      }

      return accumulator;
    },
    {
      total: 0,
      paid: 0,
      pending: 0,
      overdue: 0,
      paidCount: 0,
      pendingCount: 0,
      overdueCount: 0,
      voidCount: 0,
    }
  );

const ensureBillingProfile = async (company) => {
  if (!company?._id) {
    return null;
  }

  return BillingProfile.findOneAndUpdate(
    { companyId: company._id },
    {
      $setOnInsert: {
        companyId: company._id,
      },
      $set: {
        billingEmail:
          company.billing?.billingEmail || company.adminContact?.email || company.email || undefined,
        currency: company.settings?.currency || company.billing?.currency || 'USD',
        billingCycle: company.subscription?.billingCycle || 'monthly',
        status:
          company.subscription?.status === 'past_due'
            ? 'past_due'
            : company.isPaused
              ? 'suspended'
              : 'active',
      },
    },
    { new: true, upsert: true, setDefaultsOnInsert: true }
  );
};

const generateInvoiceNumber = async (companyId) => {
  const prefix = `SUB-${new Date().getFullYear()}`;

  for (let attempt = 0; attempt < 10; attempt += 1) {
    const count = await TenantBillingInvoice.countDocuments({ companyId });
    const invoiceNumber = `${prefix}-${String(count + attempt + 1).padStart(4, '0')}`;
    const existing = await TenantBillingInvoice.findOne({ companyId, invoiceNumber })
      .select('_id')
      .lean();

    if (!existing) {
      return invoiceNumber;
    }
  }

  throw new Error('Failed to generate a unique subscription invoice number');
};

const getTenantBillingInvoices = async (companyId, { limit = 50 } = {}) =>
  TenantBillingInvoice.find({ companyId })
    .sort({ dueDate: -1, createdAt: -1 })
    .limit(limit)
    .lean();

const syncTenantBillingState = async (companyId) => {
  const [company, subscription, invoices] = await Promise.all([
    Company.findById(companyId),
    Subscription.findOne({ companyId }),
    TenantBillingInvoice.find({ companyId }).sort({ dueDate: -1, createdAt: -1 }),
  ]);

  if (!company || !subscription) {
    return {
      summary: buildInvoiceSummary([]),
      invoices: [],
      billingProfile: null,
    };
  }

  const summary = buildInvoiceSummary(invoices);
  const paymentHistory = invoices.slice(0, 20).map(mapInvoiceToPaymentHistory);
  const openInvoice = [...invoices]
    .filter((invoice) => ['pending', 'overdue'].includes(invoice.status))
    .sort((left, right) => {
      const leftDue = normalizeDateValue(left.dueDate)?.getTime() || 0;
      const rightDue = normalizeDateValue(right.dueDate)?.getTime() || 0;
      return leftDue - rightDue;
    })[0];
  const activeStatusFallback =
    subscription.status === 'trial' ||
    (subscription.trialEndsAt && subscription.trialEndsAt.getTime() > Date.now())
      ? 'trial'
      : 'active';

  if (summary.overdueCount > 0) {
    subscription.paymentStatus = 'past_due';
    if (ACTIVE_SUBSCRIPTION_STATUSES.has(subscription.status)) {
      subscription.status = 'past_due';
    }
  } else if (summary.pendingCount > 0) {
    subscription.paymentStatus = 'pending';
    if (subscription.status === 'past_due') {
      subscription.status = activeStatusFallback;
    }
  } else if (summary.paidCount > 0) {
    subscription.paymentStatus = 'paid';
    if (subscription.status === 'past_due') {
      subscription.status = activeStatusFallback;
    }
  }

  subscription.provider = 'manual_invoice';
  subscription.paymentHistory = paymentHistory;
  subscription.nextInvoiceDate = openInvoice?.dueDate || null;
  subscription.renewalDate = openInvoice?.dueDate || subscription.renewalDate || null;

  await subscription.save();
  clearSubscriptionCache(companyId);

  company.subscription = {
    ...(company.subscription?.toObject ? company.subscription.toObject() : company.subscription || {}),
    status:
      subscription.status === 'inactive'
        ? 'suspended'
        : subscription.status === 'active'
          ? 'active'
          : subscription.status,
    nextBillingDate: subscription.nextInvoiceDate || null,
  };
  company.billing = {
    ...(company.billing?.toObject ? company.billing.toObject() : company.billing || {}),
    billingEmail:
      company.billing?.billingEmail || company.adminContact?.email || company.email || undefined,
    paymentMethod: 'invoice',
    nextBillingDate: subscription.nextInvoiceDate || null,
    paymentHistory,
  };

  if (subscription.status === 'inactive') {
    company.isActive = false;
    company.isPaused = true;
  } else if (subscription.status === 'cancelled') {
    company.isActive = false;
  } else {
    company.isActive = true;
    company.isPaused = false;
  }

  company.pauseReason = subscription.suspensionReason || company.pauseReason || '';
  await company.save();

  const billingProfile = await ensureBillingProfile(company);

  return {
    summary,
    invoices,
    billingProfile,
  };
};

const createTenantBillingInvoice = async ({
  companyId,
  payload = {},
  actorUserId = null,
  idempotencyKey = null,
}) => {
  const [company, subscription] = await Promise.all([
    Company.findById(companyId),
    Subscription.findOne({ companyId }),
  ]);

  if (!company || !subscription) {
    throw new Error('Tenant billing context not found');
  }

  // If an idempotency key is supplied, return the prior invoice instead of creating a duplicate.
  const sanitizedIdempotencyKey = idempotencyKey
    ? String(idempotencyKey).trim().slice(0, 120)
    : '';
  if (sanitizedIdempotencyKey) {
    const existing = await TenantBillingInvoice.findOne({
      companyId,
      'metadata.idempotencyKey': sanitizedIdempotencyKey,
    });
    if (existing) {
      const synced = await syncTenantBillingState(companyId);
      return {
        invoice: existing,
        billingProfile: synced.billingProfile,
        summary: synced.summary,
        replayed: true,
      };
    }
  }

  const billingProfile = await ensureBillingProfile(company);
  const dueDate =
    normalizeDateValue(payload.dueDate) ||
    normalizeDateValue(payload.renewalDate) ||
    (() => {
      const base = new Date();
      base.setDate(base.getDate() + Number(billingProfile?.paymentTermsDays || 30));
      return base;
    })();
  const status = normalizeInvoiceStatus(payload.status, dueDate);
  const invoiceNumber = String(payload.invoiceNumber || '').trim().toUpperCase()
    || (await generateInvoiceNumber(companyId));

  const invoice = await TenantBillingInvoice.create({
    companyId,
    subscriptionId: subscription._id,
    createdByUser: actorUserId,
    updatedByUser: actorUserId,
    invoiceNumber,
    planKey: String(payload.planKey || subscription.plan || 'starter').trim().toLowerCase(),
    planName: String(payload.planName || '').trim(),
    amount: Number(payload.amount || 0),
    currency: String(
      payload.currency || billingProfile?.currency || company.settings?.currency || 'USD'
    )
      .trim()
      .toUpperCase(),
    billingPeriodStart: normalizeDateValue(payload.billingPeriodStart),
    billingPeriodEnd: normalizeDateValue(payload.billingPeriodEnd),
    billingPeriodLabel: buildInvoicePeriodLabel(payload),
    issuedAt: normalizeDateValue(payload.issuedAt) || new Date(),
    dueDate,
    paidAt:
      status === 'paid'
        ? normalizeDateValue(payload.paidAt) || new Date()
        : normalizeDateValue(payload.paidAt),
    status,
    notes: String(payload.notes || '').trim(),
    metadata: {
      ...(payload.metadata && typeof payload.metadata === 'object' ? payload.metadata : {}),
      ...(sanitizedIdempotencyKey ? { idempotencyKey: sanitizedIdempotencyKey } : {}),
    },
  });

  const synced = await syncTenantBillingState(companyId);

  return {
    invoice,
    billingProfile: synced.billingProfile,
    summary: synced.summary,
  };
};

const updateTenantBillingInvoice = async ({
  companyId,
  invoiceId,
  payload = {},
  actorUserId = null,
}) => {
  const invoice = await TenantBillingInvoice.findOne({
    _id: invoiceId,
    companyId,
  });

  if (!invoice) {
    throw new Error('Tenant invoice not found');
  }

  if (typeof payload.amount !== 'undefined') {
    invoice.amount = Number(payload.amount || 0);
  }
  if (typeof payload.currency === 'string' && payload.currency.trim()) {
    invoice.currency = payload.currency.trim().toUpperCase();
  }
  if (typeof payload.planKey === 'string' && payload.planKey.trim()) {
    invoice.planKey = payload.planKey.trim().toLowerCase();
  }
  if (typeof payload.planName === 'string') {
    invoice.planName = payload.planName.trim();
  }
  if (typeof payload.invoiceNumber === 'string' && payload.invoiceNumber.trim()) {
    invoice.invoiceNumber = payload.invoiceNumber.trim().toUpperCase();
  }

  const dueDate = normalizeDateValue(payload.dueDate);
  if (dueDate) {
    invoice.dueDate = dueDate;
  }

  if (typeof payload.billingPeriodLabel === 'string') {
    invoice.billingPeriodLabel = buildInvoicePeriodLabel({
      ...invoice.toObject(),
      billingPeriodLabel: payload.billingPeriodLabel,
    });
  }

  const billingPeriodStart = normalizeDateValue(payload.billingPeriodStart);
  if (billingPeriodStart) {
    invoice.billingPeriodStart = billingPeriodStart;
  }
  const billingPeriodEnd = normalizeDateValue(payload.billingPeriodEnd);
  if (billingPeriodEnd) {
    invoice.billingPeriodEnd = billingPeriodEnd;
  }

  if (typeof payload.notes === 'string') {
    invoice.notes = payload.notes.trim();
  }

  if (payload.metadata && typeof payload.metadata === 'object') {
    invoice.metadata = {
      ...(invoice.metadata || {}),
      ...payload.metadata,
    };
  }

  const status = normalizeInvoiceStatus(payload.status || invoice.status, payload.dueDate || invoice.dueDate);
  invoice.status = status;
  invoice.paidAt =
    status === 'paid'
      ? normalizeDateValue(payload.paidAt) || invoice.paidAt || new Date()
      : normalizeDateValue(payload.paidAt) || null;
  invoice.updatedByUser = actorUserId;

  await invoice.save();

  const synced = await syncTenantBillingState(companyId);

  return {
    invoice,
    billingProfile: synced.billingProfile,
    summary: synced.summary,
  };
};

module.exports = {
  buildInvoiceSummary,
  createTenantBillingInvoice,
  getTenantBillingInvoices,
  normalizeDateValue,
  normalizeInvoiceStatus,
  syncTenantBillingState,
  updateTenantBillingInvoice,
};
