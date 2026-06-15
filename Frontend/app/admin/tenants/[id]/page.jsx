'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import {
  AlertTriangle,
  BadgeCheck,
  CreditCard,
  Globe2,
  Send,
  ShieldAlert,
  Sparkles,
  Users,
} from 'lucide-react';
import {
  ErrorState,
  LoadingState,
  MetricCard,
  StatusPill,
  formatCurrency,
  formatDate,
  formatDateTime,
} from '@/components/app/shared.js';
import { useAuth } from '@/context/AuthContext';
import { superAdminAPI } from '@/services/api';
import { useTenantStore } from '@/context/AppDataStore';
import { useConfirm } from '@/components/ConfirmProvider';

const TABS = [
  ['overview', 'Overview'],
  ['branches', 'Branches'],
  ['users', 'Users'],
  ['subscription', 'Subscription'],
  ['workflow', 'Workflow & Template'],
  ['forms', 'Forms & QR'],
  ['website', 'Website'],
  ['billing', 'Billing'],
  ['audit', 'Audit Logs'],
];

const FEATURE_FLAG_FIELDS = [
  ['reports', 'Reports'],
  ['publicForms', 'Public Forms'],
  ['websiteIntegration', 'Website Integrations'],
  ['qrForms', 'QR Forms'],
  ['automations', 'Automations'],
  ['advancedWorkflows', 'Advanced Workflows'],
  ['customBranding', 'Custom Branding'],
  ['bulkImports', 'Bulk Imports'],
  ['notifications', 'Notifications'],
  ['transfers', 'Transfers'],
  ['commissions', 'Commissions'],
  ['billing', 'Billing'],
  ['aiSetupAssistant', 'AI Setup Assistant'],
  ['premiumAnalytics', 'Premium Analytics'],
];

const inputClassName =
  'w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-900 outline-none transition focus:border-teal-500 focus:bg-white';

export default function SuperAdminTenantDetailPage() {
  const { id } = useParams();
  const router = useRouter();
  const searchParams = useSearchParams();
  const { login } = useAuth();
  const confirm = useConfirm();
  const [saving, setSaving] = useState(false);
  const [actionError, setActionError] = useState('');
  const [actionNotice, setActionNotice] = useState('');
  const [activeTab, setActiveTab] = useState(searchParams.get('tab') || 'overview');
  const [selectedTemplateKey, setSelectedTemplateKey] = useState('');
  const [manualInvoiceForm, setManualInvoiceForm] = useState({
    invoiceNumber: '',
    amount: '',
    currency: 'USD',
    status: 'pending',
    planKey: '',
    billingPeriodLabel: '',
    dueAt: '',
    notes: '',
  });
  const [subscriptionForm, setSubscriptionForm] = useState({
    plan: '',
    status: '',
    paymentStatus: 'pending',
    billingCycle: 'monthly',
    userLimit: 0,
    branchLimit: 0,
    storageLimitGb: 0,
    documentLimit: 0,
    leadLimitMonthly: 0,
    applicationLimitMonthly: 0,
    trialStartedAt: '',
    trialEndsAt: '',
    renewalDate: '',
    nextInvoiceDate: '',
    suspensionReason: '',
    featureAccess: FEATURE_FLAG_FIELDS.reduce((accumulator, [key]) => {
      accumulator[key] = false;
      return accumulator;
    }, {}),
  });
  const {
    tenantDetail: detail,
    loadingTenantDetail,
    error: storeError,
    loadTenantDetail,
  } = useTenantStore();

  const loadDetail = useCallback(async () => {
    setActionError('');
    try {
      const payload = await loadTenantDetail(id);
      setSubscriptionForm({
        plan: payload?.subscription?.plan || '',
        status: payload?.subscription?.status || '',
        paymentStatus: payload?.subscription?.paymentStatus || 'pending',
        billingCycle: payload?.subscription?.billingCycle || 'monthly',
        userLimit: payload?.subscription?.userLimit || 0,
        branchLimit: payload?.subscription?.branchLimit || 0,
        storageLimitGb: payload?.subscription?.storageLimitGb || 0,
        documentLimit: payload?.subscription?.documentLimit || 0,
        leadLimitMonthly: payload?.subscription?.leadLimitMonthly || 0,
        applicationLimitMonthly: payload?.subscription?.applicationLimitMonthly || 0,
        trialStartedAt: payload?.subscription?.trialStartedAt
          ? new Date(payload.subscription.trialStartedAt).toISOString().slice(0, 10)
          : '',
        trialEndsAt: payload?.subscription?.trialEndsAt
          ? new Date(payload.subscription.trialEndsAt).toISOString().slice(0, 10)
          : '',
        renewalDate: payload?.subscription?.renewalDate
          ? new Date(payload.subscription.renewalDate).toISOString().slice(0, 10)
          : '',
        nextInvoiceDate: payload?.subscription?.nextInvoiceDate
          ? new Date(payload.subscription.nextInvoiceDate).toISOString().slice(0, 10)
          : '',
        suspensionReason: payload?.subscription?.suspensionReason || '',
        featureAccess: FEATURE_FLAG_FIELDS.reduce((accumulator, [key]) => {
          accumulator[key] = Boolean(payload?.subscription?.featureAccess?.[key]);
          return accumulator;
        }, {}),
      });
      setSelectedTemplateKey(payload?.templates?.[0]?.key || '');
      setManualInvoiceForm((current) => ({
        ...current,
        planKey: payload?.subscription?.plan || current.planKey,
        currency: payload?.billingProfile?.currency || current.currency || 'USD',
      }));
    } catch (requestError) {
      return;
    }
  }, [id, loadTenantDetail]);

  useEffect(() => {
    loadDetail().catch(() => {});
  }, [loadDetail]);

  const error = actionError || storeError;
  const adminInvite = detail?.adminInvite || null;
  const inviteStatusLabel =
    {
      pending: 'Pending',
      delivery_failed: 'Delivery failed',
      expired: 'Expired',
      used: 'Accepted',
      replaced: 'Replaced',
      missing: 'Missing',
    }[adminInvite?.state] || 'Unknown';
  const inviteTone =
    adminInvite?.state === 'used'
      ? 'completed'
      : adminInvite?.state === 'pending'
        ? 'due_today'
        : adminInvite?.state === 'delivery_failed'
          ? 'overdue'
          : adminInvite?.state === 'expired'
            ? 'overdue'
            : adminInvite?.state === 'replaced'
              ? 'pending'
              : 'pending';
  const resendEligibility = adminInvite?.resendEligibility || null;
  const deliveryErrorSummary =
    adminInvite?.deliveryErrorSummary ||
    adminInvite?.delivery?.errorMessageSafe ||
    adminInvite?.delivery?.errorMessage ||
    '';
  const resendDisabled =
    saving || adminInvite?.state === 'used' || resendEligibility?.canResendNow === false;
  const resendStatusLabel =
    resendEligibility?.state === 'cooldown_active'
      ? 'Cooldown active'
      : resendEligibility?.state === 'daily_limit_reached'
        ? 'Daily limit reached'
        : resendEligibility?.state === 'invite_already_used'
          ? 'Invite already accepted'
          : 'Can resend now';
  const resendStatusTone =
    resendEligibility?.state === 'can_resend_now' ? 'completed' : 'pending';
  const resendGuidance =
    resendEligibility?.state === 'cooldown_active'
      ? `A fresh invite was just sent. Resend unlocks after ${
          resendEligibility?.canRetryAt
            ? formatDateTime(resendEligibility.canRetryAt)
            : 'the cooldown window'
        }.`
      : resendEligibility?.state === 'daily_limit_reached'
        ? `This tenant admin invite hit the 24-hour safety limit of ${
            resendEligibility?.dailyLimit || 0
          } sends.`
        : adminInvite?.state === 'used'
          ? 'This invite has already been accepted. Use password recovery if access needs to be restored.'
          : 'A fresh secure invite can be sent now. Older pending invites are revoked automatically.';

  const metrics = useMemo(
    () => [
      {
        label: 'Active Users',
        value: detail?.subscription?.usage?.activeUsers || 0,
        helper: `${detail?.subscription?.userLimit || 0} allowed by plan`,
        icon: Users,
        accent: 'bg-slate-900',
      },
      {
        label: 'Branches',
        value: detail?.subscription?.usage?.branches || 0,
        helper: `${detail?.subscription?.branchLimit || 0} allowed by plan`,
        icon: Globe2,
        accent: 'bg-sky-600',
      },
      {
        label: 'Workflows',
        value: detail?.workflows?.length || 0,
        helper: 'Country-aware operation rules',
        icon: Sparkles,
        accent: 'bg-teal-600',
      },
      {
        label: 'Health',
        value: `${detail?.health?.score || 0}/100`,
        helper: detail?.health?.warnings?.length
          ? `${detail.health.warnings.length} warnings`
          : 'Healthy setup',
        icon: BadgeCheck,
        accent: 'bg-emerald-600',
      },
    ],
    [detail]
  );
  const tenantInvoices = detail?.tenantInvoices || [];
  const tenantInvoiceSummary = detail?.tenantInvoiceSummary || {
    paid: 0,
    pending: 0,
    overdue: 0,
    paidCount: 0,
    pendingCount: 0,
    overdueCount: 0,
  };

  const handleImpersonate = async () => {
    setSaving(true);
    setActionError('');
    try {
      const response = await superAdminAPI.impersonateTenant(id);
      await login(response.data?.data);
      router.push('/tenant/dashboard');
    } catch (requestError) {
      setActionError(
        requestError?.response?.data?.message ||
          requestError?.message ||
          'Failed to impersonate tenant.'
      );
    } finally {
      setSaving(false);
    }
  };

  const toggleStatus = async () => {
    const isCurrentlySuspended = detail?.tenant?.status === 'suspended';
    const nextStatus = isCurrentlySuspended ? 'active' : 'suspended';

    if (!isCurrentlySuspended) {
      const ok = await confirm({
        title: `Suspend ${detail?.tenant?.name || 'this tenant'}?`,
        message:
          'Suspending blocks all users in this tenant from logging in and freezes outbound automations. Active subscriptions are not cancelled. You can reactivate at any time.',
        confirmText: 'Suspend tenant',
        cancelText: 'Keep active',
        variant: 'danger',
      });
      if (!ok) return;
    }

    setSaving(true);
    setActionError('');
    try {
      await superAdminAPI.updateTenantStatus(id, { status: nextStatus });
      await loadDetail();
    } catch (requestError) {
      setActionError(
        requestError?.response?.data?.message ||
          requestError?.message ||
          'Failed to update tenant status.'
      );
    } finally {
      setSaving(false);
    }
  };

  const saveSubscription = async (event) => {
    event.preventDefault();
    setSaving(true);
    setActionError('');
    try {
      await superAdminAPI.updateTenantSubscription(id, {
        ...subscriptionForm,
        userLimit: Number(subscriptionForm.userLimit || 0),
        branchLimit: Number(subscriptionForm.branchLimit || 0),
        storageLimitGb: Number(subscriptionForm.storageLimitGb || 0),
        documentLimit: Number(subscriptionForm.documentLimit || 0),
        leadLimitMonthly: Number(subscriptionForm.leadLimitMonthly || 0),
        applicationLimitMonthly: Number(subscriptionForm.applicationLimitMonthly || 0),
        featureAccess: subscriptionForm.featureAccess,
      });
      await loadDetail();
    } catch (requestError) {
      setActionError(
        requestError?.response?.data?.message ||
          requestError?.message ||
          'Failed to save subscription.'
      );
    } finally {
      setSaving(false);
    }
  };

  const addManualInvoice = async (event) => {
    event.preventDefault();
    setSaving(true);
    setActionError('');
    try {
      await superAdminAPI.createTenantInvoice(id, {
        invoiceNumber: manualInvoiceForm.invoiceNumber,
        amount: Number(manualInvoiceForm.amount || 0),
        currency: manualInvoiceForm.currency || 'USD',
        status: manualInvoiceForm.status || 'pending',
        planKey: manualInvoiceForm.planKey || detail?.subscription?.plan || '',
        planName: detail?.subscription?.planConfig?.name || detail?.subscription?.plan || '',
        billingPeriodLabel: manualInvoiceForm.billingPeriodLabel || '',
        dueDate: manualInvoiceForm.dueAt || null,
        notes: manualInvoiceForm.notes || '',
      });
      setManualInvoiceForm({
        invoiceNumber: '',
        amount: '',
        currency: 'USD',
        status: 'pending',
        planKey: detail?.subscription?.plan || '',
        billingPeriodLabel: '',
        dueAt: '',
        notes: '',
      });
      await loadDetail();
    } catch (requestError) {
      setActionError(
        requestError?.response?.data?.message ||
          requestError?.message ||
          'Failed to add manual invoice.'
      );
    } finally {
      setSaving(false);
    }
  };

  const updateInvoiceStatus = async (invoiceId, status) => {
    setSaving(true);
    setActionError('');
    try {
      await superAdminAPI.updateTenantInvoice(id, invoiceId, { status });
      await loadDetail();
    } catch (requestError) {
      setActionError(
        requestError?.response?.data?.message ||
          requestError?.message ||
          'Failed to update tenant invoice.'
      );
    } finally {
      setSaving(false);
    }
  };

  const applyTemplate = async () => {
    if (!selectedTemplateKey) return;
    setSaving(true);
    setActionError('');
    try {
      await superAdminAPI.applyTemplate(id, selectedTemplateKey);
      await loadDetail();
    } catch (requestError) {
      setActionError(
        requestError?.response?.data?.message ||
          requestError?.message ||
          'Failed to apply template.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleResendInvite = async () => {
    setSaving(true);
    setActionError('');
    setActionNotice('');
    try {
      const response = await superAdminAPI.resendTenantInvite(id);
      setActionNotice(
        response?.data?.message || 'Tenant admin invite resend completed.'
      );
      await loadDetail();
    } catch (requestError) {
      setActionError(
        requestError?.response?.data?.message ||
          requestError?.message ||
          'Failed to resend the tenant admin invite.'
      );
    } finally {
      setSaving(false);
    }
  };

  if (loadingTenantDetail) {
    return <LoadingState label="Loading tenant workspace..." />;
  }

  return (
    <div className="space-y-8">
      {actionNotice ? (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          {actionNotice}
        </div>
      ) : null}
      {error ? <ErrorState message={error} onRetry={loadDetail} /> : null}

      <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-col gap-6 xl:flex-row xl:items-start xl:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
              Tenant Detail
            </p>
            <h1 className="mt-2 text-3xl font-semibold tracking-tight text-slate-950">
              {detail?.tenant?.name}
            </h1>
            <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600">
              {detail?.tenant?.description || 'Commercial tenant workspace and configuration health.'}
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <StatusPill
                tone={
                  detail?.tenant?.status === 'active'
                    ? 'completed'
                    : detail?.tenant?.status === 'trial'
                      ? 'due_today'
                      : 'overdue'
                }
              >
                {detail?.tenant?.status || 'unknown'}
              </StatusPill>
              <StatusPill tone="pending">{detail?.subscription?.plan || 'Plan not set'}</StatusPill>
              <StatusPill tone="converted">{detail?.subscription?.status || 'Status not set'}</StatusPill>
            </div>
          </div>
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={handleImpersonate}
              disabled={saving}
              className="rounded-xl bg-slate-900 px-4 py-3 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60"
            >
              Impersonate
            </button>
            <button
              type="button"
              onClick={toggleStatus}
              disabled={saving}
              className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-100 disabled:opacity-60"
            >
              {detail?.tenant?.status === 'suspended' ? 'Activate' : 'Suspend'}
            </button>
            <Link
              href="/platform/tenants"
              className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-100"
            >
              Back
            </Link>
          </div>
        </div>
      </section>

      <div className="grid gap-4 xl:grid-cols-4">
        {metrics.map((metric) => (
          <MetricCard key={metric.label} {...metric} />
        ))}
      </div>

      <div className="grid gap-6 xl:grid-cols-[1fr_320px]">
        <section className="space-y-6">
          <div className="flex flex-wrap gap-2 rounded-3xl border border-slate-200 bg-white p-4 shadow-sm">
            {TABS.map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setActiveTab(key)}
                className={`rounded-full px-4 py-2 text-xs font-semibold uppercase tracking-[0.18em] transition ${
                  activeTab === key
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
            {activeTab === 'overview' ? (
              <div className="grid gap-4 md:grid-cols-2">
                <div className="rounded-2xl bg-slate-50 p-4">
                  <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">Company Email</p>
                  <p className="mt-2 text-sm font-semibold text-slate-900">{detail?.tenant?.email}</p>
                </div>
                <div className="rounded-2xl bg-slate-50 p-4">
                  <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">Created</p>
                  <p className="mt-2 text-sm font-semibold text-slate-900">{formatDateTime(detail?.tenant?.createdAt)}</p>
                </div>
                <div className="rounded-2xl bg-slate-50 p-4">
                  <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">Timezone</p>
                  <p className="mt-2 text-sm font-semibold text-slate-900">{detail?.tenant?.timezone || 'Not set'}</p>
                </div>
                <div className="rounded-2xl bg-slate-50 p-4">
                  <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">Applied Templates</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {(detail?.tenant?.metadata?.appliedTemplates || []).map((templateKey) => (
                      <StatusPill key={templateKey} tone="converted">{templateKey}</StatusPill>
                    ))}
                  </div>
                </div>
              </div>
            ) : null}

            {activeTab === 'branches' ? (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[700px] text-left">
                  <thead className="border-b border-slate-200 text-xs uppercase tracking-[0.2em] text-slate-500">
                    <tr>
                      <th className="pb-3">Branch</th>
                      <th className="pb-3">Code</th>
                      <th className="pb-3">Location</th>
                      <th className="pb-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(detail?.branches || []).map((branch) => (
                      <tr key={branch._id}>
                        <td className="py-4 font-semibold text-slate-900">{branch.name}</td>
                        <td className="py-4 text-sm text-slate-600">{branch.code || '-'}</td>
                        <td className="py-4 text-sm text-slate-600">{[branch.city, branch.country].filter(Boolean).join(', ') || branch.location || '-'}</td>
                        <td className="py-4"><StatusPill tone={branch.isActive ? 'completed' : 'overdue'}>{branch.isActive ? 'Active' : 'Inactive'}</StatusPill></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : null}

            {activeTab === 'users' ? (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[840px] text-left">
                  <thead className="border-b border-slate-200 text-xs uppercase tracking-[0.2em] text-slate-500">
                    <tr>
                      <th className="pb-3">User</th>
                      <th className="pb-3">Role</th>
                      <th className="pb-3">Branch</th>
                      <th className="pb-3">Countries</th>
                      <th className="pb-3">Last Login</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(detail?.users || []).map((user) => (
                      <tr key={user._id}>
                        <td className="py-4">
                          <p className="font-semibold text-slate-900">{user.name}</p>
                          <p className="text-sm text-slate-500">{user.email}</p>
                        </td>
                        <td className="py-4 text-sm text-slate-600">{user.primaryRoleKey || user.role}</td>
                        <td className="py-4 text-sm text-slate-600">{user.branchId?.name || (user.isHeadOffice ? 'Head Office' : 'Unassigned')}</td>
                        <td className="py-4 text-sm text-slate-600">{(user.countries || []).join(', ') || '-'}</td>
                        <td className="py-4 text-sm text-slate-600">{user.lastLogin ? formatDateTime(user.lastLogin) : 'Never'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : null}

            {activeTab === 'subscription' ? (
              <form className="space-y-4" onSubmit={saveSubscription}>
                <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                  <label className="block space-y-2">
                    <span className="text-sm font-semibold text-slate-700">Plan</span>
                    <select className={inputClassName} value={subscriptionForm.plan} onChange={(event) => setSubscriptionForm((current) => ({ ...current, plan: event.target.value }))}>
                      <option value="">Select plan</option>
                      {(detail?.billingPlans || []).map((plan) => (
                        <option key={plan.key} value={plan.key}>{plan.name}</option>
                      ))}
                    </select>
                  </label>
                  <label className="block space-y-2">
                    <span className="text-sm font-semibold text-slate-700">Status</span>
                    <select className={inputClassName} value={subscriptionForm.status} onChange={(event) => setSubscriptionForm((current) => ({ ...current, status: event.target.value }))}>
                      <option value="">Select status</option>
                      <option value="trial">Trial</option>
                      <option value="active">Active</option>
                      <option value="past_due">Past Due</option>
                      <option value="inactive">Inactive</option>
                      <option value="cancelled">Cancelled</option>
                    </select>
                  </label>
                  <label className="block space-y-2">
                    <span className="text-sm font-semibold text-slate-700">Payment status</span>
                    <select className={inputClassName} value={subscriptionForm.paymentStatus} onChange={(event) => setSubscriptionForm((current) => ({ ...current, paymentStatus: event.target.value }))}>
                      <option value="pending">Pending</option>
                      <option value="paid">Paid</option>
                      <option value="past_due">Past due</option>
                      <option value="failed">Failed</option>
                      <option value="manual_review">Manual review</option>
                      <option value="waived">Waived</option>
                    </select>
                  </label>
                  <label className="block space-y-2">
                    <span className="text-sm font-semibold text-slate-700">Billing cycle</span>
                    <select className={inputClassName} value={subscriptionForm.billingCycle} onChange={(event) => setSubscriptionForm((current) => ({ ...current, billingCycle: event.target.value }))}>
                      <option value="monthly">Monthly</option>
                      <option value="yearly">Yearly</option>
                    </select>
                  </label>
                  <label className="block space-y-2">
                    <span className="text-sm font-semibold text-slate-700">User Limit</span>
                    <input type="number" min="1" className={inputClassName} value={subscriptionForm.userLimit} onChange={(event) => setSubscriptionForm((current) => ({ ...current, userLimit: event.target.value }))} />
                  </label>
                  <label className="block space-y-2">
                    <span className="text-sm font-semibold text-slate-700">Branch Limit</span>
                    <input type="number" min="1" className={inputClassName} value={subscriptionForm.branchLimit} onChange={(event) => setSubscriptionForm((current) => ({ ...current, branchLimit: event.target.value }))} />
                  </label>
                  <label className="block space-y-2">
                    <span className="text-sm font-semibold text-slate-700">Storage limit (GB)</span>
                    <input type="number" min="0" className={inputClassName} value={subscriptionForm.storageLimitGb} onChange={(event) => setSubscriptionForm((current) => ({ ...current, storageLimitGb: event.target.value }))} />
                  </label>
                  <label className="block space-y-2">
                    <span className="text-sm font-semibold text-slate-700">Document limit</span>
                    <input type="number" min="0" className={inputClassName} value={subscriptionForm.documentLimit} onChange={(event) => setSubscriptionForm((current) => ({ ...current, documentLimit: event.target.value }))} />
                  </label>
                  <label className="block space-y-2">
                    <span className="text-sm font-semibold text-slate-700">Lead limit / month</span>
                    <input type="number" min="0" className={inputClassName} value={subscriptionForm.leadLimitMonthly} onChange={(event) => setSubscriptionForm((current) => ({ ...current, leadLimitMonthly: event.target.value }))} />
                  </label>
                  <label className="block space-y-2">
                    <span className="text-sm font-semibold text-slate-700">Application limit / month</span>
                    <input type="number" min="0" className={inputClassName} value={subscriptionForm.applicationLimitMonthly} onChange={(event) => setSubscriptionForm((current) => ({ ...current, applicationLimitMonthly: event.target.value }))} />
                  </label>
                  <label className="block space-y-2">
                    <span className="text-sm font-semibold text-slate-700">Trial start</span>
                    <input type="date" className={inputClassName} value={subscriptionForm.trialStartedAt} onChange={(event) => setSubscriptionForm((current) => ({ ...current, trialStartedAt: event.target.value }))} />
                  </label>
                  <label className="block space-y-2">
                    <span className="text-sm font-semibold text-slate-700">Trial end</span>
                    <input type="date" className={inputClassName} value={subscriptionForm.trialEndsAt} onChange={(event) => setSubscriptionForm((current) => ({ ...current, trialEndsAt: event.target.value }))} />
                  </label>
                  <label className="block space-y-2">
                    <span className="text-sm font-semibold text-slate-700">Renewal date</span>
                    <input type="date" className={inputClassName} value={subscriptionForm.renewalDate} onChange={(event) => setSubscriptionForm((current) => ({ ...current, renewalDate: event.target.value }))} />
                  </label>
                  <label className="block space-y-2">
                    <span className="text-sm font-semibold text-slate-700">Next invoice date</span>
                    <input type="date" className={inputClassName} value={subscriptionForm.nextInvoiceDate} onChange={(event) => setSubscriptionForm((current) => ({ ...current, nextInvoiceDate: event.target.value }))} />
                  </label>
                  <label className="block space-y-2 md:col-span-2 xl:col-span-3">
                    <span className="text-sm font-semibold text-slate-700">Suspension reason</span>
                    <input className={inputClassName} value={subscriptionForm.suspensionReason} onChange={(event) => setSubscriptionForm((current) => ({ ...current, suspensionReason: event.target.value }))} />
                  </label>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-600">
                  Usage snapshot: {detail?.subscription?.usage?.activeUsers || 0}/
                  {detail?.subscription?.userLimit || 0} users,{' '}
                  {detail?.subscription?.usage?.branches || 0}/
                  {detail?.subscription?.branchLimit || 0} branches,{' '}
                  {detail?.subscription?.usage?.leadsThisMonth || 0}/
                  {detail?.subscription?.leadLimitMonthly || 0} leads,{' '}
                  {detail?.subscription?.usage?.applicationsThisMonth || 0}/
                  {detail?.subscription?.applicationLimitMonthly || 0} applications.
                </div>
                <div className="rounded-3xl border border-slate-200 bg-white p-5">
                  <div>
                    <p className="text-sm font-semibold text-slate-900">Tenant feature flags</p>
                    <p className="mt-1 text-sm text-slate-500">
                      These flags are enforced by the backend and also shape the tenant workspace navigation.
                    </p>
                  </div>
                  <div className="mt-5 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                    {FEATURE_FLAG_FIELDS.map(([key, label]) => (
                      <label
                        key={key}
                        className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700"
                      >
                        <span className="font-medium text-slate-900">{label}</span>
                        <input
                          type="checkbox"
                          checked={Boolean(subscriptionForm.featureAccess?.[key])}
                          onChange={(event) =>
                            setSubscriptionForm((current) => ({
                              ...current,
                              featureAccess: {
                                ...(current.featureAccess || {}),
                                [key]: event.target.checked,
                              },
                            }))
                          }
                        />
                      </label>
                    ))}
                  </div>
                </div>
                <button type="submit" disabled={saving || !subscriptionForm.plan || !subscriptionForm.status} className="rounded-xl bg-slate-900 px-4 py-3 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60">
                  {saving ? 'Saving...' : 'Save Subscription'}
                </button>
              </form>
            ) : null}

            {activeTab === 'workflow' ? (
              <div className="space-y-5">
                <div className="flex flex-wrap items-center gap-3">
                  <select className={inputClassName} value={selectedTemplateKey} onChange={(event) => setSelectedTemplateKey(event.target.value)}>
                    {(detail?.templates || []).map((template) => (
                      <option key={template.key} value={template.key}>{template.name}</option>
                    ))}
                  </select>
                  <button type="button" onClick={applyTemplate} disabled={saving || !selectedTemplateKey} className="rounded-xl bg-slate-900 px-4 py-3 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60">
                    {saving ? 'Applying...' : 'Apply Template'}
                  </button>
                </div>
                {(detail?.workflows || []).map((workflow) => (
                  <div key={workflow._id} className="rounded-2xl border border-slate-200 p-4">
                    <p className="font-semibold text-slate-900">{workflow.country}</p>
                    <p className="mt-2 text-sm text-slate-500">Lead: {(workflow.leadStages || []).map((stage) => stage.label).join(' -> ')}</p>
                    <p className="mt-1 text-sm text-slate-500">Application: {(workflow.applicationStages || []).map((stage) => stage.label).join(' -> ')}</p>
                  </div>
                ))}
                {(detail?.dashboardConfigs || []).length ? (
                  <div className="rounded-2xl border border-slate-200 p-4">
                    <p className="font-semibold text-slate-900">Tenant dashboard configuration</p>
                    <div className="mt-3 space-y-3">
                      {(detail.dashboardConfigs || []).map((config) => (
                        <div key={config._id} className="rounded-2xl bg-slate-50 p-4">
                          <div className="flex items-center justify-between gap-3">
                            <div>
                              <p className="font-semibold text-slate-900">{config.name}</p>
                              <p className="mt-1 text-sm text-slate-500">
                                {config.scope} / {config.key}
                              </p>
                            </div>
                            <StatusPill tone={config.isActive ? 'completed' : 'lost'}>
                              {config.isActive ? 'Active' : 'Inactive'}
                            </StatusPill>
                          </div>
                          <div className="mt-3 flex flex-wrap gap-2">
                            {(config.widgets || []).map((widget) => (
                              <StatusPill key={`${config._id}-${widget.key || widget.title}`} tone="pending">
                                {widget.title || widget.key}
                              </StatusPill>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : null}
              </div>
            ) : null}

            {activeTab === 'forms' ? (
              <div className="grid gap-4 xl:grid-cols-2">
                <div className="rounded-2xl border border-slate-200 p-4">
                  <p className="font-semibold text-slate-900">Public Forms</p>
                  <div className="mt-3 space-y-3">
                    {(detail?.forms || []).map((form) => (
                      <div key={form._id} className="rounded-2xl bg-slate-50 p-4">
                        <p className="font-semibold text-slate-900">{form.name}</p>
                        <p className="mt-1 text-sm text-slate-500">{form.slug}</p>
                      </div>
                    ))}
                  </div>
                </div>
                <div className="rounded-2xl border border-slate-200 p-4">
                  <p className="font-semibold text-slate-900">QR Codes</p>
                  <div className="mt-3 space-y-3">
                    {(detail?.qrCodes || []).map((qr) => (
                      <div key={qr._id} className="rounded-2xl bg-slate-50 p-4">
                        <p className="font-semibold text-slate-900">{qr.label}</p>
                        <p className="mt-1 text-sm text-slate-500">{qr.scanCount || 0} scans / {qr.submissionCount || 0} submissions</p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            ) : null}

            {activeTab === 'website' ? (
              <div className="space-y-3">
                {(detail?.websiteIntegrations || []).map((integration) => (
                  <div key={integration._id} className="rounded-2xl border border-slate-200 p-4">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <p className="font-semibold text-slate-900">{integration.widgetType}</p>
                        <p className="mt-1 text-sm text-slate-500">{integration.embedMode} / {integration.sourceLabel}</p>
                      </div>
                      <StatusPill tone={integration.isActive ? 'completed' : 'overdue'}>{integration.isActive ? 'Active' : 'Inactive'}</StatusPill>
                    </div>
                  </div>
                ))}
              </div>
            ) : null}

            {activeTab === 'billing' ? (
              <div className="space-y-6">
                <div className="grid gap-4 md:grid-cols-3">
                  <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                    <p className="text-sm font-semibold text-slate-900">Collected</p>
                    <p className="mt-2 text-2xl font-semibold text-slate-950">
                      {formatCurrency(
                        tenantInvoiceSummary.paid || 0,
                        detail?.billingProfile?.currency || 'USD'
                      )}
                    </p>
                    <p className="mt-1 text-sm text-slate-500">
                      {tenantInvoiceSummary.paidCount || 0} paid invoices
                    </p>
                  </div>
                  <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                    <p className="text-sm font-semibold text-slate-900">Pending</p>
                    <p className="mt-2 text-2xl font-semibold text-slate-950">
                      {formatCurrency(
                        tenantInvoiceSummary.pending || 0,
                        detail?.billingProfile?.currency || 'USD'
                      )}
                    </p>
                    <p className="mt-1 text-sm text-slate-500">
                      {tenantInvoiceSummary.pendingCount || 0} open invoices
                    </p>
                  </div>
                  <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                    <p className="text-sm font-semibold text-slate-900">Overdue</p>
                    <p className="mt-2 text-2xl font-semibold text-slate-950">
                      {formatCurrency(
                        tenantInvoiceSummary.overdue || 0,
                        detail?.billingProfile?.currency || 'USD'
                      )}
                    </p>
                    <p className="mt-1 text-sm text-slate-500">
                      {tenantInvoiceSummary.overdueCount || 0} overdue invoices
                    </p>
                  </div>
                </div>

                <form className="rounded-2xl border border-slate-200 p-4" onSubmit={addManualInvoice}>
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="font-semibold text-slate-900">Owner invoice issuance</p>
                      <p className="mt-1 text-sm text-slate-500">
                        Create a subscription invoice for this tenant. Billing stays invoice-based
                        and fully controlled by the platform owner.
                      </p>
                    </div>
                    <StatusPill tone="pending">Invoice based</StatusPill>
                  </div>
                  <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                    <label className="block space-y-2">
                      <span className="text-sm font-semibold text-slate-700">Invoice number</span>
                      <input className={inputClassName} value={manualInvoiceForm.invoiceNumber} onChange={(event) => setManualInvoiceForm((current) => ({ ...current, invoiceNumber: event.target.value }))} />
                    </label>
                    <label className="block space-y-2">
                      <span className="text-sm font-semibold text-slate-700">Amount</span>
                      <input type="number" min="0" className={inputClassName} value={manualInvoiceForm.amount} onChange={(event) => setManualInvoiceForm((current) => ({ ...current, amount: event.target.value }))} />
                    </label>
                    <label className="block space-y-2">
                      <span className="text-sm font-semibold text-slate-700">Currency</span>
                      <input className={inputClassName} value={manualInvoiceForm.currency} onChange={(event) => setManualInvoiceForm((current) => ({ ...current, currency: event.target.value }))} />
                    </label>
                    <label className="block space-y-2">
                      <span className="text-sm font-semibold text-slate-700">Status</span>
                      <select className={inputClassName} value={manualInvoiceForm.status} onChange={(event) => setManualInvoiceForm((current) => ({ ...current, status: event.target.value }))}>
                        <option value="pending">Pending</option>
                        <option value="paid">Paid</option>
                        <option value="overdue">Overdue</option>
                        <option value="void">Void</option>
                      </select>
                    </label>
                    <label className="block space-y-2">
                      <span className="text-sm font-semibold text-slate-700">Plan</span>
                      <select className={inputClassName} value={manualInvoiceForm.planKey} onChange={(event) => setManualInvoiceForm((current) => ({ ...current, planKey: event.target.value }))}>
                        <option value="">Current plan</option>
                        {(detail?.billingPlans || []).map((plan) => (
                          <option key={plan.key} value={plan.key}>{plan.name}</option>
                        ))}
                      </select>
                    </label>
                    <label className="block space-y-2">
                      <span className="text-sm font-semibold text-slate-700">Due date</span>
                      <input type="date" className={inputClassName} value={manualInvoiceForm.dueAt} onChange={(event) => setManualInvoiceForm((current) => ({ ...current, dueAt: event.target.value }))} />
                    </label>
                    <label className="block space-y-2">
                      <span className="text-sm font-semibold text-slate-700">Billing period</span>
                      <input className={inputClassName} value={manualInvoiceForm.billingPeriodLabel} onChange={(event) => setManualInvoiceForm((current) => ({ ...current, billingPeriodLabel: event.target.value }))} placeholder="April 2026" />
                    </label>
                    <label className="block space-y-2 md:col-span-2 xl:col-span-3">
                      <span className="text-sm font-semibold text-slate-700">Notes</span>
                      <input className={inputClassName} value={manualInvoiceForm.notes} onChange={(event) => setManualInvoiceForm((current) => ({ ...current, notes: event.target.value }))} />
                    </label>
                  </div>
                  <button type="submit" disabled={saving} className="mt-4 rounded-xl bg-slate-900 px-4 py-3 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60">
                    {saving ? 'Saving...' : 'Create invoice'}
                  </button>
                </form>

                <div className="space-y-3">
                  {tenantInvoices.length ? tenantInvoices.map((invoice, index) => (
                    <div key={`${invoice.invoiceNumber || 'payment'}-${index}`} className="rounded-2xl border border-slate-200 p-4">
                      <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
                        <div>
                          <p className="font-semibold text-slate-900">{invoice.invoiceNumber || 'Invoice'}</p>
                          <p className="mt-1 text-sm text-slate-500">
                            {(invoice.planName || invoice.planKey || detail?.subscription?.plan || 'Plan')} / {invoice.billingPeriodLabel || 'Manual period'}
                          </p>
                          <p className="mt-1 text-sm text-slate-500">
                            Due {formatDate(invoice.dueDate)} / Paid {formatDate(invoice.paidAt)}
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-3">
                          <StatusPill tone={invoice.status === 'paid' ? 'completed' : invoice.status === 'overdue' ? 'overdue' : 'pending'}>{invoice.status}</StatusPill>
                          <p className="font-semibold text-slate-900">{formatCurrency(invoice.amount, invoice.currency || 'USD')}</p>
                          <div className="flex flex-wrap gap-2">
                            {invoice.status !== 'paid' ? (
                              <button
                                type="button"
                                onClick={() => updateInvoiceStatus(invoice._id, 'paid')}
                                disabled={saving}
                                className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 disabled:opacity-60"
                              >
                                Mark paid
                              </button>
                            ) : null}
                            {invoice.status !== 'overdue' ? (
                              <button
                                type="button"
                                onClick={() => updateInvoiceStatus(invoice._id, 'overdue')}
                                disabled={saving}
                                className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 disabled:opacity-60"
                              >
                                Mark overdue
                              </button>
                            ) : null}
                            {invoice.status !== 'pending' ? (
                              <button
                                type="button"
                                onClick={() => updateInvoiceStatus(invoice._id, 'pending')}
                                disabled={saving}
                                className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 disabled:opacity-60"
                              >
                                Reset pending
                              </button>
                            ) : null}
                          </div>
                        </div>
                      </div>
                    </div>
                  )) : (
                    <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-4 text-sm text-slate-500">
                      No owner-issued subscription invoices have been created for this tenant yet.
                    </div>
                  )}
                </div>
              </div>
            ) : null}

            {activeTab === 'audit' ? (
              <div className="space-y-3">
                {(detail?.auditLogs || []).map((log) => (
                  <div key={log._id} className="rounded-2xl border border-slate-200 p-4">
                    <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
                      <div>
                        <p className="font-semibold text-slate-900">{log.action} on {log.resource}</p>
                        <p className="mt-1 text-sm text-slate-500">{log.userName || 'System'} / {formatDateTime(log.createdAt)}</p>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {log.module ? <StatusPill tone="pending">{log.module}</StatusPill> : null}
                        <StatusPill tone={log.status === 'failure' ? 'overdue' : 'completed'}>{log.status || 'success'}</StatusPill>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : null}
          </section>
        </section>

        <aside className="space-y-6">
          <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">Tenant Admin Invite</p>
                <p className="mt-2 text-lg font-semibold text-slate-950">
                  {detail?.tenant?.adminContact?.email || adminInvite?.email || 'No tenant admin email'}
                </p>
              </div>
              <ShieldAlert className="h-8 w-8 text-slate-400" />
            </div>

            <div className="mt-4 flex flex-wrap gap-2">
              <StatusPill tone={inviteTone}>{inviteStatusLabel}</StatusPill>
              {adminInvite?.delivery?.status ? (
                <StatusPill
                  tone={adminInvite.delivery.status === 'sent' ? 'completed' : 'overdue'}
                >
                  Delivery {adminInvite.delivery.status}
                </StatusPill>
              ) : null}
              {adminInvite?.workspaceState ? (
                <StatusPill
                  tone={adminInvite.workspaceState === 'active' ? 'completed' : 'pending'}
                >
                  Workspace {adminInvite.workspaceState.replace(/_/g, ' ')}
                </StatusPill>
              ) : null}
              {resendEligibility ? (
                <StatusPill tone={resendStatusTone}>{resendStatusLabel}</StatusPill>
              ) : null}
            </div>

            <div className="mt-4 space-y-2 text-sm text-slate-600">
              <p>
                Last sent:{' '}
                <span className="font-semibold text-slate-900">
                  {adminInvite?.lastSentAt ? formatDateTime(adminInvite.lastSentAt) : 'Not sent yet'}
                </span>
              </p>
              <p>
                Expires:{' '}
                <span className="font-semibold text-slate-900">
                  {adminInvite?.expiresAt ? formatDateTime(adminInvite.expiresAt) : 'Not available'}
                </span>
              </p>
              <p>
                Login link:{' '}
                <span className="font-semibold text-slate-900 break-all">
                  {adminInvite?.loginUrl || '/login'}
                </span>
              </p>
              {detail?.tenant?.pauseReason ? (
                <p>
                  Workspace note:{' '}
                  <span className="font-semibold text-slate-900">
                    {detail.tenant.pauseReason}
                  </span>
                </p>
              ) : null}
            </div>

            {adminInvite?.inviteUrl ? (
              <div className="mt-4 rounded-2xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-500">
                Preview activation link available in non-production mode for verification:
                <div className="mt-2 break-all font-medium text-slate-700">{adminInvite.inviteUrl}</div>
              </div>
            ) : null}

            <div className="mt-4 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-4 text-sm text-slate-600">
              <p className="font-semibold text-slate-900">Resend readiness</p>
              <p className="mt-2 leading-6">{resendGuidance}</p>
              {resendEligibility?.recentInviteCount ? (
                <p className="mt-2 leading-6">
                  Sends in the last 24 hours:{' '}
                  <span className="font-semibold text-slate-900">
                    {resendEligibility.recentInviteCount}
                  </span>
                  {resendEligibility?.dailyLimit ? ` / ${resendEligibility.dailyLimit}` : ''}
                </p>
              ) : null}
            </div>

            {deliveryErrorSummary ? (
              <div className="mt-4 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-4 text-sm text-amber-900">
                <p className="font-semibold">Last delivery issue</p>
                <p className="mt-2 leading-6">{deliveryErrorSummary}</p>
                <p className="mt-2 leading-6 text-amber-800">
                  The invite record still exists. After SMTP is healthy and resend is eligible, send
                  a fresh invite instead of reusing an older link.
                </p>
              </div>
            ) : null}

            <button
              type="button"
              onClick={handleResendInvite}
              disabled={resendDisabled}
              className="mt-4 inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-3 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60"
            >
              <Send className="h-4 w-4" />
              {saving ? 'Resending...' : 'Resend invite'}
            </button>

            {adminInvite?.state === 'used' || resendEligibility?.canResendNow === false ? (
              <p className="mt-3 text-sm text-slate-500">
                {adminInvite?.state === 'used'
                  ? 'This invite has already been accepted. If the tenant admin needs access recovery, use the password reset flow instead of sending a new activation invite.'
                  : resendGuidance}
              </p>
            ) : null}
          </section>

          <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">Health Score</p>
            <div className="mt-4 flex items-center justify-between gap-3">
              <p className="text-4xl font-semibold text-slate-950">{detail?.health?.score || 0}</p>
              <BadgeCheck className="h-10 w-10 text-emerald-600" />
            </div>
            <div className="mt-4 space-y-2 text-sm text-slate-600">
              {(detail?.health?.warnings || []).length ? (
                detail.health.warnings.map((warning) => (
                  <div key={warning} className="flex items-start gap-2 rounded-2xl bg-amber-50 px-3 py-2 text-amber-700">
                    <AlertTriangle className="mt-0.5 h-4 w-4" />
                    <span>{warning}</span>
                  </div>
                ))
              ) : (
                <div className="rounded-2xl bg-emerald-50 px-3 py-2 text-emerald-700">
                  No active warnings. Tenant configuration is healthy.
                </div>
              )}
            </div>
          </section>

          <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">Quick Links</p>
            <div className="mt-4 grid gap-3">
              <Link href="/platform/onboarding" className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-100">
                <Sparkles className="h-4 w-4" />
                New Onboarding
              </Link>
              <Link href="/platform/settings" className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-100">
                <Globe2 className="h-4 w-4" />
                Manage Templates
              </Link>
              <Link href="/platform/tenants" className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-100">
                <CreditCard className="h-4 w-4" />
                Tenant Search
              </Link>
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}
