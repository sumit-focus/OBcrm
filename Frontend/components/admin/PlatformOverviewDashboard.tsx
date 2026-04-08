'use client';

import Link from 'next/link';
import { type ComponentType, useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  CreditCard,
  Receipt,
  ShieldAlert,
  TrendingUp,
  Users,
  Workflow,
} from 'lucide-react';
import PlatformShell from '@/components/admin/platform-shell-core';
import {
  EmptyState,
  ErrorState,
  LoadingState,
  StatusPill,
  formatCurrency,
  formatDateTime,
} from '@/components/app/shared';
import { superAdminAPI } from '@/services/api';

const formatLabel = (value: string) =>
  String(value || '')
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (character) => character.toUpperCase());

const getHealthTone = (score: number) => {
  if (score >= 85) {
    return 'completed';
  }

  if (score >= 70) {
    return 'due_today';
  }

  return 'overdue';
};

const getBillingTone = (status: string) => {
  const normalized = String(status || '').toLowerCase();

  if (['active', 'paid'].includes(normalized)) {
    return 'completed';
  }

  if (['trial', 'pending'].includes(normalized)) {
    return 'due_today';
  }

  if (['past_due', 'overdue', 'cancelled', 'suspended'].includes(normalized)) {
    return 'overdue';
  }

  return normalized || 'new';
};

const getTopEntries = (record: Record<string, number> = {}, limit = 5) =>
  Object.entries(record || {})
    .sort((left, right) => Number(right[1] || 0) - Number(left[1] || 0))
    .slice(0, limit);

const StatCard = ({
  label,
  value,
  helper,
  icon: Icon,
  accent,
}: {
  label: string;
  value: string | number;
  helper: string;
  icon: ComponentType<{ className?: string }>;
  accent: string;
}) => (
  <div className="rounded-[1.75rem] border border-slate-200 bg-white p-5 shadow-sm">
    <div className="flex items-start justify-between gap-4">
      <div>
        <p className="text-[0.72rem] font-semibold uppercase tracking-[0.24em] text-slate-500">
          {label}
        </p>
        <p className="mt-4 text-3xl font-semibold tracking-tight text-slate-950">{value}</p>
        <p className="mt-2 text-sm text-slate-500">{helper}</p>
      </div>
      <div
        className={`flex h-12 w-12 items-center justify-center rounded-2xl text-white shadow-lg ${accent}`}
      >
        <Icon className="h-5 w-5" />
      </div>
    </div>
  </div>
);

export default function PlatformOverviewDashboard() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [overview, setOverview] = useState<any>(null);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError('');

    try {
      const response = await superAdminAPI.getOverview();
      setOverview(response.data?.data || null);
    } catch (requestError: any) {
      setError(
        requestError?.response?.data?.message ||
          requestError?.message ||
          'Failed to load platform overview.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const topModuleUsage = useMemo(
    () => getTopEntries(overview?.moduleUsage || {}, 6),
    [overview]
  );

  return (
    <PlatformShell>
      {loading ? <LoadingState label="Loading platform command center..." /> : null}
      {!loading && error ? <ErrorState message={error} onRetry={loadDashboard} /> : null}

      {!loading && !error && overview ? (
        <div className="space-y-6">
          <section className="overflow-hidden rounded-[2rem] border border-slate-200 bg-[radial-gradient(circle_at_top_left,_rgba(15,23,42,0.96),_rgba(15,23,42,0.88)_42%,_rgba(30,41,59,0.96)_100%)] p-8 text-white shadow-[0_32px_80px_rgba(15,23,42,0.28)]">
            <div className="flex flex-col gap-6 xl:flex-row xl:items-end xl:justify-between">
              <div className="max-w-3xl">
                <p className="text-xs font-semibold uppercase tracking-[0.28em] text-teal-200">
                  Platform Command Center
                </p>
                <h1 className="mt-4 text-3xl font-semibold tracking-tight sm:text-4xl">
                  Executive visibility across tenant health, billing pressure, and launch readiness.
                </h1>
                <p className="mt-4 max-w-2xl text-sm leading-6 text-slate-300 sm:text-base">
                  This view now reflects the real super-admin overview payload, so tenant growth,
                  overdue billing, onboarding risk, and support load stay visible in one place.
                </p>
              </div>

              <div className="flex flex-col gap-3 sm:flex-row">
                <Link
                  href="/platform/tenants"
                  className="inline-flex items-center justify-center gap-2 rounded-2xl bg-white px-5 py-3 text-sm font-semibold text-slate-950 shadow-lg transition hover:bg-slate-100"
                >
                  Manage tenants
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  href="/platform/onboarding"
                  className="inline-flex items-center justify-center gap-2 rounded-2xl border border-white/15 bg-white/10 px-5 py-3 text-sm font-semibold text-white backdrop-blur transition hover:bg-white/15"
                >
                  Create tenant
                </Link>
              </div>
            </div>

            <div className="mt-8 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
              <StatCard
                label="Tenants"
                value={overview.kpis?.totalTenants || 0}
                helper={`${overview.billingOverview?.activeTenants || 0} active subscriptions`}
                icon={Building2}
                accent="bg-slate-900"
              />
              <StatCard
                label="Users"
                value={overview.kpis?.totalUsers || 0}
                helper={`${overview.kpis?.totalBranches || 0} active branches`}
                icon={Users}
                accent="bg-teal-600"
              />
              <StatCard
                label="MRR"
                value={formatCurrency(overview.billingOverview?.mrr || 0)}
                helper={`${formatCurrency(overview.billingOverview?.arr || 0)} ARR run-rate`}
                icon={TrendingUp}
                accent="bg-violet-600"
              />
              <StatCard
                label="Collected"
                value={formatCurrency(overview.billingOverview?.totalRevenue || 0)}
                helper={`${overview.billingOverview?.totalInvoices || 0} owner invoices tracked`}
                icon={CreditCard}
                accent="bg-emerald-600"
              />
            </div>
          </section>

          <section className="grid gap-4 xl:grid-cols-4">
            <StatCard
              label="Past Due"
              value={overview.supportTools?.pastDueTenants || 0}
              helper="Tenants with billing pressure"
              icon={ShieldAlert}
              accent="bg-rose-600"
            />
            <StatCard
              label="Low Health"
              value={overview.supportTools?.lowHealthTenants || 0}
              helper="Tenants below health score 70"
              icon={AlertTriangle}
              accent="bg-amber-500"
            />
            <StatCard
              label="Onboarding Alerts"
              value={overview.supportTools?.onboardingAlerts || 0}
              helper="Tenants needing setup intervention"
              icon={Workflow}
              accent="bg-sky-600"
            />
            <StatCard
              label="Pending Cash"
              value={formatCurrency(overview.billingOverview?.pendingPayments || 0)}
              helper={`${overview.billingOverview?.overdueInvoices || 0} overdue invoices`}
              icon={Receipt}
              accent="bg-indigo-600"
            />
          </section>

          <div className="grid gap-6 xl:grid-cols-[minmax(0,1.25fr)_minmax(320px,0.75fr)]">
            <section className="rounded-[1.75rem] border border-slate-200 bg-white p-6 shadow-sm">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
                    Tenant Oversight
                  </p>
                  <h2 className="mt-2 text-2xl font-semibold text-slate-950">
                    Production tenants, health, and warning load
                  </h2>
                  <p className="mt-2 text-sm text-slate-500">
                    The most recent tenants are ranked with live plan, billing, and health context.
                  </p>
                </div>
                <Link
                  href="/platform/tenants"
                  className="rounded-2xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
                >
                  Open tenant registry
                </Link>
              </div>

              {overview.tenants?.length ? (
                <div className="mt-6 overflow-hidden rounded-[1.25rem] border border-slate-200">
                  <table className="w-full min-w-[820px] divide-y divide-slate-200">
                    <thead className="bg-slate-50">
                      <tr>
                        <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-[0.16em] text-slate-500">
                          Tenant
                        </th>
                        <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-[0.16em] text-slate-500">
                          Plan
                        </th>
                        <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-[0.16em] text-slate-500">
                          Health
                        </th>
                        <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-[0.16em] text-slate-500">
                          Billing
                        </th>
                        <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-[0.16em] text-slate-500">
                          Footprint
                        </th>
                        <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-[0.16em] text-slate-500">
                          Warnings
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {overview.tenants.slice(0, 8).map((tenant: any) => (
                        <tr key={tenant.id} className="align-top">
                          <td className="px-4 py-4">
                            <div>
                              <p className="font-semibold text-slate-900">{tenant.name}</p>
                              <p className="mt-1 text-sm text-slate-500">
                                Created {formatDateTime(tenant.createdAt)}
                              </p>
                            </div>
                          </td>
                          <td className="px-4 py-4">
                            <StatusPill tone="new">{formatLabel(tenant.plan || 'custom')}</StatusPill>
                          </td>
                          <td className="px-4 py-4">
                            <div className="flex items-center gap-3">
                              <StatusPill tone={getHealthTone(Number(tenant.healthScore || 0))}>
                                {tenant.healthScore || 0}
                              </StatusPill>
                              <span className="text-sm text-slate-500">health score</span>
                            </div>
                          </td>
                          <td className="px-4 py-4">
                            <div className="space-y-2">
                              <StatusPill tone={getBillingTone(tenant.billingStatus)}>
                                {formatLabel(tenant.billingStatus || 'unknown')}
                              </StatusPill>
                              <StatusPill tone={getBillingTone(tenant.status)}>
                                {formatLabel(tenant.status || 'active')}
                              </StatusPill>
                            </div>
                          </td>
                          <td className="px-4 py-4 text-sm text-slate-600">
                            <p>{tenant.usersCount || 0} users</p>
                            <p className="mt-1">{tenant.branchCount || 0} branches</p>
                            <p className="mt-1">{(tenant.countries || []).join(', ') || 'No country set'}</p>
                          </td>
                          <td className="px-4 py-4">
                            {tenant.warnings?.length ? (
                              <div className="space-y-2">
                                {tenant.warnings.slice(0, 2).map((warning: string) => (
                                  <p
                                    key={warning}
                                    className="rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-800"
                                  >
                                    {warning}
                                  </p>
                                ))}
                              </div>
                            ) : (
                              <p className="text-sm text-slate-500">No active warnings.</p>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="mt-6">
                  <EmptyState
                    title="No tenants yet"
                    description="Create the first tenant to initialize platform operations."
                  />
                </div>
              )}
            </section>

            <div className="space-y-6">
              <section className="rounded-[1.75rem] border border-slate-200 bg-white p-6 shadow-sm">
                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
                  Module Adoption
                </p>
                <h2 className="mt-2 text-xl font-semibold text-slate-950">
                  Most enabled workflow modules
                </h2>

                {topModuleUsage.length ? (
                  <div className="mt-5 space-y-3">
                    {topModuleUsage.map(([moduleName, count]) => (
                      <div
                        key={moduleName}
                        className="rounded-[1.2rem] border border-slate-200 bg-slate-50 px-4 py-3"
                      >
                        <div className="flex items-center justify-between gap-4">
                          <p className="font-semibold text-slate-900">{formatLabel(moduleName)}</p>
                          <StatusPill tone="completed">{count}</StatusPill>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="mt-5">
                    <EmptyState
                      title="No module usage yet"
                      description="Enabled features will appear once subscriptions start using workflow modules."
                    />
                  </div>
                )}
              </section>

              <section className="rounded-[1.75rem] border border-slate-200 bg-white p-6 shadow-sm">
                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
                  Recent Activity
                </p>
                <h2 className="mt-2 text-xl font-semibold text-slate-950">
                  Latest owner and tenant events
                </h2>

                {overview.recentAuditLogs?.length ? (
                  <div className="mt-5 space-y-3">
                    {overview.recentAuditLogs.slice(0, 6).map((log: any, index: number) => (
                      <div
                        key={`${log._id || log.createdAt || index}`}
                        className="rounded-[1.2rem] border border-slate-200 bg-slate-50 px-4 py-3"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <p className="font-semibold text-slate-900">
                              {formatLabel(log.action || log.resource || 'activity')}
                            </p>
                            <p className="mt-1 text-sm text-slate-500">
                              {log.resourceName || log.resource || 'Platform event'}
                            </p>
                          </div>
                          <StatusPill tone={getBillingTone(log.status || 'completed')}>
                            {formatLabel(log.status || 'success')}
                          </StatusPill>
                        </div>
                        <p className="mt-3 text-xs text-slate-400">
                          {formatDateTime(log.createdAt)}
                        </p>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="mt-5">
                    <EmptyState
                      title="No recent audit activity"
                      description="Owner and automation events will stream here once the platform is active."
                    />
                  </div>
                )}
              </section>
            </div>
          </div>
        </div>
      ) : null}
    </PlatformShell>
  );
}
