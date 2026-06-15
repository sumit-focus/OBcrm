'use client';

import { useEffect, useState } from 'react';
import { CreditCard, DollarSign, Receipt } from 'lucide-react';
import AppShell from '@/components/app/app-shell';
import {
  EmptyState,
  ErrorState,
  LoadingState,
  MetricCard,
  StatusPill,
  formatCurrency,
  formatDate,
} from '@/components/app/shared';
import { platformAPI } from '@/services/api';

export default function BillingPage() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [billing, setBilling] = useState(null);

  const loadBilling = async () => {
    setLoading(true);
    setError('');
    try {
      const response = await platformAPI.getBillingOverview();
      setBilling(response.data?.data || null);
    } catch (requestError) {
      setBilling(null);
      setError(
        requestError?.response?.data?.message ||
        requestError?.message ||
        'Failed to load billing overview.'
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadBilling();
  }, []);

  const subscription = billing?.subscription || null;
  const featureAccess = subscription?.featureAccess || {};
  const subscriptionInvoices = billing?.subscriptionInvoices || [];
  const recentOperationalInvoices = billing?.recentInvoices || [];
  const operationalByCurrency = Array.isArray(billing?.invoiceSummary?.byCurrency)
    ? billing.invoiceSummary.byCurrency
    : [];
  const commissionByCurrency = Array.isArray(billing?.commissionSummary?.byCurrency)
    ? billing.commissionSummary.byCurrency
    : [];

  const cards = [
    {
      label: 'Plan',
      value: subscription?.plan || 'No plan data',
      helper: subscription?.status
        ? `${subscription.status} status`
        : 'No subscription data available',
      icon: CreditCard,
      accent: 'bg-slate-900',
    },
    {
      label: 'Subscription Paid',
      value: formatCurrency(billing?.subscriptionInvoiceSummary?.paid || 0),
      helper: `${formatCurrency(billing?.subscriptionInvoiceSummary?.pending || 0)} pending`,
      icon: Receipt,
      accent: 'bg-sky-600',
    },
    {
      label: 'Overdue Notices',
      value: billing?.subscriptionInvoiceSummary?.overdueCount || 0,
      helper: `${formatCurrency(billing?.subscriptionInvoiceSummary?.overdue || 0)} overdue`,
      icon: DollarSign,
      accent: 'bg-emerald-600',
    },
  ];

  return (
    <AppShell
      title="Billing"
      description="Review the tenant plan, owner-issued subscription invoices, payment status, and a lightweight operational finance snapshot without changing platform billing rules."
    >
      {loading ? <LoadingState label="Loading billing workspace..." /> : null}

      {!loading ? (
        <div className="space-y-6">
          {error ? <ErrorState message={error} onRetry={loadBilling} /> : null}

          {!error && !billing ? (
            <EmptyState
              title="No billing data available"
              description="Billing data will appear here when the backend returns subscription and finance records."
              actionLabel="Retry"
              onAction={loadBilling}
            />
          ) : null}

          {billing ? (
            <>
              <div className="grid gap-4 xl:grid-cols-3">
                {cards.map((card) => (
                  <MetricCard
                    key={card.label}
                    label={card.label}
                    value={card.value}
                    helper={card.helper}
                    icon={card.icon}
                    accent={card.accent}
                  />
                ))}
              </div>

              <div className="grid gap-6 xl:grid-cols-[0.85fr_1.15fr]">
                <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
                  <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
                    Subscription
                  </p>
                  <h3 className="mt-2 text-xl font-semibold text-slate-900">
                    Owner-managed subscription details
                  </h3>
                  <div className="mt-6 space-y-4">
                    <div className="rounded-3xl border border-slate-200 p-4">
                      <div className="flex items-center justify-between gap-3">
                        <div>
                          <p className="font-semibold text-slate-900">
                            {subscription?.plan ? `${subscription.plan} plan` : 'No plan data'}
                          </p>
                          <p className="mt-1 text-sm text-slate-500">
                            {subscription?.billingCycle
                              ? `${subscription.billingCycle} billing`
                              : 'Billing cycle unavailable'}
                          </p>
                        </div>
                        <StatusPill
                          tone={subscription?.status === 'active' ? 'completed' : 'pending'}
                        >
                          {subscription?.status || 'unknown'}
                        </StatusPill>
                      </div>
                      <p className="mt-4 text-sm text-slate-600">
                        Users: {subscription?.usage?.activeUsers || 0}/
                        {subscription?.userLimit || 0}
                      </p>
                      <p className="mt-1 text-sm text-slate-600">
                        Branches: {subscription?.usage?.branches || 0}/
                        {subscription?.branchLimit || 0}
                      </p>
                      <p className="mt-1 text-sm text-slate-600">
                        Renewal:{' '}
                        {subscription?.renewalDate
                          ? formatDate(subscription.renewalDate)
                          : subscription?.nextInvoiceDate
                            ? formatDate(subscription.nextInvoiceDate)
                            : 'Not scheduled'}
                      </p>
                    </div>

                    <div className="rounded-3xl border border-slate-200 p-4">
                      <p className="text-sm font-semibold text-slate-900">Feature gates</p>
                      {Object.keys(featureAccess).length ? (
                        <div className="mt-4 flex flex-wrap gap-2">
                          {Object.entries(featureAccess).map(([key, value]) => (
                            <StatusPill key={key} tone={value ? 'completed' : 'lost'}>
                              {key}
                            </StatusPill>
                          ))}
                        </div>
                      ) : (
                        <p className="mt-4 text-sm text-slate-500">
                          No feature access data available.
                        </p>
                      )}
                    </div>
                  </div>
                </section>

                <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
                  <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
                    Finance Timeline
                  </p>
                  <h3 className="mt-2 text-xl font-semibold text-slate-900">
                    Subscription invoices and notices
                  </h3>
                  <div className="mt-6 space-y-4">
                    {subscriptionInvoices.length ? (
                      subscriptionInvoices.map((invoice) => (
                        <div
                          key={invoice._id}
                          className="rounded-3xl border border-slate-200 p-4"
                        >
                          <div className="flex items-center justify-between gap-3">
                            <div>
                              <p className="font-semibold text-slate-900">
                                {invoice.invoiceNumber}
                              </p>
                              <p className="mt-1 text-sm text-slate-500">
                                {invoice.billingPeriodLabel || 'Manual billing period'} / Due{' '}
                                {formatDate(invoice.dueDate)}
                              </p>
                            </div>
                            <div className="text-right">
                              <p className="font-semibold text-slate-900">
                                {formatCurrency(
                                  invoice.amount || 0,
                                  invoice.currency || 'USD'
                                )}
                              </p>
                              <StatusPill tone={invoice.status}>{invoice.status}</StatusPill>
                            </div>
                          </div>
                        </div>
                      ))
                    ) : (
                      <p className="text-sm text-slate-500">
                        No owner-issued subscription invoices are available yet.
                      </p>
                    )}

                    {operationalByCurrency.length || commissionByCurrency.length ? (
                      <div className="rounded-3xl border border-slate-200 p-4">
                        <p className="text-sm font-semibold text-slate-900">
                          Totals by currency
                        </p>
                        <p className="mt-1 text-xs text-slate-500">
                          Mixed-currency totals are kept separate so they remain meaningful.
                        </p>
                        <div className="mt-4 grid gap-3 sm:grid-cols-2">
                          {operationalByCurrency.map((bucket) => (
                            <div
                              key={`invoice-${bucket.currency}`}
                              className="rounded-2xl bg-slate-50 px-4 py-3"
                            >
                              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
                                Invoices ({bucket.currency})
                              </p>
                              <p className="mt-1 text-base font-semibold text-slate-900">
                                {formatCurrency(bucket.total || 0, bucket.currency)}
                              </p>
                              <p className="text-xs text-slate-500">
                                Paid {formatCurrency(bucket.paid || 0, bucket.currency)} / Outstanding {formatCurrency(bucket.outstanding || 0, bucket.currency)}
                              </p>
                            </div>
                          ))}
                          {commissionByCurrency.map((bucket) => (
                            <div
                              key={`commission-${bucket.currency}`}
                              className="rounded-2xl bg-slate-50 px-4 py-3"
                            >
                              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
                                Commissions ({bucket.currency})
                              </p>
                              <p className="mt-1 text-base font-semibold text-slate-900">
                                {formatCurrency(bucket.total || 0, bucket.currency)}
                              </p>
                              <p className="text-xs text-slate-500">
                                Paid {formatCurrency(bucket.paid || 0, bucket.currency)} / Pending {formatCurrency(bucket.pending || 0, bucket.currency)}
                              </p>
                            </div>
                          ))}
                        </div>
                      </div>
                    ) : null}

                    {recentOperationalInvoices.length ? (
                      <div className="rounded-3xl border border-slate-200 p-4">
                        <p className="text-sm font-semibold text-slate-900">
                          Operational finance snapshot
                        </p>
                        <div className="mt-4 space-y-3">
                          {recentOperationalInvoices.slice(0, 5).map((invoice, index) => (
                            <div
                              key={`${invoice.invoiceNumber || index}`}
                              className="flex items-center justify-between gap-3 rounded-2xl bg-slate-50 px-4 py-3"
                            >
                              <div>
                                <p className="font-medium text-slate-900">
                                  {invoice.invoiceNumber || 'Operational invoice'}
                                </p>
                                <p className="text-xs text-slate-500">
                                  {invoice.dueDate ? formatDate(invoice.dueDate) : 'No due date'}
                                </p>
                              </div>
                              <div className="text-right">
                                <p className="font-semibold text-slate-900">
                                  {formatCurrency(
                                    invoice.totalAmount || 0,
                                    invoice.currency || 'USD'
                                  )}
                                </p>
                                <StatusPill tone={invoice.status}>{invoice.status}</StatusPill>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    ) : (
                      <p className="text-sm text-slate-500">
                        No additional operational invoice activity is available.
                      </p>
                    )}
                  </div>
                </section>
              </div>
            </>
          ) : null}
        </div>
      ) : null}
    </AppShell>
  );
}
