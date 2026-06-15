'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import AppShell from '@/components/app/app-shell';
import {
  DataTableSurface,
  FilterToolbar,
  InlineStats,
  SectionCard,
  SectionHeader,
} from '@/components/app/design-system';
import {
  EmptyState,
  ErrorState,
  LoadingState,
  StatusPill,
  formatRoleLabel,
} from '@/components/app/shared';
import ActionDrawer from '@/components/workspace/ActionDrawer';
import OperationalWorkspaceHeader from '@/components/workspace/OperationalWorkspaceHeader';
import { useAuth } from '@/context/AuthContext';
import { authAPI, branchAPI, dashboardAPI } from '@/services/api';
import { getApiErrorMessage } from '@/services/apiUtils';
import { useConfirm } from '@/components/ConfirmProvider';

const LEADERSHIP_ROLE_KEYS = ['head_office_admin', 'branch_admin', 'branch_manager', 'manager'];

const createDefaultForm = () => ({
  name: '',
  code: '',
  city: '',
  country: '',
  contactNumber: '',
  email: '',
  visibility: 'branch',
  isHeadOffice: false,
  isActive: true,
});

const normalizeText = (value: unknown) => String(value || '').trim().toLowerCase();

export default function TenantBranchOperationsWorkspace() {
  const { user } = useAuth();
  const confirm = useConfirm();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [branches, setBranches] = useState<any[]>([]);
  const [users, setUsers] = useState<any[]>([]);
  const [branchPerformance, setBranchPerformance] = useState<any[]>([]);
  const [filters, setFilters] = useState({
    search: '',
    visibility: 'all',
    status: 'active',
  });
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingBranch, setEditingBranch] = useState<any>(null);
  const [form, setForm] = useState(createDefaultForm);

  const loadWorkspace = useCallback(async () => {
    setLoading(true);
    setError('');

    try {
      const [branchesResponse, usersResponse, dashboardResponse] = await Promise.allSettled([
        branchAPI.getBranches(),
        authAPI.getUsers({ compact: 'dashboard' }),
        dashboardAPI.getDashboardStats(),
      ]);

      setBranches(
        branchesResponse.status === 'fulfilled' ? branchesResponse.value.data?.data || [] : []
      );
      setUsers(
        usersResponse.status === 'fulfilled' ? usersResponse.value.data?.data?.users || [] : []
      );
      setBranchPerformance(
        dashboardResponse.status === 'fulfilled'
          ? dashboardResponse.value.data?.data?.branchPerformance || []
          : []
      );

      const failedLabels = [
        branchesResponse.status === 'rejected' ? 'branch registry' : '',
        usersResponse.status === 'rejected' ? 'staff roster' : '',
        dashboardResponse.status === 'rejected' ? 'branch performance' : '',
      ].filter(Boolean);

      if (failedLabels.length) {
        setError(`Some branch intelligence could not be loaded: ${failedLabels.join(', ')}.`);
      }
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, 'Failed to load branch operations.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadWorkspace();
  }, [loadWorkspace]);

  const branchRows = useMemo(() => {
    const performanceMap = new Map(
      branchPerformance.map((item) => [String(item.branchId || ''), item])
    );
    const staffMap = new Map<string, { total: number; leadership: number }>();

    users.forEach((staff) => {
      const branchId = String(staff.branch?._id || staff.branchId || '');
      if (!branchId) {
        return;
      }

      const current = staffMap.get(branchId) || { total: 0, leadership: 0 };
      current.total += 1;

      if (LEADERSHIP_ROLE_KEYS.includes(String(staff.primaryRoleKey || staff.role || ''))) {
        current.leadership += 1;
      }

      staffMap.set(branchId, current);
    });

    return branches.map((branch) => {
      const branchId = String(branch._id || '');
      const performance = performanceMap.get(branchId) || {};
      const staffCoverage = staffMap.get(branchId) || { total: 0, leadership: 0 };

      return {
        ...branch,
        staffCount: staffCoverage.total,
        leadershipCount: staffCoverage.leadership,
        leads: Number(performance.leads || 0),
        converted: Number(performance.converted || 0),
        overdueFollowUps: Number(performance.overdueFollowUps || 0),
      };
    });
  }, [branchPerformance, branches, users]);

  const filteredBranches = useMemo(() => {
    const search = normalizeText(filters.search);

    return branchRows.filter((branch) => {
      const matchesSearch =
        !search ||
        [
          branch.name,
          branch.code,
          branch.city,
          branch.country,
          branch.email,
          branch.visibility,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase()
          .includes(search);

      const matchesVisibility =
        filters.visibility === 'all' || String(branch.visibility || 'branch') === filters.visibility;
      const matchesStatus =
        filters.status === 'all' ||
        (filters.status === 'active' ? branch.isActive !== false : branch.isActive === false);

      return matchesSearch && matchesVisibility && matchesStatus;
    });
  }, [branchRows, filters]);

  const stats = useMemo(
    () => [
      {
        label: 'Active branches',
        value: branchRows.filter((branch) => branch.isActive !== false).length,
        helper: 'Operational locations available to the tenant',
      },
      {
        label: 'Head office / tenant-wide',
        value: branchRows.filter(
          (branch) => branch.isHeadOffice || String(branch.visibility) === 'tenant'
        ).length,
        helper: 'Locations with wider operating reach',
      },
      {
        label: 'Branches under pressure',
        value: branchRows.filter((branch) => branch.overdueFollowUps > 0).length,
        helper: 'Visible branches carrying overdue follow-up load',
      },
      {
        label: 'Coverage gaps',
        value: branchRows.filter((branch) => branch.leadershipCount === 0).length,
        helper: 'Branches without a visible leadership operator',
      },
    ],
    [branchRows]
  );

  const nextActionTitle = useMemo(() => {
    const uncoveredBranches = branchRows.filter((branch) => branch.leadershipCount === 0).length;
    if (uncoveredBranches > 0) {
      return `Assign leadership to ${uncoveredBranches} branch${uncoveredBranches > 1 ? 'es' : ''}`;
    }

    const pressuredBranches = branchRows.filter((branch) => branch.overdueFollowUps > 0).length;
    if (pressuredBranches > 0) {
      return `Stabilize ${pressuredBranches} branch${pressuredBranches > 1 ? 'es' : ''} with overdue follow-ups`;
    }

    return 'Review branch visibility and tenant-wide access';
  }, [branchRows]);

  const nextActionDescription = useMemo(() => {
    const uncoveredBranches = branchRows.filter((branch) => branch.leadershipCount === 0).length;
    if (uncoveredBranches > 0) {
      return 'A branch without visible leadership becomes a routing and escalation blind spot. Anchor those branches before the workload grows.';
    }

    return 'Keep branch scope, staffing, and visibility settings aligned so operational ownership stays clear as the tenant scales.';
  }, [branchRows]);

  const openCreateDrawer = () => {
    setEditingBranch(null);
    setForm(createDefaultForm());
    setDrawerOpen(true);
  };

  const openEditDrawer = (branch: any) => {
    setEditingBranch(branch);
    setForm({
      name: branch.name || '',
      code: branch.code || '',
      city: branch.city || '',
      country: branch.country || '',
      contactNumber: branch.contactNumber || '',
      email: branch.email || '',
      visibility: branch.visibility || 'branch',
      isHeadOffice: Boolean(branch.isHeadOffice),
      isActive: branch.isActive !== false,
    });
    setDrawerOpen(true);
  };

  const closeDrawer = () => {
    setDrawerOpen(false);
    setEditingBranch(null);
    setForm(createDefaultForm());
  };

  const handleDeleteBranch = async (branch: any) => {
    const ok = await confirm({
      title: `Delete branch ${branch?.name || 'this branch'}?`,
      message:
        'Deleting permanently removes the branch from your tenant. Any leads, applications, or users still scoped to this branch will need to be reassigned. This cannot be undone.',
      confirmText: 'Delete branch',
      cancelText: 'Keep',
      variant: 'danger',
    });
    if (!ok) return;
    setError('');
    try {
      await branchAPI.deleteBranch(String(branch._id));
      await loadWorkspace();
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, 'Failed to delete the branch.'));
    }
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSaving(true);
    setError('');

    const payload = {
      ...form,
      name: form.name.trim(),
      code: form.code.trim(),
      city: form.city.trim(),
      country: form.country.trim(),
      contactNumber: form.contactNumber.trim(),
      email: form.email.trim(),
    };

    try {
      if (editingBranch?._id) {
        await branchAPI.updateBranch(String(editingBranch._id), payload);
      } else {
        await branchAPI.createBranch(payload);
      }

      closeDrawer();
      await loadWorkspace();
    } catch (requestError) {
      setError(
        getApiErrorMessage(
          requestError,
          editingBranch ? 'Failed to update the branch.' : 'Failed to create the branch.'
        )
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppShell
      title="Branch Operations"
      description="Multi-branch control for coverage, scope, staffing, and pipeline pressure."
    >
      {loading ? <LoadingState label="Loading branch operations..." /> : null}

      {!loading ? (
        <div className="space-y-6">
          {error ? <ErrorState message={error} onRetry={loadWorkspace} /> : null}

          <OperationalWorkspaceHeader
            branch={
              filters.visibility === 'all'
                ? 'All visible branches'
                : filters.visibility === 'tenant'
                  ? 'Tenant-wide branch scope'
                  : 'Branch-only visibility'
            }
            description="Treat branches as operational units, not just records. Watch staffing, workload, visibility scope, and branch health from one control surface."
            filters={[
              { label: 'Search', value: filters.search || 'All branches' },
              {
                label: 'Visibility',
                value:
                  filters.visibility === 'all'
                    ? 'All visibility modes'
                    : formatRoleLabel(filters.visibility),
              },
              {
                label: 'Status',
                value: filters.status === 'all' ? 'All branches' : formatRoleLabel(filters.status),
              },
            ]}
            nextActionDescription={nextActionDescription}
            nextActionTitle={nextActionTitle}
            primaryAction={{ label: 'Create branch', onClick: openCreateDrawer }}
            role={formatRoleLabel(user?.primaryRoleKey || user?.role)}
            tenant={user?.company?.name || 'Tenant workspace'}
            title="Branch Operations Panel"
          />

          <InlineStats items={stats} />

          <FilterToolbar>
            <input
              className="ds-field"
              onChange={(event) =>
                setFilters((current) => ({ ...current, search: event.target.value }))
              }
              placeholder="Search branch, code, city, country, or email"
              value={filters.search}
            />
            <select
              className="ds-field"
              onChange={(event) =>
                setFilters((current) => ({ ...current, visibility: event.target.value }))
              }
              value={filters.visibility}
            >
              <option value="all">All visibility</option>
              <option value="branch">Branch only</option>
              <option value="tenant">Tenant wide</option>
            </select>
            <select
              className="ds-field"
              onChange={(event) =>
                setFilters((current) => ({ ...current, status: event.target.value }))
              }
              value={filters.status}
            >
              <option value="all">All branches</option>
              <option value="active">Active only</option>
              <option value="inactive">Inactive only</option>
            </select>
          </FilterToolbar>

          <DataTableSurface>
            <SectionHeader
              eyebrow="Actionable Branch Grid"
              title={`${filteredBranches.length} branch${filteredBranches.length === 1 ? '' : 'es'} in view`}
              description="Compare staffing coverage, scope, and delivery pressure before operational drift becomes a tenant-wide issue."
            />

            {filteredBranches.length ? (
              <div className="mt-6 overflow-x-auto">
                <table className="w-full min-w-[1080px] text-left">
                  <thead className="border-b border-slate-200 text-xs uppercase tracking-[0.18em] text-slate-500">
                    <tr>
                      <th className="pb-3">Branch</th>
                      <th className="pb-3">Visibility</th>
                      <th className="pb-3">Location</th>
                      <th className="pb-3">Staff coverage</th>
                      <th className="pb-3">Pipeline pressure</th>
                      <th className="pb-3">Status</th>
                      <th className="pb-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredBranches.map((branch) => (
                      <tr key={branch._id}>
                        <td className="py-4">
                          <p className="font-semibold text-slate-900">{branch.name}</p>
                          <p className="mt-1 text-sm text-slate-500">
                            {branch.code || 'No code'} {branch.isHeadOffice ? '· Head office' : ''}
                          </p>
                        </td>
                        <td className="py-4">
                          <StatusPill tone={branch.visibility === 'tenant' ? 'due_today' : 'draft'}>
                            {branch.visibility || 'branch'}
                          </StatusPill>
                        </td>
                        <td className="py-4 text-sm text-slate-600">
                          {[branch.city, branch.country].filter(Boolean).join(', ') || 'Not set'}
                        </td>
                        <td className="py-4 text-sm text-slate-600">
                          <div>{branch.staffCount} visible staff</div>
                          <div className="mt-1 text-xs text-slate-500">
                            {branch.leadershipCount} leadership role
                            {branch.leadershipCount === 1 ? '' : 's'}
                          </div>
                        </td>
                        <td className="py-4">
                          <div className="flex flex-wrap gap-2">
                            <StatusPill tone="pending">{branch.leads} leads</StatusPill>
                            <StatusPill tone="completed">{branch.converted} converted</StatusPill>
                            <StatusPill
                              tone={branch.overdueFollowUps > 0 ? 'overdue' : 'completed'}
                            >
                              {branch.overdueFollowUps} overdue
                            </StatusPill>
                          </div>
                        </td>
                        <td className="py-4">
                          <StatusPill tone={branch.isActive === false ? 'overdue' : 'completed'}>
                            {branch.isActive === false ? 'Inactive' : 'Active'}
                          </StatusPill>
                        </td>
                        <td className="py-4 text-right">
                          <div className="flex justify-end gap-2">
                            <button
                              className="rounded-2xl border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
                              onClick={() => openEditDrawer(branch)}
                              type="button"
                            >
                              Edit
                            </button>
                            <button
                              className="rounded-2xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm font-semibold text-rose-700 transition hover:bg-rose-100"
                              onClick={() => handleDeleteBranch(branch)}
                              type="button"
                            >
                              Delete
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="mt-6">
                <EmptyState
                  title="No branches matched the current filters"
                  description="Clear the search or visibility filters to bring the branch panel back into scope."
                />
              </div>
            )}
          </DataTableSurface>

          <SectionCard>
            <SectionHeader
              eyebrow="Operating Notes"
              title="Why this panel matters"
              description="Branch setup is a routing decision. It affects staff access, tenant isolation, workload distribution, and how fast issues escalate."
            />
            <div className="mt-6 grid gap-4 xl:grid-cols-3">
              {[
                {
                  title: 'Visibility discipline',
                  detail:
                    'Use tenant-wide visibility sparingly. Most branches should stay locally scoped unless shared execution is truly needed.',
                },
                {
                  title: 'Leadership anchoring',
                  detail:
                    'Every active branch should have at least one leadership-capable operator visible in the workspace.',
                },
                {
                  title: 'Pipeline watch',
                  detail:
                    'Overdue follow-up load is an early warning that a branch is slipping before conversions or revenue show the damage.',
                },
              ].map((item) => (
                <div
                  className="rounded-2xl border border-slate-200 bg-slate-50 p-4"
                  key={item.title}
                >
                  <p className="text-sm font-semibold text-slate-900">{item.title}</p>
                  <p className="mt-2 text-sm leading-6 text-slate-500">{item.detail}</p>
                </div>
              ))}
            </div>
          </SectionCard>
        </div>
      ) : null}

      <ActionDrawer
        description="Define the branch identity, scope, and operating status without leaving the branch operations panel."
        onClose={closeDrawer}
        open={drawerOpen}
        title={editingBranch ? `Edit ${editingBranch.name}` : 'Create Branch'}
      >
        <form className="space-y-4" onSubmit={handleSubmit}>
          {([
            ['name', 'Branch name'],
            ['code', 'Branch code'],
            ['city', 'City'],
            ['country', 'Country'],
            ['contactNumber', 'Contact number'],
            ['email', 'Branch email'],
          ] as Array<[keyof Pick<typeof form, 'name' | 'code' | 'city' | 'country' | 'contactNumber' | 'email'>, string]>).map(([field, label]) => (
            <label className="block space-y-2" key={field}>
              <span className="text-sm font-semibold text-slate-700">{label}</span>
              <input
                className="ds-field"
                onChange={(event) =>
                  setForm((current) => ({ ...current, [field]: event.target.value }))
                }
                value={form[field] || ''}
              />
            </label>
          ))}

          <label className="block space-y-2">
            <span className="text-sm font-semibold text-slate-700">Visibility</span>
            <select
              className="ds-field"
              onChange={(event) =>
                setForm((current) => ({ ...current, visibility: event.target.value }))
              }
              value={form.visibility}
            >
              <option value="branch">Branch only</option>
              <option value="tenant">Tenant wide</option>
            </select>
          </label>

          {([
            ['isHeadOffice', 'Head office branch'],
            ['isActive', 'Branch active'],
          ] as Array<[keyof Pick<typeof form, 'isHeadOffice' | 'isActive'>, string]>).map(([field, label]) => (
            <label
              className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-700"
              key={field}
            >
              <input
                checked={Boolean(form[field])}
                onChange={(event) =>
                  setForm((current) => ({ ...current, [field]: event.target.checked }))
                }
                type="checkbox"
              />
              <span>{label}</span>
            </label>
          ))}

          <button className="ds-button-primary w-full" disabled={saving} type="submit">
            {saving
              ? editingBranch
                ? 'Saving branch...'
                : 'Creating branch...'
              : editingBranch
                ? 'Save branch changes'
                : 'Create branch'}
          </button>
        </form>
      </ActionDrawer>
    </AppShell>
  );
}
