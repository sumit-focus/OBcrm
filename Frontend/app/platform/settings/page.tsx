'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import SuperAdminTemplatesPage from '@/app/admin/templates/page';
import {
  EmptyState,
  ErrorState,
  LoadingState,
  StatusPill,
} from '@/components/app/shared';
import { superAdminAPI } from '@/services/api';

const inputClassName =
  'w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-900 outline-none transition focus:border-teal-500 focus:bg-white';

const emptyPlatformUserForm = {
  name: '',
  email: '',
  password: '',
  role: 'super_admin_manager',
};

const PLATFORM_ROLE_DEFINITIONS = [
  {
    key: 'super_admin',
    name: 'Platform Owner',
    description:
      'Full commercial and platform control, including billing, onboarding, impersonation, and platform team administration.',
  },
  {
    key: 'super_admin_manager',
    name: 'Platform Manager',
    description:
      'Permission-driven owner support role for daily platform operations without unrestricted owner elevation.',
  },
  {
    key: 'sales_manager',
    name: 'Sales Manager',
    description:
      'Runs the SaaS revenue pipeline, team assignments, forecasting, proposal oversight, and escalation management.',
  },
  {
    key: 'sales_rep',
    name: 'Sales Representative',
    description:
      'Owns prospect outreach, demos, proposal follow-up, and day-to-day revenue pipeline execution.',
  },
  {
    key: 'onboarding_manager',
    name: 'Onboarding Manager',
    description:
      'Takes won deals into tenant setup, launch readiness, and production handoff without managing the full platform.',
  },
  {
    key: 'account_manager',
    name: 'Account Manager',
    description:
      'Owns post-sale commercial continuity, billing readiness, and relationship continuity after conversion.',
  },
];

function PlatformSettingsPanels({ panel }: { panel: string }) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savingUserId, setSavingUserId] = useState('');
  const [error, setError] = useState('');
  const [teamUsers, setTeamUsers] = useState<any[]>([]);
  const [templates, setTemplates] = useState<any[]>([]);
  const [userForm, setUserForm] = useState(emptyPlatformUserForm);

  const loadWorkspace = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const requests = await Promise.allSettled([
        ['team', 'roles'].includes(panel) ? superAdminAPI.getPlatformTeam() : Promise.resolve(null),
        ['branding', 'integrations'].includes(panel)
          ? superAdminAPI.getTemplates()
          : Promise.resolve(null),
      ]);

      const nextTeamUsers =
        requests[0].status === 'fulfilled'
          ? requests[0].value?.data?.data?.users || []
          : [];
      const nextTemplates =
        requests[1].status === 'fulfilled'
          ? requests[1].value?.data?.data?.templates || []
          : [];

      setTeamUsers(nextTeamUsers);
      setTemplates(nextTemplates);
    } catch (requestError: any) {
      setError(
        requestError?.response?.data?.message ||
          requestError?.message ||
          'Failed to load platform settings.'
      );
    } finally {
      setLoading(false);
    }
  }, [panel]);

  useEffect(() => {
    loadWorkspace();
  }, [loadWorkspace]);

  const handleCreateUser = async (event: any) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      await superAdminAPI.createPlatformTeamUser(userForm);
      setUserForm(emptyPlatformUserForm);
      await loadWorkspace();
    } catch (requestError: any) {
      setError(
        requestError?.response?.data?.message ||
          requestError?.message ||
          'Failed to create platform team user.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleToggleUser = async (user: any) => {
    const userId = String(user.id || user._id || '');
    setSavingUserId(userId);
    setError('');
    try {
      await superAdminAPI.updatePlatformTeamUser(userId, {
        isActive: !user.isActive,
      });
      await loadWorkspace();
    } catch (requestError: any) {
      setError(
        requestError?.response?.data?.message ||
          requestError?.message ||
          'Failed to update platform team user.'
      );
    } finally {
      setSavingUserId('');
    }
  };

  const roleAssignments = useMemo(
    () =>
      PLATFORM_ROLE_DEFINITIONS.map((role) => ({
        ...role,
        users: teamUsers.filter((user) => user.primaryRoleKey === role.key || user.role === role.key),
      })),
    [teamUsers]
  );

  const brandingTemplates = useMemo(
    () =>
      templates.map((template) => ({
        id: template._id,
        name: template.name,
        description: template.description,
        branding: template.configuration?.branding || {},
      })),
    [templates]
  );

  const integrationTemplates = useMemo(
    () =>
      templates.map((template) => ({
        id: template._id,
        name: template.name,
        description: template.description,
        featureFlags: template.configuration?.featureFlags || {},
      })),
    [templates]
  );

  if (loading) {
    return <LoadingState label="Loading platform settings..." />;
  }

  const enabledIntegrationFlags = (featureFlags: Record<string, unknown>) =>
    Object.entries(featureFlags)
      .filter(
        ([key, value]) =>
          ['publicForms', 'websiteIntegration', 'qrForms', 'automations', 'notifications'].includes(
            key
          ) && Boolean(value)
      )
      .map(([key]) => key);

  return (
    <div className="space-y-8">
      {error ? <ErrorState message={error} onRetry={loadWorkspace} /> : null}

      {panel === 'team' ? (
        <>
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.25em] text-slate-500">
              Platform Team
            </p>
            <h1 className="mt-2 text-3xl font-semibold tracking-tight text-slate-950">
              Owner-side access and support roster
            </h1>
            <p className="mt-2 max-w-4xl text-sm leading-6 text-slate-600">
              Manage the people who can operate inside the platform workspace. Platform users are
              intentionally separate from tenant staff and stay in the owner control plane unless
              they impersonate a tenant.
            </p>
          </div>

          <div className="grid gap-6 xl:grid-cols-[0.95fr_1.05fr]">
            <form
              className="space-y-4 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm"
              onSubmit={handleCreateUser}
            >
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
                  Add Platform User
                </p>
                <h2 className="mt-2 text-xl font-semibold text-slate-900">
                  Create support or owner access
                </h2>
              </div>

              {[
                ['name', 'Full name'],
                ['email', 'Email'],
                ['password', 'Temporary password'],
              ].map(([field, label]) => (
                <label key={field} className="block space-y-2">
                  <span className="text-sm font-semibold text-slate-700">{label}</span>
                  <input
                    className={inputClassName}
                    type={field === 'password' ? 'password' : 'text'}
                    value={(userForm as any)[field]}
                    onChange={(event) =>
                      setUserForm((current) => ({
                        ...current,
                        [field]: event.target.value,
                      }))
                    }
                  />
                </label>
              ))}

              <label className="block space-y-2">
                <span className="text-sm font-semibold text-slate-700">Role</span>
                <select
                  className={inputClassName}
                  value={userForm.role}
                  onChange={(event) =>
                    setUserForm((current) => ({
                      ...current,
                      role: event.target.value,
                    }))
                  }
                >
                  {PLATFORM_ROLE_DEFINITIONS.map((role) => (
                    <option key={role.key} value={role.key}>
                      {role.name}
                    </option>
                  ))}
                </select>
              </label>

              <button
                type="submit"
                disabled={saving}
                className="rounded-xl bg-slate-900 px-4 py-3 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60"
              >
                {saving ? 'Creating...' : 'Create Platform User'}
              </button>
            </form>

            <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
                  Current Team
                </p>
                <h2 className="mt-2 text-xl font-semibold text-slate-900">
                  Active owner-side roster
                </h2>
              </div>

              <div className="mt-6 space-y-3">
                {teamUsers.length ? (
                  teamUsers.map((user) => {
                    const userId = String(user.id || user._id || '');
                    const role = PLATFORM_ROLE_DEFINITIONS.find(
                      (item) => item.key === (user.primaryRoleKey || user.role)
                    );

                    return (
                      <div key={userId} className="rounded-2xl border border-slate-200 p-4">
                        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                          <div>
                            <p className="font-semibold text-slate-900">{user.name}</p>
                            <p className="mt-1 text-sm text-slate-500">{user.email}</p>
                            <p className="mt-1 text-sm text-slate-500">
                              {role?.name || user.primaryRoleKey || user.role}
                            </p>
                          </div>
                          <div className="flex flex-wrap gap-2">
                            <StatusPill tone={user.isActive ? 'completed' : 'lost'}>
                              {user.isActive ? 'Active' : 'Inactive'}
                            </StatusPill>
                            <button
                              type="button"
                              onClick={() => handleToggleUser(user)}
                              disabled={savingUserId === userId}
                              className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-60"
                            >
                              {savingUserId === userId
                                ? 'Updating...'
                                : user.isActive
                                  ? 'Deactivate'
                                  : 'Activate'}
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })
                ) : (
                  <EmptyState
                    title="No platform users found"
                    description="Create a platform support user to delegate owner workspace operations safely."
                  />
                )}
              </div>
            </section>
          </div>
        </>
      ) : null}

      {panel === 'roles' ? (
        <>
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.25em] text-slate-500">
              Platform Roles
            </p>
            <h1 className="mt-2 text-3xl font-semibold tracking-tight text-slate-950">
              Owner-side role boundaries
            </h1>
            <p className="mt-2 max-w-4xl text-sm leading-6 text-slate-600">
              Legacy owner routes now resolve here. Platform access is intentionally limited to a
              small set of role keys so platform operators stay separate from tenant RBAC and
              impersonate tenants only when necessary.
            </p>
          </div>

          <div className="grid gap-6 xl:grid-cols-2">
            {roleAssignments.map((role) => (
              <section key={role.key} className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
                      {role.key}
                    </p>
                    <h2 className="mt-2 text-xl font-semibold text-slate-900">{role.name}</h2>
                  </div>
                  <StatusPill tone="pending">{role.users.length} assigned</StatusPill>
                </div>
                <p className="mt-3 text-sm leading-6 text-slate-600">{role.description}</p>

                <div className="mt-5 space-y-3">
                  {role.users.length ? (
                    role.users.map((user) => (
                      <div key={user.id || user._id} className="rounded-2xl border border-slate-200 p-4">
                        <p className="font-semibold text-slate-900">{user.name}</p>
                        <p className="mt-1 text-sm text-slate-500">{user.email}</p>
                        <div className="mt-3 flex flex-wrap gap-2">
                          <StatusPill tone={user.isActive ? 'completed' : 'lost'}>
                            {user.isActive ? 'Active' : 'Inactive'}
                          </StatusPill>
                        </div>
                      </div>
                    ))
                  ) : (
                    <EmptyState
                      title={`No ${role.name} assigned`}
                      description="Use the Team panel to create or activate a platform user for this role."
                    />
                  )}
                </div>
              </section>
            ))}
          </div>
        </>
      ) : null}

      {panel === 'branding' ? (
        <>
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.25em] text-slate-500">
              Branding Defaults
            </p>
            <h1 className="mt-2 text-3xl font-semibold tracking-tight text-slate-950">
              Template-level white label defaults
            </h1>
            <p className="mt-2 max-w-4xl text-sm leading-6 text-slate-600">
              Platform-level branding is seeded through onboarding templates. Each template carries
              a default visual identity that tenants can inherit or override later inside their own
              workspace.
            </p>
          </div>

          <div className="grid gap-6 xl:grid-cols-2">
            {brandingTemplates.length ? (
              brandingTemplates.map((template) => (
                <section key={template.id} className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h2 className="text-xl font-semibold text-slate-900">{template.name}</h2>
                      <p className="mt-2 text-sm text-slate-600">
                        {template.description || 'Template description not set.'}
                      </p>
                    </div>
                    <StatusPill tone="pending">Template</StatusPill>
                  </div>
                  <div className="mt-5 grid gap-4 md:grid-cols-3">
                    {[
                      ['Primary', template.branding.primaryColor || '#0f766e'],
                      ['Secondary', template.branding.secondaryColor || '#0f172a'],
                      ['Accent', template.branding.accentColor || '#2dd4bf'],
                    ].map(([label, value]) => (
                      <div key={label} className="rounded-2xl border border-slate-200 p-4">
                        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">
                          {label}
                        </p>
                        <div
                          className="mt-3 h-14 rounded-2xl border border-slate-200"
                          style={{ backgroundColor: String(value) }}
                        />
                        <p className="mt-3 text-sm font-medium text-slate-700">{String(value)}</p>
                      </div>
                    ))}
                  </div>
                </section>
              ))
            ) : (
              <EmptyState
                title="No template branding defaults yet"
                description="Create or update onboarding templates to establish reusable branding defaults for new tenants."
              />
            )}
          </div>
        </>
      ) : null}

      {panel === 'integrations' ? (
        <>
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.25em] text-slate-500">
              Integrations Readiness
            </p>
            <h1 className="mt-2 text-3xl font-semibold tracking-tight text-slate-950">
              Template-level integration capability
            </h1>
            <p className="mt-2 max-w-4xl text-sm leading-6 text-slate-600">
              Platform defaults define which tenant experiences are enabled at launch. Tenant-level
              provider credentials and embed details are configured after onboarding inside the
              active tenant workspace.
            </p>
          </div>

          <div className="grid gap-6 xl:grid-cols-2">
            {integrationTemplates.length ? (
              integrationTemplates.map((template) => {
                const flags = enabledIntegrationFlags(template.featureFlags);
                return (
                  <section key={template.id} className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h2 className="text-xl font-semibold text-slate-900">{template.name}</h2>
                        <p className="mt-2 text-sm text-slate-600">
                          {template.description || 'Template description not set.'}
                        </p>
                      </div>
                      <StatusPill tone="pending">{flags.length} enabled</StatusPill>
                    </div>
                    <div className="mt-5 flex flex-wrap gap-2">
                      {flags.length ? (
                        flags.map((flag) => (
                          <StatusPill key={flag} tone="completed">
                            {flag}
                          </StatusPill>
                        ))
                      ) : (
                        <StatusPill tone="lost">No integration defaults enabled</StatusPill>
                      )}
                    </div>
                  </section>
                );
              })
            ) : (
              <EmptyState
                title="No integration defaults yet"
                description="Enable public forms, QR capture, website integrations, or automations in onboarding templates to seed tenant rollout defaults."
              />
            )}
          </div>
        </>
      ) : null}
    </div>
  );
}

export default function PlatformSettingsRoute() {
  const searchParams = useSearchParams();
  const panel = searchParams?.get('panel') || '';

  if (['team', 'roles', 'branding', 'integrations'].includes(panel)) {
    return <PlatformSettingsPanels panel={panel} />;
  }

  return <SuperAdminTemplatesPage />;
}
