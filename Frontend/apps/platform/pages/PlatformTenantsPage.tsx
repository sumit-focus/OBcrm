'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckSquare,
  Grid3X3,
  LayoutList,
  PauseCircle,
  PlayCircle,
  Sparkles,
} from 'lucide-react';
import DataTable from '@/components/DataTable';
import TenantCard from '@/components/product/TenantCard';
import {
  FilterToolbar,
  InlineStats,
  PageHero,
  SectionCard,
  SectionHeader,
} from '@/components/app/design-system';
import {
  EmptyState,
  ErrorState,
  LoadingState,
  StatusPill,
  formatDateTime,
} from '@/components/app/shared';
import { useAuth } from '@/context/AuthContext';
import { superAdminAPI } from '@/services/api';
import { useTenantStore } from '@/context/AppDataStore';

type TenantFilters = {
  search: string;
  status: string;
  plan: string;
  billing: string;
  country: string;
};

const defaultFilters = (): TenantFilters => ({
  search: '',
  status: 'all',
  plan: 'all',
  billing: 'all',
  country: '',
});

const toneFromStatus = (status: string) => {
  const normalized = String(status || '').toLowerCase();
  if (['active', 'paid', 'healthy'].includes(normalized)) return 'completed';
  if (['trial', 'pending', 'warning', 'degraded'].includes(normalized)) return 'due_today';
  return 'overdue';
};

const averageHealthScore = (tenants: any[]) => {
  if (!tenants.length) {
    return 0;
  }

  const total = tenants.reduce((sum, tenant) => sum + Number(tenant.healthScore || 0), 0);
  return Math.round(total / tenants.length);
};

export default function PlatformTenantsPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { login } = useAuth();
  const {
    overview,
    tenants,
    loadingOverview,
    loadingTenants,
    error: storeError,
    loadOverview,
    loadTenants,
  } = useTenantStore();

  const [filters, setFilters] = useState<TenantFilters>({
    ...defaultFilters(),
    search: searchParams.get('search') || '',
  });
  const [viewMode, setViewMode] = useState<'grid' | 'table'>('grid');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [actionError, setActionError] = useState('');
  const [busyId, setBusyId] = useState('');
  const [bulkBusy, setBulkBusy] = useState(false);

  const pageError = actionError || storeError || '';
  const isLoading = loadingOverview || loadingTenants;

  const loadPage = useCallback(
    async (nextFilters: TenantFilters) => {
      setActionError('');
      await Promise.all([loadOverview(), loadTenants(nextFilters)]);
    },
    [loadOverview, loadTenants]
  );

  useEffect(() => {
    void loadPage({
      ...defaultFilters(),
      search: searchParams.get('search') || '',
    });
  }, [loadPage, searchParams]);

  const countryOptions = useMemo(
    () =>
      Array.from(new Set(tenants.flatMap((tenant) => tenant.countries || []).filter(Boolean))).sort(),
    [tenants]
  );

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const watchlistTenants = useMemo(
    () =>
      tenants
        .filter(
          (tenant) =>
            Number(tenant.healthScore || 0) < 75 ||
            String(tenant.billingStatus || '').toLowerCase() === 'past_due' ||
            (tenant.warnings || []).length
        )
        .slice(0, 5),
    [tenants]
  );

  const platformStats = useMemo(
    () => [
      {
        label: 'Visible tenants',
        value: tenants.length,
        helper: 'Current registry under platform filters',
      },
      {
        label: 'Average health',
        value: `${averageHealthScore(tenants)} / 100`,
        helper: 'Health score across visible tenants',
      },
      {
        label: 'At-risk workspaces',
        value:
          tenants.filter(
            (tenant) =>
              String(tenant.billingStatus || '').toLowerCase() === 'past_due' ||
              Number(tenant.healthScore || 0) < 70
          ).length,
        helper: 'Billing or readiness needs intervention',
      },
      {
        label: 'Selection',
        value: selectedIds.length,
        helper: 'Bulk actions ready when selected',
      },
    ],
    [selectedIds.length, tenants]
  );

  const handleFilterChange = (field: keyof TenantFilters, value: string) => {
    setFilters((current) => ({
      ...current,
      [field]: value,
    }));
  };

  const applyFilters = async (event?: React.FormEvent<HTMLFormElement>) => {
    event?.preventDefault();
    setSelectedIds([]);
    const nextUrl = filters.search.trim()
      ? `/platform/tenants?search=${encodeURIComponent(filters.search.trim())}`
      : '/platform/tenants';
    router.replace(nextUrl);
    await loadPage(filters);
  };

  const resetFilters = async () => {
    const nextFilters = defaultFilters();
    setFilters(nextFilters);
    setSelectedIds([]);
    router.replace('/platform/tenants');
    await loadPage(nextFilters);
  };

  const handleImpersonate = async (tenantId: string) => {
    setBusyId(tenantId);
    setActionError('');

    try {
      const response = await superAdminAPI.impersonateTenant(tenantId);
      await login(response.data?.data);
      window.location.assign('/tenant/dashboard');
    } catch (requestError: any) {
      setActionError(
        requestError?.response?.data?.message ||
          requestError?.message ||
          'Failed to impersonate tenant.'
      );
    } finally {
      setBusyId('');
    }
  };

  const updateStatus = async (tenantId: string, status: 'active' | 'suspended') => {
    setBusyId(tenantId);
    setActionError('');

    try {
      await superAdminAPI.updateTenantStatus(tenantId, { status });
      await loadPage(filters);
    } catch (requestError: any) {
      setActionError(
        requestError?.response?.data?.message ||
          requestError?.message ||
          'Failed to update tenant status.'
      );
    } finally {
      setBusyId('');
    }
  };

  const resendInvite = async (tenantId: string) => {
    setBusyId(tenantId);
    setActionError('');

    try {
      await superAdminAPI.resendTenantInvite(tenantId);
      await loadPage(filters);
    } catch (requestError: any) {
      setActionError(
        requestError?.response?.data?.message ||
          requestError?.message ||
          'Failed to resend the tenant admin invite.'
      );
    } finally {
      setBusyId('');
    }
  };

  const handleBulkStatus = async (status: 'active' | 'suspended') => {
    if (!selectedIds.length) {
      return;
    }

    setBulkBusy(true);
    setActionError('');

    try {
      await Promise.all(
        selectedIds.map((tenantId) => superAdminAPI.updateTenantStatus(tenantId, { status }))
      );
      setSelectedIds([]);
      await loadPage(filters);
    } catch (requestError: any) {
      setActionError(
        requestError?.response?.data?.message ||
          requestError?.message ||
          'Failed to update the selected tenants.'
      );
    } finally {
      setBulkBusy(false);
    }
  };

  const toggleSelected = (tenantId: string) => {
    setSelectedIds((current) =>
      current.includes(tenantId)
        ? current.filter((value) => value !== tenantId)
        : [...current, tenantId]
    );
  };

  if (isLoading && !tenants.length && !overview) {
    return <LoadingState label="Loading tenant control registry..." />;
  }

  return (
    <div className="space-y-8">
      {pageError ? <ErrorState message={pageError} onRetry={() => void loadPage(filters)} /> : null}

      <PageHero
        eyebrow="Owner Tenant Registry"
        title="Manage tenant health, billing pressure, and launch readiness from one operating surface."
        description="This owner workspace keeps live tenant counts, health risk, billing pressure, and owner actions in one premium control view while preserving impersonation and tenant-safe routing."
        aside={
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-[1.45rem] border border-slate-200 bg-white/90 px-4 py-4 shadow-sm">
              <p className="text-[0.68rem] font-semibold uppercase tracking-[0.18em] text-slate-500">
                Active subscriptions
              </p>
              <p className="mt-2 text-3xl font-semibold text-slate-950">
                {overview?.billingOverview?.activeTenants || 0}
              </p>
            </div>
            <div className="rounded-[1.45rem] border border-slate-200 bg-white/90 px-4 py-4 shadow-sm">
              <p className="text-[0.68rem] font-semibold uppercase tracking-[0.18em] text-slate-500">
                Billing risk
              </p>
              <p className="mt-2 text-3xl font-semibold text-slate-950">
                {overview?.supportTools?.pastDueTenants || 0}
              </p>
            </div>
            <div className="rounded-[1.45rem] border border-slate-200 bg-white/90 px-4 py-4 shadow-sm">
              <p className="text-[0.68rem] font-semibold uppercase tracking-[0.18em] text-slate-500">
                Low health
              </p>
              <p className="mt-2 text-3xl font-semibold text-slate-950">
                {overview?.supportTools?.lowHealthTenants || 0}
              </p>
            </div>
            <div className="rounded-[1.45rem] border border-slate-200 bg-white/90 px-4 py-4 shadow-sm">
              <p className="text-[0.68rem] font-semibold uppercase tracking-[0.18em] text-slate-500">
                Onboarding alerts
              </p>
              <p className="mt-2 text-3xl font-semibold text-slate-950">
                {overview?.supportTools?.onboardingAlerts || 0}
              </p>
            </div>
          </div>
        }
      >
        <div className="flex flex-wrap gap-2">
          <Link href="/platform/onboarding" className="ds-button-primary">
            <Sparkles className="h-4 w-4" />
            Create tenant
          </Link>
          <button type="button" onClick={() => void loadPage(filters)} className="ds-button-secondary">
            Refresh registry
          </button>
        </div>
      </PageHero>

      <InlineStats items={platformStats} />

      <div className="grid gap-6 xl:grid-cols-[1.2fr_0.8fr]">
        <SectionCard>
          <SectionHeader
            eyebrow="Filters"
            title="Commercial and operational slicing"
            description="Search by tenant identity, then narrow the registry by status, plan, billing state, and geography."
          />
          <div className="mt-6">
            <FilterToolbar>
              <form className="grid gap-3 xl:grid-cols-[2fr_repeat(4,minmax(0,1fr))_auto_auto]" onSubmit={applyFilters}>
                <input
                  className="ds-field"
                  placeholder="Search tenant, admin email, or company ID"
                  value={filters.search}
                  onChange={(event) => handleFilterChange('search', event.target.value)}
                />
                <select className="ds-field" value={filters.status} onChange={(event) => handleFilterChange('status', event.target.value)}>
                  <option value="all">All statuses</option>
                  <option value="active">Active</option>
                  <option value="trial">Trial</option>
                  <option value="suspended">Suspended</option>
                </select>
                <select className="ds-field" value={filters.plan} onChange={(event) => handleFilterChange('plan', event.target.value)}>
                  <option value="all">All plans</option>
                  <option value="starter">Starter</option>
                  <option value="growth">Growth</option>
                  <option value="enterprise">Enterprise</option>
                </select>
                <select className="ds-field" value={filters.billing} onChange={(event) => handleFilterChange('billing', event.target.value)}>
                  <option value="all">All billing states</option>
                  <option value="active">Active</option>
                  <option value="trial">Trial</option>
                  <option value="past_due">Past due</option>
                  <option value="inactive">Inactive</option>
                  <option value="cancelled">Cancelled</option>
                </select>
                <select className="ds-field" value={filters.country} onChange={(event) => handleFilterChange('country', event.target.value)}>
                  <option value="">All countries</option>
                  {countryOptions.map((country) => (
                    <option key={country} value={country}>
                      {country}
                    </option>
                  ))}
                </select>
                <button type="submit" className="ds-button-primary">
                  Apply
                </button>
                <button type="button" className="ds-button-secondary" onClick={() => void resetFilters()}>
                  Reset
                </button>
              </form>
            </FilterToolbar>
          </div>

          <div className="mt-5 flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3">
            <div className="inline-flex items-center gap-2 text-sm font-semibold text-slate-900">
              <CheckSquare className="h-4 w-4" />
              {selectedIds.length} selected
            </div>
            <button
              type="button"
              onClick={() => void handleBulkStatus('suspended')}
              disabled={!selectedIds.length || bulkBusy}
              className="inline-flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-sm font-semibold text-amber-700 transition hover:bg-amber-100 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <PauseCircle className="h-4 w-4" />
              Suspend selected
            </button>
            <button
              type="button"
              onClick={() => void handleBulkStatus('active')}
              disabled={!selectedIds.length || bulkBusy}
              className="inline-flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-700 transition hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <PlayCircle className="h-4 w-4" />
              Activate selected
            </button>
          </div>
        </SectionCard>

        <SectionCard>
          <SectionHeader
            eyebrow="Watchlist"
            title="Tenants needing owner intervention"
            description="Billing pressure, poor readiness, or repeated warnings rise to the top here."
            actions={
              <div className="flex rounded-2xl border border-slate-200 bg-white p-1">
                <button
                  type="button"
                  onClick={() => setViewMode('grid')}
                  className={`inline-flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold transition ${viewMode === 'grid' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-50'}`}
                >
                  <Grid3X3 className="h-4 w-4" />
                  Grid
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('table')}
                  className={`inline-flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold transition ${viewMode === 'table' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-50'}`}
                >
                  <LayoutList className="h-4 w-4" />
                  Table
                </button>
              </div>
            }
          />

          <div className="mt-6 space-y-3">
            {watchlistTenants.length ? (
              watchlistTenants.map((tenant) => (
                <div key={tenant.id} className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold text-slate-950">{tenant.name}</p>
                      <p className="mt-1 text-sm text-slate-500">
                        {tenant.plan} / {tenant.billingStatus}
                      </p>
                    </div>
                    <StatusPill tone={toneFromStatus(tenant.billingStatus || tenant.status)}>
                      {tenant.healthScore || 0} health
                    </StatusPill>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {(tenant.warnings || []).slice(0, 2).map((warning: string) => (
                      <StatusPill key={`${tenant.id}-${warning}`} tone="overdue">
                        {warning}
                      </StatusPill>
                    ))}
                  </div>
                </div>
              ))
            ) : (
              <EmptyState
                title="No high-risk tenants"
                description="The current filtered registry does not show any critical warning tenants."
              />
            )}
          </div>
        </SectionCard>
      </div>

      {tenants.length ? (
        viewMode === 'grid' ? (
          <section className="grid gap-4 xl:grid-cols-2 2xl:grid-cols-3">
            {tenants.map((tenant) => (
              <div key={tenant.id} className="space-y-4">
                <TenantCard
                  tenant={tenant}
                  selected={selectedSet.has(tenant.id)}
                  onSelect={() => toggleSelected(tenant.id)}
                  actions={
                    <>
                      <button
                        type="button"
                        onClick={() => void handleImpersonate(tenant.id)}
                        disabled={busyId === tenant.id}
                        className="rounded-2xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        {busyId === tenant.id ? 'Opening...' : 'Impersonate'}
                      </button>
                      <button
                        type="button"
                        onClick={() => void resendInvite(tenant.id)}
                        disabled={busyId === tenant.id}
                        className="rounded-2xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        Resend invite
                      </button>
                    </>
                  }
                />

                <div className="rounded-[1.6rem] border border-slate-200 bg-white p-4 shadow-sm">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="rounded-2xl bg-slate-50 px-4 py-3">
                      <p className="text-[0.68rem] font-semibold uppercase tracking-[0.18em] text-slate-500">
                        Status
                      </p>
                      <div className="mt-2 flex flex-wrap gap-2">
                        <StatusPill tone={toneFromStatus(tenant.status)}>{tenant.status}</StatusPill>
                        <StatusPill tone={toneFromStatus(tenant.billingStatus)}>{tenant.billingStatus}</StatusPill>
                      </div>
                    </div>
                    <div className="rounded-2xl bg-slate-50 px-4 py-3">
                      <p className="text-[0.68rem] font-semibold uppercase tracking-[0.18em] text-slate-500">
                        Created
                      </p>
                      <p className="mt-2 text-sm font-semibold text-slate-900">
                        {formatDateTime(tenant.createdAt)}
                      </p>
                    </div>
                  </div>
                  <div className="mt-4 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        void updateStatus(tenant.id, tenant.status === 'active' ? 'suspended' : 'active')
                      }
                      disabled={busyId === tenant.id}
                      className="ds-button-secondary"
                    >
                      {tenant.status === 'active' ? 'Suspend' : 'Activate'}
                    </button>
                    <Link href={`/platform/tenants/${tenant.id}`} className="ds-button-secondary">
                      Open detail
                    </Link>
                  </div>
                </div>
              </div>
            ))}
          </section>
        ) : (
          <DataTable
            title="Tenant registry"
            description="Sortable owner registry with health, billing, footprint, and direct actions."
            data={tenants}
            rowKey={(row) => row.id}
            pageSize={10}
            exportFileName="platform-tenants"
            searchPlaceholder="Search tenant, plan, billing, or geography"
            searchKeys={[
              (row) => row.name,
              (row) => row.plan,
              (row) => row.status,
              (row) => row.billingStatus,
              (row) => (row.countries || []).join(' '),
            ]}
            columns={[
              {
                id: 'tenant',
                header: 'Tenant',
                sortValue: (row) => row.name,
                cell: (row) => (
                  <div>
                    <p className="font-semibold text-slate-900">{row.name}</p>
                    <p className="mt-1 text-sm text-slate-500">
                      {row.plan} plan / {row.usersCount || 0} users / {row.branchCount || 0} branches
                    </p>
                  </div>
                ),
              },
              {
                id: 'health',
                header: 'Health',
                sortValue: (row) => Number(row.healthScore || 0),
                cell: (row) => (
                  <StatusPill tone={Number(row.healthScore || 0) >= 85 ? 'completed' : Number(row.healthScore || 0) >= 70 ? 'due_today' : 'overdue'}>
                    {row.healthScore || 0}
                  </StatusPill>
                ),
              },
              {
                id: 'billing',
                header: 'Billing',
                sortValue: (row) => row.billingStatus,
                cell: (row) => (
                  <div className="space-y-2">
                    <StatusPill tone={toneFromStatus(row.billingStatus)}>{row.billingStatus}</StatusPill>
                    <StatusPill tone={toneFromStatus(row.status)}>{row.status}</StatusPill>
                  </div>
                ),
              },
              {
                id: 'warnings',
                header: 'Warnings',
                sortable: false,
                cell: (row) =>
                  row.warnings?.length ? (
                    <div className="flex max-w-sm flex-wrap gap-2">
                      {row.warnings.slice(0, 2).map((warning: string) => (
                        <StatusPill key={`${row.id}-${warning}`} tone="overdue">
                          {warning}
                        </StatusPill>
                      ))}
                    </div>
                  ) : (
                    <span className="text-sm text-slate-500">No active warnings</span>
                  ),
              },
              {
                id: 'actions',
                header: 'Actions',
                sortable: false,
                cell: (row) => (
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => toggleSelected(row.id)}
                      className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
                    >
                      {selectedSet.has(row.id) ? 'Unselect' : 'Select'}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleImpersonate(row.id)}
                      disabled={busyId === row.id}
                      className="rounded-xl bg-slate-900 px-3 py-2 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      Impersonate
                    </button>
                    <button
                      type="button"
                      onClick={() => void resendInvite(row.id)}
                      disabled={busyId === row.id}
                      className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      Resend invite
                    </button>
                  </div>
                ),
              },
            ]}
            actions={
              <button type="button" onClick={() => void loadPage(filters)} className="ds-button-secondary">
                Refresh
              </button>
            }
          />
        )
      ) : (
        <EmptyState
          title="No tenants matched the current filters"
          description="Clear the filters or create a new tenant to repopulate the owner registry."
        />
      )}
    </div>
  );
}
