'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, CreditCard, Receipt, Wallet } from 'lucide-react';
import {
  EmptyState,
  ErrorState,
  LoadingState,
  MetricCard,
  StatusPill,
  formatCurrency,
  formatDate,
} from '@/components/app/shared';
import { superAdminAPI } from '@/services/api';

const formatBillingDate = (value: string | Date | null | undefined) =>
  value ? formatDate(value) : 'Not scheduled';

export default function PlatformBillingPage() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [overview, setOverview] = useState<any>(null);

  const loadBillingWorkspace = async () => {
    setLoading(true);
    setError('');
    try {
      const response = await superAdminAPI.getOverview();
      setOverview(response.data?.data || null);
    } catch (requestError: any) {
      setError(
        requestError?.response?.data?.message ||
          requestError?.message ||
          'Failed to load platform billing workspace.'
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadBillingWorkspace();
  }, []);

  const cards = useMemo(
    () => [
      {
        label: 'Paid Tenants',
        value: overview?.billingOverview?.paidTenants || 0,
        helper: 'Active subscriptions in good standing',
        icon: Wallet,
        accent: 'bg-emerald-600',
      },
      {
        label: 'Pending Payments',
        value: formatCurrency(overview?.billingOverview?.pendingPayments || 0),
        helper: `${overview?.billingOverview?.pendingInvoices || 0} open invoices`,
        icon: CreditCard,
        accent: 'bg-sky-600',
      },
      {
        label: 'Collected Revenue',
        value: formatCurrency(overview?.billingOverview?.totalRevenue || 0),
        helper: `MRR approx. ${formatCurrency(overview?.billingOverview?.mrr || 0)}`,
        icon: Receipt,
        accent: 'bg-slate-900',
      },
      {
        label: 'Overdue Invoices',
        value: overview?.billingOverview?.overdueInvoices || 0,
        helper: `${formatCurrency(overview?.billingOverview?.overdueAmount || 0)} at risk`,
        icon: AlertTriangle,
        accent: 'bg-amber-600',
      },
    ],
    [overview]
  );

  const flaggedTenants = useMemo(() => {
    const tenants = overview?.tenants || [];
    const now = Date.now();
    const horizon = now + 14 * 24 * 60 * 60 * 1000;

    return tenants
      .filter((tenant: any) => {
        const renewalRaw =
          tenant?.subscription?.renewalDate ||
          tenant?.subscription?.nextInvoiceDate ||
          tenant?.company?.subscription?.renewalDate ||
          tenant?.company?.subscription?.nextBillingDate;
        const renewalAt = renewalRaw ? new Date(renewalRaw).getTime() : null;

        return (
          tenant.billingStatus === 'past_due' ||
          tenant.status === 'suspended' ||
          (renewalAt && renewalAt >= now && renewalAt <= horizon)
        );
      })
      .slice(0, 8);
  }, [overview]);

  if (loading) {
    return <LoadingState label="Loading platform billing..." />;
  }

  return (
    <div className="space-y-8">
      {error ? <ErrorState message={error} onRetry={loadBillingWorkspace} /> : null}

      <div>
        <p className="ds-eyebrow">Billing Control</p>
        <h1 className="ds-title mt-2">Centralized subscription governance</h1>
        <p className="ds-copy mt-2 max-w-4xl">
          The Platform Owner controls plan rules, invoice generation, renewal supervision, and
          tenant commercial status. Tenant admins can review billing details, but only the owner
          control plane can issue invoices, mark payments, or suspend subscriptions.
        </p>
      </div>

      <div className="ds-kpi-grid xl:grid-cols-4">
        {cards.map((card) => (
          <MetricCard key={card.label} {...card} />
        ))}
      </div>

      <div className="grid gap-6 xl:grid-cols-[1.1fr_0.9fr]">
        <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
                Renewal Watchlist
              </p>
              <h2 className="mt-2 text-xl font-semibold text-slate-900">
                Expiring, overdue, and suspended tenants
              </h2>
            </div>
            <Link href="/platform/tenants" className="ds-button-secondary">
              All tenants
            </Link>
          </div>

          <div className="mt-6 space-y-3">
            {flaggedTenants.length ? (
              flaggedTenants.map((tenant: any) => (
                <div key={tenant.id} className="rounded-2xl border border-slate-200 p-4">
                  <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                    <div>
                      <p className="font-semibold text-slate-900">{tenant.name}</p>
                      <p className="mt-1 text-sm text-slate-500">
                        {tenant.plan} / {tenant.billingStatus}
                      </p>
                      <p className="mt-1 text-sm text-slate-500">
                        Renewal:{' '}
                        {formatBillingDate(
                          tenant?.subscription?.renewalDate ||
                            tenant?.subscription?.nextInvoiceDate ||
                            tenant?.company?.subscription?.renewalDate ||
                            tenant?.company?.subscription?.nextBillingDate
                        )}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <StatusPill
                        tone={
                          tenant.billingStatus === 'past_due'
                            ? 'overdue'
                            : tenant.status === 'suspended'
                              ? 'lost'
                              : 'due_today'
                        }
                      >
                        {tenant.billingStatus === 'past_due'
                          ? 'Past due'
                          : tenant.status === 'suspended'
                            ? 'Suspended'
                            : 'Renewal due'}
                      </StatusPill>
                      <Link
                        href={`/platform/tenants/${tenant.id}?tab=subscription`}
                        className="ds-button-primary"
                      >
                        Manage
                      </Link>
                    </div>
                  </div>
                </div>
              ))
            ) : (
              <EmptyState
                title="No subscription risk detected"
                description="Expiring, overdue, or suspended tenants will appear here for proactive billing governance."
              />
            )}
          </div>
        </section>

        <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
                Plan Catalog
              </p>
              <h2 className="mt-2 text-xl font-semibold text-slate-900">
                Active plan definitions
              </h2>
            </div>
            <Link href="/platform/settings" className="ds-button-secondary">
              Edit plans
            </Link>
          </div>

          <div className="mt-6 space-y-3">
            {(overview?.billingPlans || []).length ? (
              (overview?.billingPlans || []).map((plan: any) => (
                <div key={plan.key} className="rounded-2xl border border-slate-200 p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="font-semibold text-slate-900">{plan.name}</p>
                      <p className="mt-1 text-sm text-slate-500">{plan.description}</p>
                    </div>
                    <StatusPill tone={plan.isActive ? 'completed' : 'lost'}>
                      {plan.isActive ? 'Active' : 'Inactive'}
                    </StatusPill>
                  </div>
                  <div className="mt-4 grid gap-2 text-sm text-slate-600 md:grid-cols-2">
                    <p>{formatCurrency(plan.priceMonthly || 0)}/mo</p>
                    <p>{formatCurrency(plan.priceYearly || 0)}/yr</p>
                    <p>{plan.userLimit || 0} users</p>
                    <p>{plan.branchLimit || 0} branches</p>
                    <p>{plan.leadLimitMonthly || 0} leads / month</p>
                    <p>{plan.applicationLimitMonthly || 0} applications / month</p>
                  </div>
                </div>
              ))
            ) : (
              <EmptyState
                title="No billing plans configured"
                description="Plan rules will appear here once the control plane seeds or saves billing plans."
              />
            )}
          </div>
        </section>
      </div>

      <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
              Invoice Ledger
            </p>
            <h2 className="mt-2 text-xl font-semibold text-slate-900">
              Recent owner-issued tenant invoices
            </h2>
          </div>
          <Link href="/platform/tenants" className="ds-button-secondary">
            Review tenants
          </Link>
        </div>

        <div className="mt-6 space-y-3">
          {(overview?.recentTenantInvoices || []).length ? (
            (overview?.recentTenantInvoices || []).slice(0, 8).map((invoice: any) => (
              <div key={invoice._id} className="rounded-2xl border border-slate-200 p-4">
                <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                  <div>
                    <p className="font-semibold text-slate-900">{invoice.invoiceNumber}</p>
                    <p className="mt-1 text-sm text-slate-500">
                      {invoice.planName || invoice.planKey || 'Plan'} / {invoice.billingPeriodLabel || 'Manual period'}
                    </p>
                    <p className="mt-1 text-sm text-slate-500">
                      Due {formatBillingDate(invoice.dueDate)}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <StatusPill
                      tone={
                        invoice.status === 'paid'
                          ? 'completed'
                          : invoice.status === 'overdue'
                            ? 'overdue'
                            : 'pending'
                      }
                    >
                      {invoice.status}
                    </StatusPill>
                    <p className="font-semibold text-slate-900">
                      {formatCurrency(invoice.amount || 0, invoice.currency || 'USD')}
                    </p>
                  </div>
                </div>
              </div>
            ))
          ) : (
            <EmptyState
              title="No platform invoices yet"
              description="Owner-issued subscription invoices will appear here as tenants are billed manually."
            />
          )}
        </div>
      </section>

      <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
              Distribution
            </p>
            <h2 className="mt-2 text-xl font-semibold text-slate-900">
              Plan adoption across the platform
            </h2>
          </div>
          <Link href="/platform/dashboard" className="ds-button-secondary">
            Overview
          </Link>
        </div>

        <div className="mt-6 grid gap-4 md:grid-cols-3">
          {Object.entries(overview?.subscriptionDistribution || {}).length ? (
            Object.entries(overview?.subscriptionDistribution || {}).map(([planKey, count]: [string, any]) => (
              <div key={planKey} className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                <p className="font-semibold text-slate-900">{planKey}</p>
                <p className="mt-2 text-2xl font-semibold text-slate-950">{count}</p>
                <p className="mt-1 text-sm text-slate-500">tenants on this plan</p>
              </div>
            ))
          ) : (
            <EmptyState
              title="No plan distribution yet"
              description="Distribution analytics will appear once tenant subscriptions are saved."
            />
          )}
        </div>
      </section>
    </div>
  );
}
