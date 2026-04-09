'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Building2,
  CheckSquare,
  CreditCard,
  Grid3X3,
  LayoutList,
  PauseCircle,
  PlayCircle,
  ShieldCheck,
  Users,
} from 'lucide-react';
import DataTable from '@/components/DataTable';
import DashboardCards from '@/components/product/DashboardCards';
import TenantCard from '@/components/product/TenantCard';
import { ErrorState, LoadingState, StatusPill } from '@/components/app/shared';
import { useAuth } from '@/context/AuthContext';
import { superAdminAPI } from '@/services/api';
import { useTenantStore } from '@/context/AppDataStore';

const inputClassName =
  'w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-900 outline-none transition focus:border-teal-500 focus:bg-white';

export default function SuperAdminTenantsPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { login } = useAuth();
  const initialFilters = useMemo(
    () => ({
      search: searchParams.get('search') || '',
      status: 'all',
      plan: 'all',
      billing: 'all',
      country: '',
    }),
    [searchParams]
  );
  const [filters, setFilters] = useState(initialFilters);
  const [viewMode, setViewMode] = useState('grid');
  const [selectedIds, setSelectedIds] = useState([]);
  const [busyId, setBusyId] = useState('');
  const [bulkBusy, setBulkBusy] = useState(false);
  const [actionError, setActionError] = useState('');
  const {
    tenants,
    loadingTenants,
    error: storeError,
    loadTenants: loadTenantsStore,
  } = useTenantStore();

  const loadTenants = useCallback(async (nextFilters) => {
    setActionError('');
    await loadTenantsStore(nextFilters);
  }, [loadTenantsStore]);

  useEffect(() => {
    loadTenants(initialFilters).catch(() => {});
  }, [initialFilters, loadTenants]);

  const error = actionError || storeError;

  const countryOptions = useMemo(
    () =>
      Array.from(
        new Set(tenants.flatMap((tenant) => tenant.countries || []).filter(Boolean))
      ).sort(),
    [tenants]
  );

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);

  const stats = useMemo(
    () => ({
      total: tenants.length,
      active: tenants.filter((tenant) => tenant.status === 'active').length,
      trial: tenants.filter((tenant) => tenant.status === 'trial').length,
      atRisk: tenants.filter((tenant) =>
        ['past_due', 'suspended', 'cancelled'].includes(String(tenant.billingStatus || tenant.status || '').toLowerCase())
      ).length,
    }),
    [tenants]
  );

  const handleFilterChange = (field, value) => {
    setFilters((current) => ({
      ...current,
      [field]: value,
    }));
  };

  const applyFilters = async (event) => {
    event.preventDefault();
    setSelectedIds([]);
    router.replace(
      filters.search
        ? `/platform/tenants?search=${encodeURIComponent(filters.search)}`
        : '/platform/tenants'
    );
    await loadTenants(filters);
  };

  const handleImpersonate = async (tenantId) => {
    setBusyId(tenantId);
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
      setBusyId('');
    }
  };

  const updateStatus = async (tenantId, status) => {
    setBusyId(tenantId);
    setActionError('');
    try {
      await superAdminAPI.updateTenantStatus(tenantId, { status });
      await loadTenants(filters);
    } catch (requestError) {
      setActionError(
        requestError?.response?.data?.message ||
          requestError?.message ||
          'Failed to update tenant status.'
      );
    } finally {
      setBusyId('');
    }
  };

  const handleBulkStatus = async (status) => {
    if (!selectedIds.length) {
      return;
    }

    setBulkBusy(true);
    setActionError('');
    try {
      await Promise.all(
        selectedIds.map((tenantId) =>
          superAdminAPI.updateTenantStatus(tenantId, { status })
        )
      );
      setSelectedIds([]);
      await loadTenants(filters);
    } catch (requestError) {
      setActionError(
        requestError?.response?.data?.message ||
          requestError?.message ||
          'Failed to apply bulk tenant update.'
      );
    } finally {
      setBulkBusy(false);
    }
  };

  const toggleSelected = (tenantId) => {
    setSelectedIds((current) =>
      current.includes(tenantId)
        ? current.filter((value) => value !== tenantId)
        : [...current, tenantId]
    );
  };

  if (loadingTenants) {
    return <LoadingState label="Loading tenants..." />;
  }

  return (
    <div className="space-y-8">
      {error ? <ErrorState message={error} onRetry={() => loadTenants(filters)} /> : null}

      <DashboardCards
        items={[
          {
            label: 'Tenants',
            value: stats.total,
            helper: 'Visible under current platform filters',
            icon: Building2,
            tone: 'slate',
          },
          {
            label: 'Active',
            value: stats.active,
            helper: 'Healthy production workspaces',
            icon: ShieldCheck,
            tone: 'emerald',
          },
          {
            label: 'Trial',
            value: stats.trial,
            helper: 'Tenants in activation runway',
            icon: Users,
            tone: 'sky',
          },
          {
            label: 'At risk',
            value: stats.atRisk,
            helper: 'Billing or lifecycle attention required',
            icon: CreditCard,
            tone: 'amber',
          },
        ]}
      />

      <div className="flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.25em] text-teal-700">
            Tenant list
          </p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight text-slate-950">
            Commercial tenant management
          </h1>
          <p className="mt-2 max-w-4xl text-sm leading-6 text-slate-600">
            Filter by subscription, billing, geography, and operating health, then take owner
            actions like impersonation, suspension, and plan review.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setViewMode('grid')}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold transition ${
              viewMode === 'grid'
                ? 'bg-slate-900 text-white'
                : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
            }`}
          >
            <Grid3X3 className="h-4 w-4" />
            Grid
          </button>
          <button
            type="button"
            onClick={() => setViewMode('table')}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold transition ${
              viewMode === 'table'
                ? 'bg-slate-900 text-white'
                : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
            }`}
          >
            <LayoutList className="h-4 w-4" />
            Table
          </button>
        </div>
      </div>

      <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
        <form className="grid gap-4 xl:grid-cols-[2fr_1fr_1fr_1fr_1fr_auto]" onSubmit={applyFilters}>
          <input
            className={inputClassName}
            placeholder="Search by tenant name, email, or company ID"
            value={filters.search}
            onChange={(event) => handleFilterChange('search', event.target.value)}
          />
          <select
            className={inputClassName}
            value={filters.status}
            onChange={(event) => handleFilterChange('status', event.target.value)}
          >
            <option value="all">All statuses</option>
            <option value="active">Active</option>
            <option value="trial">Trial</option>
            <option value="suspended">Suspended</option>
            <option value="past_due">Past due</option>
          </select>
          <select
            className={inputClassName}
            value={filters.plan}
            onChange={(event) => handleFilterChange('plan', event.target.value)}
          >
            <option value="all">All plans</option>
            <option value="starter">Starter</option>
            <option value="growth">Growth</option>
            <option value="enterprise">Enterprise</option>
          </select>
          <select
            className={inputClassName}
            value={filters.billing}
            onChange={(event) => handleFilterChange('billing', event.target.value)}
          >
            <option value="all">All billing states</option>
            <option value="trial">Trial</option>
            <option value="active">Active</option>
            <option value="past_due">Past Due</option>
            <option value="inactive">Inactive</option>
            <option value="cancelled">Cancelled</option>
          </select>
          <select
            className={inputClassName}
            value={filters.country}
            onChange={(event) => handleFilterChange('country', event.target.value)}
          >
            <option value="">All countries</option>
            {countryOptions.map((country) => (
              <option key={country} value={country}>
                {country}
              </option>
            ))}
          </select>
          <button
            type="submit"
            className="rounded-2xl bg-slate-900 px-4 py-3 text-sm font-semibold text-white transition hover:bg-slate-800"
          >
            Apply
          </button>
        </form>

        <div className="mt-5 flex flex-wrap items-center gap-3 rounded-2xl bg-slate-50 px-4 py-3 text-sm text-slate-600">
          <div className="inline-flex items-center gap-2 font-semibold text-slate-900">
            <CheckSquare className="h-4 w-4" />
            {selectedIds.length} selected
          </div>
          <button
            type="button"
            onClick={() => handleBulkStatus('suspended')}
            disabled={!selectedIds.length || bulkBusy}
            className="inline-flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 font-semibold text-amber-700 transition hover:bg-amber-100 disabled:opacity-50"
          >
            <PauseCircle className="h-4 w-4" />
            Suspend selected
          </button>
          <button
            type="button"
            onClick={() => handleBulkStatus('active')}
            disabled={!selectedIds.length || bulkBusy}
            className="inline-flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 font-semibold text-emerald-700 transition hover:bg-emerald-100 disabled:opacity-50"
          >
            <PlayCircle className="h-4 w-4" />
            Activate selected
          </button>
        </div>
      </section>

      {viewMode === 'grid' ? (
        <section className="grid gap-4 xl:grid-cols-2 2xl:grid-cols-3">
          {tenants.map((tenant) => (
            <TenantCard
              key={tenant.id}
              tenant={tenant}
              selected={selectedSet.has(tenant.id)}
              onSelect={() => toggleSelected(tenant.id)}
              actions={
                <>
                  <button
                    type="button"
                    onClick={() => handleImpersonate(tenant.id)}
                    disabled={busyId === tenant.id}
                    className="rounded-2xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60"
                  >
                    {busyId === tenant.id ? 'Opening...' : 'Impersonate'}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      updateStatus(
                        tenant.id,
                        tenant.status === 'active' ? 'suspended' : 'active'
                      )
                    }
                    disabled={busyId === tenant.id}
                    className="rounded-2xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-60"
                  >
                    {tenant.status === 'active' ? 'Suspend' : 'Activate'}
                  </button>
                </>
              }
            />
          ))}
        </section>
      ) : (
        <DataTable
          title="Tenant registry"
          description="Sortable platform view of tenant status, billing state, footprint, and owner actions."
          data={tenants}
          rowKey={(row) => row.id}
          searchPlaceholder="Search tenants by name, plan, country, or billing state"
          searchKeys={[
            (row) => row.name,
            (row) => row.plan,
            (row) => row.billingStatus,
            (row) => row.status,
            (row) => (row.countries || []).join(' '),
          ]}
          exportFileName="platform-tenants"
          pageSize={10}
          columns={[
            {
              id: 'tenant',
              header: 'Tenant',
              sortValue: (row) => row.name,
              cell: (row) => (
                <div>
                  <p className="font-semibold text-slate-900">{row.name}</p>
                  <p className="mt-1 text-sm text-slate-500">
                    {row.plan} / {row.billingStatus}
                  </p>
                </div>
              ),
            },
            {
              id: 'status',
              header: 'Status',
              sortValue: (row) => row.status,
              cell: (row) => <StatusPill tone={row.status === 'active' ? 'completed' : row.status === 'trial' ? 'due_today' : 'overdue'}>{row.status}</StatusPill>,
            },
            {
              id: 'footprint',
              header: 'Footprint',
              sortValue: (row) => Number(row.usersCount || 0),
              cell: (row) => (
                <div className="space-y-1 text-sm text-slate-600">
                  <div>{row.usersCount || 0} users</div>
                  <div>{row.branchCount || 0} branches</div>
                </div>
              ),
            },
            {
              id: 'countries',
              header: 'Countries',
              sortValue: (row) => (row.countries || []).join(', '),
              cell: (row) => (
                <div className="flex flex-wrap gap-2">
                  {(row.countries || []).slice(0, 3).map((country) => (
                    <StatusPill key={`${row.id}-${country}`} tone="pending">
                      {country}
                    </StatusPill>
                  ))}
                </div>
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
                    onClick={() => handleImpersonate(row.id)}
                    disabled={busyId === row.id}
                    className="rounded-xl bg-slate-900 px-3 py-2 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60"
                  >
                    Impersonate
                  </button>
                </div>
              ),
            },
          ]}
          actions={
            <button
              type="button"
              onClick={() => loadTenants(filters)}
              className="rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
            >
              Refresh
            </button>
          }
        />
      )}
    </div>
  );
}
