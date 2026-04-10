'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  CreditCard,
  Database,
  ShieldAlert,
  TrendingUp,
  Users,
  Workflow,
} from 'lucide-react';
import AnalyticsCharts, { type ChartDefinition } from '@/components/product/AnalyticsCharts';
import DashboardCards from '@/components/product/DashboardCards';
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

const getBillingTone = (status: string) => {
  const normalized = String(status || '').toLowerCase();

  if (['active', 'paid'].includes(normalized)) {
    return 'completed';
  }

  if (['trial', 'pending'].includes(normalized)) {
    return 'due_today';
  }

  return 'overdue';
};

export default function PlatformOverviewDashboard() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [overview, setOverview] = useState<any>(null);
  const [systemHealth, setSystemHealth] = useState<any>(null);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError('');

    try {
      const [overviewResponse, systemHealthResponse] = await Promise.all([
        superAdminAPI.getOverview(),
        superAdminAPI.getSystemHealth(),
      ]);
      setOverview(overviewResponse.data?.data || null);
      setSystemHealth(systemHealthResponse.data?.data || null);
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

  const chartDefinitions = useMemo<ChartDefinition[]>(() => {
    const tenants = overview?.tenants || [];
    const moduleUsage = overview?.moduleUsage || {};
    const moduleLabels = Object.keys(moduleUsage).map(formatLabel);
    const moduleCounts = Object.values(moduleUsage).map((value) => Number(value || 0));

    return [
      {
        id: 'tenant-health',
        title: 'Tenant health scores',
        description: 'Newest tenant workspaces and their current readiness score.',
        type: 'bar' as const,
        data: {
          labels: tenants.slice(0, 6).map((tenant: any) => tenant.name),
          datasets: [
            {
              label: 'Health score',
              data: tenants.slice(0, 6).map((tenant: any) => Number(tenant.healthScore || 0)),
              backgroundColor: '#113a63',
              borderRadius: 12,
            },
          ],
        },
      },
      {
        id: 'module-adoption',
        title: 'Module adoption',
        description: 'Highest-usage workflow modules across all active subscriptions.',
        type: 'doughnut' as const,
        data: {
          labels: moduleLabels,
          datasets: [
            {
              label: 'Enabled count',
              data: moduleCounts,
              backgroundColor: ['#113a63', '#1d4ed8', '#3b82f6', '#c49b2a', '#0f172a', '#f59e0b'],
            },
          ],
        },
      },
      {
        id: 'revenue-profile',
        title: 'Commercial profile',
        description: 'MRR, ARR, pending cash, and collected revenue from the live overview payload.',
        type: 'line' as const,
        data: {
          labels: ['MRR', 'ARR', 'Pending', 'Collected'],
          datasets: [
            {
              label: 'Revenue',
              data: [
                overview?.billingOverview?.mrr || 0,
                overview?.billingOverview?.arr || 0,
                overview?.billingOverview?.pendingPayments || 0,
                overview?.billingOverview?.totalRevenue || 0,
              ],
              fill: true,
              borderColor: '#1d4ed8',
              backgroundColor: 'rgba(29, 78, 216, 0.12)',
              tension: 0.35,
            },
          ],
        },
      },
    ];
  }, [overview]);

  const serviceCards = useMemo(() => systemHealth?.services || [], [systemHealth]);

  return (
    <>
      {loading ? <LoadingState label="Loading platform command center..." /> : null}
      {!loading && error ? <ErrorState message={error} onRetry={loadDashboard} /> : null}

      {!loading && !error && overview ? (
        <div className="space-y-6">
          <section className="overflow-hidden rounded-[2rem] border border-slate-200 bg-[radial-gradient(circle_at_top_left,_rgba(15,23,42,0.96),_rgba(15,23,42,0.88)_42%,_rgba(30,41,59,0.96)_100%)] p-8 text-white shadow-[0_32px_80px_rgba(15,23,42,0.28)]">
            <div className="flex flex-col gap-6 xl:flex-row xl:items-end xl:justify-between">
              <div className="max-w-3xl">
                <p className="text-xs font-semibold uppercase tracking-[0.28em] text-sky-200">
                  Platform Command Center
                </p>
                <h1 className="mt-4 text-3xl font-semibold tracking-tight sm:text-4xl">
                  Executive visibility across tenant health, billing pressure, and launch readiness.
                </h1>
                <p className="mt-4 max-w-2xl text-sm leading-6 text-slate-300 sm:text-base">
                  This dashboard keeps tenant growth, overdue billing, onboarding risk, and support load visible in one polished owner view.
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
          </section>

          <DashboardCards
            items={[
              {
                label: 'Tenants',
                value: overview.kpis?.totalTenants || 0,
                helper: `${overview.billingOverview?.activeTenants || 0} active subscriptions`,
                icon: Building2,
                tone: 'slate',
              },
              {
                label: 'Users',
                value: overview.kpis?.totalUsers || 0,
                helper: `${overview.kpis?.totalBranches || 0} active branches`,
                icon: Users,
                tone: 'sky',
              },
              {
                label: 'MRR',
                value: formatCurrency(overview.billingOverview?.mrr || 0),
                helper: `${formatCurrency(overview.billingOverview?.arr || 0)} ARR run-rate`,
                icon: TrendingUp,
                tone: 'indigo',
              },
              {
                label: 'Past due',
                value: overview.supportTools?.pastDueTenants || 0,
                helper: 'Tenants with billing pressure',
                icon: ShieldAlert,
                tone: 'amber',
              },
            ]}
          />

          {systemHealth ? (
            <section className="rounded-[1.85rem] border border-slate-200 bg-white/95 p-6 shadow-[0_24px_80px_rgba(15,23,42,0.08)]">
              <div className="flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.22em] text-slate-500">
                    System Health
                  </p>
                  <h2 className="mt-2 text-2xl font-semibold tracking-[-0.04em] text-slate-950">
                    Platform services, auth, database, and automation posture
                  </h2>
                  <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-500">
                    Use the control plane health view to validate that tenant growth is backed by a stable backend, database connection, and automation layer.
                  </p>
                </div>
                <StatusPill tone={getBillingTone(systemHealth.overallStatus || 'healthy')}>
                  {formatLabel(systemHealth.overallStatus || 'healthy')}
                </StatusPill>
              </div>

              <div className="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
                {(serviceCards.length ? serviceCards : []).map((service: any) => (
                  <div key={service.key} className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-4">
                    <div className="flex items-center justify-between gap-3">
                      <p className="text-sm font-semibold text-slate-950">{service.label}</p>
                      <StatusPill tone={getBillingTone(service.status || 'healthy')}>
                        {formatLabel(service.status || 'healthy')}
                      </StatusPill>
                    </div>
                    <p className="mt-3 text-sm leading-6 text-slate-600">{service.message}</p>
                  </div>
                ))}
              </div>

              <div className="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
                <div className="rounded-2xl bg-slate-950 px-4 py-4 text-white">
                  <p className="text-[0.68rem] font-semibold uppercase tracking-[0.18em] text-slate-300">
                    Active tenants
                  </p>
                  <p className="mt-2 text-3xl font-semibold">
                    {systemHealth.kpis?.activeTenantCount || 0}
                  </p>
                </div>
                <div className="rounded-2xl bg-slate-50 px-4 py-4">
                  <p className="text-[0.68rem] font-semibold uppercase tracking-[0.18em] text-slate-500">
                    Active users
                  </p>
                  <p className="mt-2 text-3xl font-semibold text-slate-950">
                    {systemHealth.kpis?.activeUserCount || 0}
                  </p>
                </div>
                <div className="rounded-2xl bg-slate-50 px-4 py-4">
                  <p className="text-[0.68rem] font-semibold uppercase tracking-[0.18em] text-slate-500">
                    Automation rules
                  </p>
                  <p className="mt-2 text-3xl font-semibold text-slate-950">
                    {systemHealth.kpis?.activeAutomationCount || 0}
                  </p>
                </div>
                <div className="rounded-2xl bg-slate-50 px-4 py-4">
                  <p className="text-[0.68rem] font-semibold uppercase tracking-[0.18em] text-slate-500">
                    Checked
                  </p>
                  <p className="mt-2 text-sm font-semibold text-slate-950">
                    {formatDateTime(systemHealth.checkedAt)}
                  </p>
                </div>
              </div>
            </section>
          ) : null}

          <AnalyticsCharts
            title="Platform analytics"
            description="Minimal executive charts with current tenant health, adoption, and billing visibility."
            insights={[
              {
                label: 'Collected',
                value: formatCurrency(overview.billingOverview?.totalRevenue || 0),
                helper: `${overview.billingOverview?.totalInvoices || 0} tracked invoices`,
              },
              {
                label: 'Pending cash',
                value: formatCurrency(overview.billingOverview?.pendingPayments || 0),
                helper: `${overview.billingOverview?.overdueInvoices || 0} overdue invoices`,
              },
              {
                label: 'Low health',
                value: overview.supportTools?.lowHealthTenants || 0,
                helper: 'Tenants below health score 70',
              },
              {
                label: 'Onboarding alerts',
                value: overview.supportTools?.onboardingAlerts || 0,
                helper: 'Requires launch intervention',
              },
            ]}
            charts={chartDefinitions}
          />

          <div className="grid gap-6 xl:grid-cols-[minmax(0,1.2fr)_minmax(320px,0.8fr)]">
            <section className="rounded-[1.75rem] border border-slate-200 bg-white p-6 shadow-sm">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
                    Tenant oversight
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
                            <StatusPill tone="pending">{formatLabel(tenant.plan || 'custom')}</StatusPill>
                          </td>
                          <td className="px-4 py-4">
                            <StatusPill tone={Number(tenant.healthScore || 0) >= 85 ? 'completed' : Number(tenant.healthScore || 0) >= 70 ? 'due_today' : 'overdue'}>
                              {tenant.healthScore || 0}
                            </StatusPill>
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

            <section className="space-y-6">
              <div className="rounded-[1.75rem] border border-slate-200 bg-white p-6 shadow-sm">
                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
                  Support tools
                </p>
                <div className="mt-4 space-y-3">
                  <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-4">
                    <div className="flex items-center gap-3">
                      <AlertTriangle className="h-5 w-5 text-amber-600" />
                      <div>
                        <p className="font-semibold text-amber-900">Low health tenants</p>
                        <p className="text-sm text-amber-700">
                          {overview.supportTools?.lowHealthTenants || 0} workspaces need executive attention.
                        </p>
                      </div>
                    </div>
                  </div>
                  <div className="rounded-2xl border border-sky-200 bg-sky-50 px-4 py-4">
                    <div className="flex items-center gap-3">
                      <Workflow className="h-5 w-5 text-sky-600" />
                      <div>
                        <p className="font-semibold text-sky-900">Onboarding alerts</p>
                        <p className="text-sm text-sky-700">
                          {overview.supportTools?.onboardingAlerts || 0} launch paths need setup intervention.
                        </p>
                      </div>
                    </div>
                  </div>
                  <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-4">
                    <div className="flex items-center gap-3">
                      <CreditCard className="h-5 w-5 text-rose-600" />
                      <div>
                        <p className="font-semibold text-rose-900">Overdue invoices</p>
                        <p className="text-sm text-rose-700">
                          {overview.billingOverview?.overdueInvoices || 0} invoices remain unpaid.
                        </p>
                      </div>
                    </div>
                  </div>
                  <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-4">
                    <div className="flex items-center gap-3">
                      <Database className="h-5 w-5 text-slate-600" />
                      <div>
                        <p className="font-semibold text-slate-900">Control plane status</p>
                        <p className="text-sm text-slate-600">
                          {formatLabel(systemHealth?.overallStatus || 'healthy')} across the owner services.
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="rounded-[1.75rem] border border-slate-200 bg-white p-6 shadow-sm">
                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
                  Recent activity
                </p>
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
              </div>

              {systemHealth?.issueLogs?.length ? (
                <div className="rounded-[1.75rem] border border-slate-200 bg-white p-6 shadow-sm">
                  <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
                    Health incidents
                  </p>
                  <div className="mt-5 space-y-3">
                    {systemHealth.issueLogs.slice(0, 5).map((log: any) => (
                      <div key={`${log.source}-${log.id}`} className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3">
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <p className="text-sm font-semibold text-slate-950">
                              {formatLabel(log.source || 'issue')}
                            </p>
                            <p className="mt-1 text-sm text-slate-600">{log.message}</p>
                          </div>
                          <StatusPill tone={getBillingTone(log.status || 'degraded')}>
                            {formatLabel(log.status || 'degraded')}
                          </StatusPill>
                        </div>
                        <p className="mt-2 text-xs text-slate-400">
                          {formatDateTime(log.occurredAt)}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}
            </section>
          </div>
        </div>
      ) : null}
    </>
  );
}
