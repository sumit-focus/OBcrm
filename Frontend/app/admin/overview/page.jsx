'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BadgeHelp,
  BarChart3,
  Building2,
  CreditCard,
  Globe2,
  Layers3,
  ShieldCheck,
  Sparkles,
  Users,
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import {
  DashboardBarList,
  DashboardHero,
  DashboardKpiCard,
  DashboardPanel,
  DashboardSkeletonPage,
  DashboardTimeline,
} from '@/components/Dashboard/dashboard-primitives';
import { EmptyState, ErrorState, StatusPill } from '@/components/app/shared';
import { useAuth } from '@/context/AuthContext';
import { superAdminAPI } from '@/services/api';
import { useTenantStore } from '@/context/AppDataStore';

const FILTERS = ['all', 'active', 'trial', 'suspended'];
const toArray = (value) => (Array.isArray(value) ? value : []);

export default function SuperAdminOverviewPage() {
  const router = useRouter();
  const { login } = useAuth();
  const [statusFilter, setStatusFilter] = useState('all');
  const [impersonatingId, setImpersonatingId] = useState('');
  const [actionError, setActionError] = useState('');
  const [systemHealth, setSystemHealth] = useState(null);
  const [loadingHealth, setLoadingHealth] = useState(true);
  const { overview, loadingOverview, error: storeError, loadOverview } = useTenantStore();

  const error = actionError || storeError;

  useEffect(() => {
    let active = true;

    Promise.allSettled([loadOverview(), superAdminAPI.getSystemHealth()])
      .then((results) => {
        if (!active) return;
        if (results[1].status === 'fulfilled') {
          setSystemHealth(results[1].value?.data?.data || null);
        }
      })
      .finally(() => {
        if (active) setLoadingHealth(false);
      });

    return () => {
      active = false;
    };
  }, [loadOverview]);

  const visibleTenants = useMemo(() => {
    const items = overview?.tenants || [];
    if (statusFilter === 'all') return items;
    return items.filter((tenant) => tenant.status === statusFilter);
  }, [overview, statusFilter]);

  const handleImpersonate = async (tenantId) => {
    setImpersonatingId(tenantId);
    setActionError('');
    try {
      const response = await superAdminAPI.impersonateTenant(tenantId);
      await login(response.data?.data);
      router.push('/tenant/dashboard');
    } catch (requestError) {
      setActionError(
        requestError?.response?.data?.message ||
          requestError?.message ||
          'Failed to impersonate tenant.'
      );
    } finally {
      setImpersonatingId('');
    }
  };

  const kpis = [
    {
      tone: 'slate',
      icon: Building2,
      label: 'Total tenants',
      value: overview?.kpis?.totalTenants || 0,
      helper: 'Consultancies onboarded on the platform',
      href: '/platform/tenants',
    },
    {
      tone: 'emerald',
      icon: ShieldCheck,
      label: 'Active tenants',
      value:
        (overview?.kpis?.totalTenants || 0) - (overview?.supportTools?.suspendedTenants || 0),
      helper: 'Tenants with active operating status',
      href: '/platform/tenants',
    },
    {
      tone: 'amber',
      icon: AlertTriangle,
      label: 'Suspended / risk',
      value:
        (overview?.supportTools?.suspendedTenants || 0) +
        (overview?.supportTools?.pastDueTenants || 0),
      helper: 'Suspended or billing-risk tenants',
      href: '/platform/alerts',
    },
    {
      tone: 'sky',
      icon: Users,
      label: 'Platform users',
      value: overview?.kpis?.totalUsers || 0,
      helper: 'Active users across every tenant',
      href: '/platform/tenants',
    },
    {
      tone: 'teal',
      icon: Globe2,
      label: 'Branch count',
      value: overview?.kpis?.totalBranches || 0,
      helper: 'Head office and branch network totals',
      href: '/platform/tenants',
    },
    {
      tone: 'indigo',
      icon: CreditCard,
      label: 'MRR',
      value: `$${Number(overview?.billingOverview?.mrr || 0).toLocaleString()}`,
      helper: 'Current recurring revenue snapshot',
      href: '/platform/billing',
    },
    {
      tone: 'violet',
      icon: BarChart3,
      label: 'Total revenue',
      value: `$${Number(overview?.billingOverview?.totalRevenue || 0).toLocaleString()}`,
      helper: 'Paid tenant invoice value to date',
      href: '/platform/billing',
    },
    {
      tone: systemHealth?.overallStatus === 'healthy' ? 'emerald' : 'rose',
      icon: Activity,
      label: 'System health',
      value: systemHealth?.overallStatus || 'checking',
      helper: 'Live API, DB, auth, and automation status',
      href: '/platform/alerts',
    },
  ];

  const actionItems = [
    {
      id: 'past-due',
      title: 'Past due tenants',
      description: `${overview?.supportTools?.pastDueTenants || 0} tenants need billing follow-up.`,
    },
    {
      id: 'onboarding',
      title: 'Onboarding watch',
      description: `${overview?.supportTools?.onboardingAlerts || 0} tenants need setup follow-through.`,
    },
    {
      id: 'low-health',
      title: 'Low health tenants',
      description: `${overview?.supportTools?.lowHealthTenants || 0} tenants are below healthy configuration threshold.`,
    },
    {
      id: 'expiring',
      title: 'Expiring subscriptions',
      description: `${overview?.billingOverview?.expiringSubscriptions || 0} subscriptions are nearing renewal.`,
    },
  ];

  const growthMix = Object.entries(overview?.subscriptionDistribution || {}).map(([label, value]) => ({
    label,
    value: Number(value || 0),
  }));

  const moduleUsage = Object.entries(overview?.moduleUsage || {})
    .sort((left, right) => right[1] - left[1])
    .slice(0, 6)
    .map(([label, value]) => ({
      label,
      value: Number(value || 0),
    }));

  const auditItems = (overview?.recentAuditLogs || []).slice(0, 8).map((log) => ({
    id: log._id,
    title: `${log.action} on ${log.resource}`,
    description: `${log.userName || 'System'} · ${new Date(log.createdAt).toLocaleString()}`,
    timestamp: new Date(log.createdAt).toLocaleString(),
    tone: log.status === 'failure' ? 'overdue' : 'completed',
  }));

  const healthItems = (systemHealth?.services || []).map((service) => ({
    label: service.label,
    value: 1,
    helper: service.message,
    tone:
      service.status === 'healthy'
        ? 'emerald'
        : service.status === 'degraded'
          ? 'amber'
          : 'rose',
    badge: <StatusPill tone={service.status === 'healthy' ? 'completed' : service.status === 'degraded' ? 'pending' : 'overdue'}>{service.status}</StatusPill>,
  }));

  if (loadingOverview || loadingHealth) {
    return <DashboardSkeletonPage />;
  }

  return (
    <div className="space-y-6">
      {error ? <ErrorState message={error} onRetry={loadOverview} /> : null}

      <DashboardHero
        eyebrow="Platform Owner Dashboard"
        title="Owner command center"
        description="A control tower for tenant health, billing, platform reliability, onboarding pressure, and live operating risk across the whole SaaS."
        actions={
          <>
            <Link href="/platform/onboarding" className="inline-flex items-center gap-2 rounded-[1.1rem] bg-slate-950 px-4 py-3 text-sm font-semibold text-white transition hover:bg-slate-800">
              <Sparkles className="h-4 w-4" />
              New tenant
            </Link>
            <Link href="/platform/billing" className="inline-flex items-center gap-2 rounded-[1.1rem] border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50">
              <CreditCard className="h-4 w-4" />
              Billing
            </Link>
          </>
        }
        metrics={[
          { label: 'Tenants', value: overview?.kpis?.totalTenants || 0, helper: 'Platform-wide consultancy count' },
          { label: 'Alerts', value: (overview?.supportTools?.pastDueTenants || 0) + (overview?.supportTools?.onboardingAlerts || 0), helper: 'Billing and onboarding signals' },
          { label: 'Overall health', value: systemHealth?.overallStatus || 'unknown', helper: 'API, database, auth, and automation' },
        ]}
        aside={
          <div className="rounded-[1.7rem] border border-slate-200/90 bg-white/92 p-5 shadow-[0_24px_80px_rgba(15,23,42,0.08)]">
            <p className="text-[0.68rem] font-semibold uppercase tracking-[0.22em] text-slate-500">Action center</p>
            <div className="mt-4 space-y-3">
              {actionItems.map((item) => (
                <div key={item.id} className="rounded-[1.1rem] bg-slate-50 px-3 py-3">
                  <p className="text-sm font-semibold text-slate-950">{item.title}</p>
                  <p className="mt-1 text-sm text-slate-500">{item.description}</p>
                </div>
              ))}
            </div>
          </div>
        }
      />

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4 2xl:grid-cols-8">
        {kpis.map((item) => (
          <DashboardKpiCard key={item.label} {...item} />
        ))}
      </div>

      <DashboardPanel
        eyebrow="Tenant Overview Board"
        title="Priority tenant board"
        description="Live commercial and operational status for the most relevant tenant records."
        actions={
          <div className="flex flex-wrap gap-2">
            {FILTERS.map((filter) => (
              <button
                key={filter}
                type="button"
                onClick={() => setStatusFilter(filter)}
                className={`rounded-full px-3 py-2 text-xs font-semibold uppercase tracking-[0.18em] transition ${
                  statusFilter === filter
                    ? 'bg-slate-950 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {filter}
              </button>
            ))}
          </div>
        }
      >
        {visibleTenants.length ? (
          <div className="grid gap-4 xl:grid-cols-2 2xl:grid-cols-3">
            {visibleTenants.map((tenant) => (
              <article key={tenant.id} className="rounded-[1.5rem] border border-slate-200 bg-[linear-gradient(180deg,rgba(255,255,255,0.98)_0%,rgba(248,250,252,0.92)_100%)] p-5 shadow-[0_18px_50px_rgba(15,23,42,0.06)]">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-950 text-sm font-semibold text-white">
                      {tenant.name
                        .split(' ')
                        .filter(Boolean)
                        .slice(0, 2)
                        .map((item) => item[0])
                        .join('')}
                    </div>
                    <div>
                      <p className="font-semibold text-slate-900">{tenant.name}</p>
                      <p className="mt-1 text-sm text-slate-500">{tenant.plan} / {tenant.billingStatus}</p>
                    </div>
                  </div>
                  <StatusPill tone={tenant.status === 'active' ? 'completed' : tenant.status === 'trial' ? 'due_today' : 'overdue'}>
                    {tenant.status}
                  </StatusPill>
                </div>

                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  <div className="rounded-2xl bg-slate-50 p-4">
                    <p className="text-[0.68rem] font-semibold uppercase tracking-[0.2em] text-slate-500">Users</p>
                    <p className="mt-2 text-2xl font-semibold text-slate-950">{tenant.usersCount}</p>
                  </div>
                  <div className="rounded-2xl bg-slate-50 p-4">
                    <p className="text-[0.68rem] font-semibold uppercase tracking-[0.2em] text-slate-500">Branches</p>
                    <p className="mt-2 text-2xl font-semibold text-slate-950">{tenant.branchCount}</p>
                  </div>
                </div>

                <div className="mt-4 rounded-2xl border border-slate-200 bg-white p-4">
                  <div className="flex items-center justify-between gap-3">
                    <p className="text-sm font-semibold text-slate-700">Health score</p>
                    <p className="text-lg font-semibold text-slate-950">{tenant.healthScore}/100</p>
                  </div>
                  <p className="mt-2 text-sm text-slate-500">
                    {tenant.warnings?.length ? tenant.warnings[0] : 'Tenant is operating cleanly.'}
                  </p>
                </div>

                <div className="mt-5 flex flex-wrap gap-2">
                  <Link href={`/platform/tenants/${tenant.id}`} className="inline-flex items-center rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50">View Tenant</Link>
                  <button type="button" onClick={() => handleImpersonate(tenant.id)} disabled={impersonatingId === tenant.id} className="inline-flex items-center rounded-xl bg-slate-950 px-3 py-2 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60">
                    {impersonatingId === tenant.id ? 'Opening...' : 'Impersonate'}
                  </button>
                  <Link href={`/platform/tenants/${tenant.id}?tab=billing`} className="inline-flex items-center rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50">Billing</Link>
                  <Link href={`/platform/tenants/${tenant.id}?tab=workflow`} className="inline-flex items-center rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50">Workflow</Link>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <EmptyState title="No tenants match this filter" description="Adjust the status filter or create a new consultancy from onboarding." />
        )}
      </DashboardPanel>

      <div className="grid gap-6 xl:grid-cols-[1.05fr_0.95fr]">
        <DashboardPanel eyebrow="Platform Health" title="Live service health" description="API, database, authentication, and automation status in one panel.">
          <DashboardBarList items={healthItems} emptyTitle="No health telemetry" emptyDescription="Health data will appear here when the platform health endpoint responds." maxValue={1} />
        </DashboardPanel>

        <DashboardPanel eyebrow="Growth & Business" title="Commercial mix and adoption" description="Revenue, plan distribution, and feature adoption across the platform.">
          <div className="space-y-6">
            <DashboardBarList items={growthMix.map((item) => ({ ...item, tone: 'indigo' }))} emptyTitle="No plan mix yet" emptyDescription="Subscription distribution appears once tenants are assigned billing plans." />
            <DashboardBarList items={moduleUsage.map((item) => ({ ...item, tone: 'teal' }))} emptyTitle="No module adoption yet" emptyDescription="Feature adoption becomes visible once enabled modules are used by tenants." />
          </div>
        </DashboardPanel>
      </div>

      <div className="grid gap-6 xl:grid-cols-[1fr_1fr_0.9fr]">
        <DashboardPanel eyebrow="Global Management" title="Recent tenant creations" description="New or recently surfaced tenant records.">
          {toArray(overview?.tenants).length ? (
            <div className="space-y-3">
              {toArray(overview?.tenants).slice(0, 6).map((tenant) => (
                <div key={tenant.id} className="rounded-[1.2rem] border border-slate-100 bg-white p-4">
                  <p className="text-sm font-semibold text-slate-950">{tenant.name}</p>
                  <p className="mt-1 text-sm text-slate-500">{new Date(tenant.createdAt).toLocaleDateString()} · {tenant.plan}</p>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState title="No recent tenants" description="Tenant creations will appear here as they come online." />
          )}
        </DashboardPanel>

        <DashboardPanel eyebrow="Global Management" title="Audit trail" description="Owner-visible audit events across the control plane.">
          <DashboardTimeline items={auditItems} emptyTitle="No audit events" emptyDescription="Audit events will appear here when owner actions and system activity are recorded." />
        </DashboardPanel>

        <DashboardPanel eyebrow="Global Management" title="Branding and support" description="White-label and support workflows that are not yet surfaced as first-class modules.">
          <EmptyState title="No branding request feed yet" description="Tenant branding requests and support tickets are not yet exposed as a dedicated dashboard feed, so this panel stays intentionally empty." icon={BadgeHelp} />
        </DashboardPanel>
      </div>
    </div>
  );
}
