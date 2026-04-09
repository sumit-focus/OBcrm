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
  formatDateTime,
  formatRoleLabel,
} from '@/components/app/shared';
import ActionDrawer from '@/components/workspace/ActionDrawer';
import OperationalWorkspaceHeader from '@/components/workspace/OperationalWorkspaceHeader';
import { useAuth } from '@/context/AuthContext';
import { authAPI, branchAPI, organizationAPI } from '@/services/api';
import { getApiErrorMessage } from '@/services/apiUtils';

const CREATE_FORM = {
  name: '',
  email: '',
  password: '',
  role: 'frontdesk',
  branchId: '',
};

const EDIT_FORM = {
  branchId: '',
  role: '',
  primaryRoleKey: '',
  permissionBundleIds: [] as string[],
  managerEnabled: false,
  isHeadOffice: false,
  isActive: true,
};

export default function TenantUserAccessWorkspace() {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [users, setUsers] = useState<any[]>([]);
  const [branches, setBranches] = useState<any[]>([]);
  const [roles, setRoles] = useState<any[]>([]);
  const [bundles, setBundles] = useState<any[]>([]);
  const [filters, setFilters] = useState({
    search: '',
    role: 'all',
    branchId: 'all',
    status: 'active',
  });
  const [createOpen, setCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState(CREATE_FORM);
  const [selectedUser, setSelectedUser] = useState<any>(null);
  const [editForm, setEditForm] = useState(EDIT_FORM);

  const loadWorkspace = useCallback(async () => {
    setLoading(true);
    setError('');

    try {
      const [usersResponse, branchesResponse, rolesResponse, bundlesResponse] =
        await Promise.allSettled([
          authAPI.getUsers(),
          branchAPI.getBranches(),
          organizationAPI.getRoles(),
          organizationAPI.getPermissionBundles(),
        ]);

      setUsers(
        usersResponse.status === 'fulfilled' ? usersResponse.value.data?.data?.users || [] : []
      );
      setBranches(
        branchesResponse.status === 'fulfilled' ? branchesResponse.value.data?.data || [] : []
      );
      setRoles(
        rolesResponse.status === 'fulfilled' ? rolesResponse.value.data?.data?.roles || [] : []
      );
      setBundles(
        bundlesResponse.status === 'fulfilled'
          ? bundlesResponse.value.data?.data?.bundles || []
          : []
      );

      const failedLabels = [
        usersResponse.status === 'rejected' ? 'user roster' : '',
        branchesResponse.status === 'rejected' ? 'branch registry' : '',
        rolesResponse.status === 'rejected' ? 'role catalog' : '',
        bundlesResponse.status === 'rejected' ? 'permission bundles' : '',
      ].filter(Boolean);

      if (failedLabels.length) {
        setError(`Some access data could not be loaded: ${failedLabels.join(', ')}.`);
      }
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, 'Failed to load user access workspace.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadWorkspace();
  }, [loadWorkspace]);

  const roleOptions = useMemo(() => {
    if (roles.length) {
      return roles.map((role) => ({
        value: role.key || role.roleKey || role.name,
        label: role.name || formatRoleLabel(role.key || role.roleKey || ''),
      }));
    }

    return Array.from(
      new Set(
        users
          .map((item) => item.primaryRoleKey || item.role)
          .filter(Boolean)
          .map((value) => String(value))
      )
    ).map((value) => ({
      value,
      label: formatRoleLabel(value),
    }));
  }, [roles, users]);

  const filteredUsers = useMemo(() => {
    const search = filters.search.trim().toLowerCase();

    return users.filter((item) => {
      const matchesSearch =
        !search ||
        [item.name, item.email, item.branch?.name, item.primaryRoleKey, item.role]
          .filter(Boolean)
          .join(' ')
          .toLowerCase()
          .includes(search);

      const matchesRole =
        filters.role === 'all' ||
        [item.primaryRoleKey, item.role].filter(Boolean).includes(filters.role);
      const matchesBranch =
        filters.branchId === 'all' ||
        String(item.branch?._id || item.branchId || '') === filters.branchId;
      const matchesStatus =
        filters.status === 'all' ||
        (filters.status === 'active' ? item.isActive !== false : item.isActive === false);

      return matchesSearch && matchesRole && matchesBranch && matchesStatus;
    });
  }, [filters, users]);

  const stats = useMemo(
    () => [
      {
        label: 'Active staff',
        value: users.filter((item) => item.isActive !== false).length,
        helper: 'Accounts currently allowed into the tenant workspace',
      },
      {
        label: 'Leadership seats',
        value: users.filter((item) =>
          ['head_office_admin', 'branch_manager', 'branch_admin'].includes(
            String(item.primaryRoleKey || item.role || '')
          )
        ).length,
        helper: 'Admin and branch control roles',
      },
      {
        label: 'Unassigned branch',
        value: users.filter((item) => !item.branch?._id && !item.branchId).length,
        helper: 'Users missing an explicit branch anchor',
      },
      {
        label: 'Permission bundles',
        value: bundles.length,
        helper: 'Reusable access overlays available',
      },
    ],
    [bundles.length, users]
  );

  const nextActionTitle = useMemo(() => {
    const branchlessCount = users.filter((item) => !item.branch?._id && !item.branchId).length;
    if (branchlessCount > 0) {
      return `Assign ${branchlessCount} branchless user${branchlessCount > 1 ? 's' : ''}`;
    }

    const inactiveCount = users.filter((item) => item.isActive === false).length;
    if (inactiveCount > 0) {
      return `Review ${inactiveCount} inactive account${inactiveCount > 1 ? 's' : ''}`;
    }

    return 'Review access coverage by role';
  }, [users]);

  const nextActionDescription = useMemo(() => {
    const branchlessCount = users.filter((item) => !item.branch?._id && !item.branchId).length;
    if (branchlessCount > 0) {
      return 'Operators without a branch scope create ownership ambiguity. Use the access drawer to anchor them before they start handling records.';
    }

    return 'Keep branch, role, and bundle coverage aligned so tenant isolation and operational ownership stay clean.';
  }, [users]);

  const resetCreateForm = () => {
    setCreateForm(CREATE_FORM);
    setCreateOpen(false);
  };

  const handleCreateUser = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSaving(true);
    setError('');

    try {
      await authAPI.register({
        ...createForm,
        primaryRoleKey: createForm.role,
      });
      resetCreateForm();
      await loadWorkspace();
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, 'Failed to create the user.'));
    } finally {
      setSaving(false);
    }
  };

  const openEditDrawer = (item: any) => {
    setSelectedUser(item);
    setEditForm({
      branchId: String(item.branch?._id || item.branchId || ''),
      role: String(item.role || item.primaryRoleKey || ''),
      primaryRoleKey: String(item.primaryRoleKey || item.role || ''),
      permissionBundleIds: Array.isArray(item.permissionBundleIds)
        ? item.permissionBundleIds.map((bundleId: any) => String(bundleId))
        : [],
      managerEnabled: Boolean(item.managerEnabled),
      isHeadOffice: Boolean(item.isHeadOffice),
      isActive: item.isActive !== false,
    });
  };

  const handleUpdateAccess = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedUser) {
      return;
    }

    setSaving(true);
    setError('');

    try {
      await organizationAPI.updateUserAccess(String(selectedUser._id || selectedUser.id), {
        ...editForm,
        branchId: editForm.branchId || null,
        supervisor: null,
      });
      setSelectedUser(null);
      await loadWorkspace();
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, 'Failed to update user access.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppShell
      title="User & Access"
      description="Tenant-scoped staff operations, branch assignment, role governance, and access correction."
    >
      {loading ? <LoadingState label="Loading user access workspace..." /> : null}

      {!loading ? (
        <div className="space-y-6">
          {error ? <ErrorState message={error} onRetry={loadWorkspace} /> : null}

          <OperationalWorkspaceHeader
            branch={
              filters.branchId === 'all'
                ? user?.branch?.name || 'All visible branches'
                : branches.find((item) => String(item._id) === filters.branchId)?.name ||
                  'Selected branch'
            }
            description="Operate the tenant access layer like a control surface: roster visibility, branch anchoring, permission overlays, and quick remediation from one workspace."
            filters={[
              { label: 'Search', value: filters.search || 'All staff' },
              {
                label: 'Role',
                value: filters.role === 'all' ? 'All roles' : formatRoleLabel(filters.role),
              },
              {
                label: 'Status',
                value: filters.status === 'all' ? 'All accounts' : formatRoleLabel(filters.status),
              },
            ]}
            nextActionDescription={nextActionDescription}
            nextActionTitle={nextActionTitle}
            primaryAction={{ label: 'Invite user', onClick: () => setCreateOpen(true) }}
            role={formatRoleLabel(user?.primaryRoleKey || user?.role)}
            tenant={user?.company?.name || 'Tenant workspace'}
            title="User & Access Management"
          />

          <InlineStats items={stats} />

          <FilterToolbar>
            <input
              className="ds-field"
              onChange={(event) =>
                setFilters((current) => ({ ...current, search: event.target.value }))
              }
              placeholder="Search name, email, role, or branch"
              value={filters.search}
            />
            <select
              className="ds-field"
              onChange={(event) =>
                setFilters((current) => ({ ...current, role: event.target.value }))
              }
              value={filters.role}
            >
              <option value="all">All roles</option>
              {roleOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
            <select
              className="ds-field"
              onChange={(event) =>
                setFilters((current) => ({ ...current, branchId: event.target.value }))
              }
              value={filters.branchId}
            >
              <option value="all">All branches</option>
              {branches.map((branch) => (
                <option key={branch._id} value={branch._id}>
                  {branch.name}
                </option>
              ))}
            </select>
            <select
              className="ds-field"
              onChange={(event) =>
                setFilters((current) => ({ ...current, status: event.target.value }))
              }
              value={filters.status}
            >
              <option value="all">All accounts</option>
              <option value="active">Active only</option>
              <option value="inactive">Inactive only</option>
            </select>
          </FilterToolbar>

          <DataTableSurface>
            <SectionHeader
              eyebrow="Actionable Roster"
              title={`${filteredUsers.length} user${filteredUsers.length === 1 ? '' : 's'} in view`}
              description="Review branch coverage, operational role, and account health without leaving the control page."
            />

            {filteredUsers.length ? (
              <div className="mt-6 overflow-x-auto">
                <table className="w-full min-w-[980px] text-left">
                  <thead className="border-b border-slate-200 text-xs uppercase tracking-[0.18em] text-slate-500">
                    <tr>
                      <th className="pb-3">Team Member</th>
                      <th className="pb-3">Role</th>
                      <th className="pb-3">Branch</th>
                      <th className="pb-3">Status</th>
                      <th className="pb-3">Access Bundles</th>
                      <th className="pb-3">Last Seen</th>
                      <th className="pb-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredUsers.map((item) => (
                      <tr key={item._id || item.id}>
                        <td className="py-4">
                          <p className="font-semibold text-slate-900">{item.name}</p>
                          <p className="mt-1 text-sm text-slate-500">{item.email}</p>
                        </td>
                        <td className="py-4">
                          <StatusPill tone="pending">
                            {formatRoleLabel(item.primaryRoleKey || item.role)}
                          </StatusPill>
                        </td>
                        <td className="py-4 text-sm text-slate-600">
                          {item.branch?.name || 'Unassigned'}
                        </td>
                        <td className="py-4">
                          <StatusPill tone={item.isActive === false ? 'overdue' : 'completed'}>
                            {item.isActive === false ? 'Inactive' : 'Active'}
                          </StatusPill>
                        </td>
                        <td className="py-4 text-sm text-slate-600">
                          {(item.permissionBundleIds || []).length || 0}
                        </td>
                        <td className="py-4 text-sm text-slate-600">
                          {item.lastSeen ? formatDateTime(item.lastSeen) : 'Not recorded'}
                        </td>
                        <td className="py-4 text-right">
                          <button
                            className="rounded-2xl border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
                            onClick={() => openEditDrawer(item)}
                            type="button"
                          >
                            Edit access
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="mt-6">
                <EmptyState
                  title="No users matched the current filters"
                  description="Adjust the branch, role, or status filters to bring the right staff back into scope."
                />
              </div>
            )}
          </DataTableSurface>

          <SectionCard>
            <SectionHeader
              eyebrow="RBAC Readiness"
              title="Role and bundle coverage"
              description="These definitions are the building blocks behind the user access drawer."
            />
            <div className="mt-6 grid gap-4 xl:grid-cols-2">
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                <p className="text-sm font-semibold text-slate-900">Roles</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {roleOptions.length ? (
                    roleOptions.map((option) => (
                      <StatusPill key={option.value} tone="draft">
                        {option.label}
                      </StatusPill>
                    ))
                  ) : (
                    <p className="text-sm text-slate-500">No custom role catalog loaded.</p>
                  )}
                </div>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                <p className="text-sm font-semibold text-slate-900">Permission bundles</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {bundles.length ? (
                    bundles.map((bundle) => (
                      <StatusPill key={bundle._id} tone="due_today">
                        {bundle.name}
                      </StatusPill>
                    ))
                  ) : (
                    <p className="text-sm text-slate-500">No reusable bundles configured yet.</p>
                  )}
                </div>
              </div>
            </div>
          </SectionCard>
        </div>
      ) : null}

      <ActionDrawer
        description="Create a tenant-scoped user and anchor them to the right operational role from day one."
        onClose={resetCreateForm}
        open={createOpen}
        title="Invite User"
      >
        <form className="space-y-4" onSubmit={handleCreateUser}>
          {[
            ['name', 'Full name'],
            ['email', 'Work email'],
            ['password', 'Temporary password'],
          ].map(([field, label]) => (
            <label className="block space-y-2" key={field}>
              <span className="text-sm font-semibold text-slate-700">{label}</span>
              <input
                className="ds-field"
                onChange={(event) =>
                  setCreateForm((current) => ({ ...current, [field]: event.target.value }))
                }
                type={field === 'password' ? 'password' : 'text'}
                value={(createForm as any)[field]}
              />
            </label>
          ))}

          <label className="block space-y-2">
            <span className="text-sm font-semibold text-slate-700">Role</span>
            <select
              className="ds-field"
              onChange={(event) =>
                setCreateForm((current) => ({ ...current, role: event.target.value }))
              }
              value={createForm.role}
            >
              {roleOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>

          <label className="block space-y-2">
            <span className="text-sm font-semibold text-slate-700">Branch</span>
            <select
              className="ds-field"
              onChange={(event) =>
                setCreateForm((current) => ({ ...current, branchId: event.target.value }))
              }
              value={createForm.branchId}
            >
              <option value="">Assign later</option>
              {branches.map((branch) => (
                <option key={branch._id} value={branch._id}>
                  {branch.name}
                </option>
              ))}
            </select>
          </label>

          <button className="ds-button-primary w-full" disabled={saving} type="submit">
            {saving ? 'Creating user...' : 'Create user'}
          </button>
        </form>
      </ActionDrawer>

      <ActionDrawer
        description="Update branch scope, active state, leadership flags, and reusable bundles without leaving the roster."
        onClose={() => setSelectedUser(null)}
        open={Boolean(selectedUser)}
        title={selectedUser ? `Edit ${selectedUser.name}` : 'Edit access'}
      >
        <form className="space-y-4" onSubmit={handleUpdateAccess}>
          <label className="block space-y-2">
            <span className="text-sm font-semibold text-slate-700">Role</span>
            <select
              className="ds-field"
              onChange={(event) =>
                setEditForm((current) => ({
                  ...current,
                  role: event.target.value,
                  primaryRoleKey: event.target.value,
                }))
              }
              value={editForm.role}
            >
              {roleOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>

          <label className="block space-y-2">
            <span className="text-sm font-semibold text-slate-700">Branch</span>
            <select
              className="ds-field"
              onChange={(event) =>
                setEditForm((current) => ({ ...current, branchId: event.target.value }))
              }
              value={editForm.branchId}
            >
              <option value="">Unassigned</option>
              {branches.map((branch) => (
                <option key={branch._id} value={branch._id}>
                  {branch.name}
                </option>
              ))}
            </select>
          </label>

          <div className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50 p-4">
            <p className="text-sm font-semibold text-slate-900">Permission bundles</p>
            {bundles.length ? (
              bundles.map((bundle) => {
                const selected = editForm.permissionBundleIds.includes(String(bundle._id));
                return (
                  <label className="flex items-center gap-3 text-sm text-slate-700" key={bundle._id}>
                    <input
                      checked={selected}
                      onChange={(event) =>
                        setEditForm((current) => ({
                          ...current,
                          permissionBundleIds: event.target.checked
                            ? [...current.permissionBundleIds, String(bundle._id)]
                            : current.permissionBundleIds.filter((value) => value !== String(bundle._id)),
                        }))
                      }
                      type="checkbox"
                    />
                    <span>{bundle.name}</span>
                  </label>
                );
              })
            ) : (
              <p className="text-sm text-slate-500">No permission bundles available.</p>
            )}
          </div>

          {[
            ['managerEnabled', 'Manager privileges enabled'],
            ['isHeadOffice', 'Head office visibility'],
            ['isActive', 'Account active'],
          ].map(([field, label]) => (
            <label
              className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-700"
              key={field}
            >
              <input
                checked={(editForm as any)[field]}
                onChange={(event) =>
                  setEditForm((current) => ({ ...current, [field]: event.target.checked }))
                }
                type="checkbox"
              />
              <span>{label}</span>
            </label>
          ))}

          <button className="ds-button-primary w-full" disabled={saving} type="submit">
            {saving ? 'Saving access...' : 'Save access changes'}
          </button>
        </form>
      </ActionDrawer>
    </AppShell>
  );
}
