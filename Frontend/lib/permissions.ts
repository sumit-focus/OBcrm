// Permission helpers for the frontend.
//
// The backend is the single source of truth for what a user can do — every authenticated
// response includes `effectivePermissions: [{ module, actions, scopes }]` and the resolved
// `primaryRoleKey`. The helpers below consult that payload directly so the frontend never
// drifts from backend role definitions.

export type AppModule =
  | 'leads'
  | 'students'
  | 'applications'
  | 'branches'
  | 'users'
  | 'billing'
  | 'commissions'
  | 'visa'
  | 'reports'
  | 'settings'
  | 'platformcontrol'
  | 'followups'
  | 'sales'
  | 'documents'
  | 'tasks'
  | 'transfers'
  | 'audit'
  | 'automations'
  | 'integrations'
  | 'monitoring';

export type Action =
  | 'view'
  | 'create'
  | 'edit'
  | 'delete'
  | 'manage'
  | 'approve'
  | 'export'
  | 'import'
  | 'comment';

interface UserLike {
  role?: string;
  primaryRoleKey?: string;
  canonicalRole?: string;
  isHeadOffice?: boolean;
  effectiveAccess?: {
    isHeadOffice?: boolean;
    permissions?: Array<{ module?: string; actions?: string[]; scopes?: string[] }>;
  };
  effectivePermissions?: Array<{ module?: string; actions?: string[]; scopes?: string[] }>;
}

const PLATFORM_OWNER_ROLE_KEYS = new Set(['super_admin']);
const PLATFORM_WORKSPACE_ROLE_KEYS = new Set(['super_admin', 'super_admin_manager']);

const normalize = (value?: string | null) => String(value || '').trim().toLowerCase();

const resolveRoleKey = (user: UserLike | null | undefined) =>
  normalize(user?.primaryRoleKey || user?.canonicalRole || user?.role);

export const isPlatformUser = (user: UserLike | null | undefined) =>
  PLATFORM_WORKSPACE_ROLE_KEYS.has(resolveRoleKey(user));

export const isPlatformOwner = (user: UserLike | null | undefined) =>
  PLATFORM_OWNER_ROLE_KEYS.has(resolveRoleKey(user));

export const isTenantHeadOffice = (user: UserLike | null | undefined) =>
  Boolean(user?.effectiveAccess?.isHeadOffice ?? user?.isHeadOffice);

const getEffectivePermissions = (user: UserLike | null | undefined) =>
  user?.effectiveAccess?.permissions || user?.effectivePermissions || [];

export const hasPermission = (
  user: UserLike | null | undefined,
  appModule: AppModule,
  action: Action = 'view'
): boolean => {
  if (!user) return false;
  // Platform owner has unconditional access. head_office_admin needs an actual permission row.
  if (isPlatformOwner(user)) return true;

  const moduleKey = normalize(appModule);
  const actionKey = normalize(action);
  const permissions = getEffectivePermissions(user);

  return permissions.some((permission) => {
    if (normalize(permission.module) !== moduleKey) return false;
    const actions = (permission.actions || []).map(normalize);
    return (
      actions.includes('manage') ||
      actions.includes('full_access') ||
      actions.includes(actionKey)
    );
  });
};

export const hasAnyPermission = (
  user: UserLike | null | undefined,
  modules: AppModule[],
  action: Action = 'view'
): boolean => modules.some((appModule) => hasPermission(user, appModule, action));

export const hasRole = (
  user: UserLike | null | undefined,
  roles: string | string[]
): boolean => {
  if (!user) return false;
  const wanted = (Array.isArray(roles) ? roles : [roles]).map(normalize);
  const actual = [user.role, user.primaryRoleKey, user.canonicalRole].map(normalize);
  return actual.some((role) => Boolean(role) && wanted.includes(role));
};

// Back-compat: legacy callers used checkPermission(roleString, 'LEADS', 'READ').
// Map to the new model so we don't break older imports during the rollout.
const LEGACY_MODULE_MAP: Record<string, AppModule> = {
  LEADS: 'leads',
  STUDENTS: 'students',
  APPLICATIONS: 'applications',
  BRANCHES: 'branches',
  USERS: 'users',
  BILLING: 'billing',
  TENANT_SETTINGS: 'settings',
  PLATFORM_SETTINGS: 'platformcontrol',
};
const LEGACY_ACTION_MAP: Record<string, Action> = {
  CREATE: 'create',
  READ: 'view',
  UPDATE: 'edit',
  DELETE: 'delete',
  MANAGE: 'manage',
};

export const checkPermission = (
  userOrRole: UserLike | string | undefined | null,
  appModule: string,
  action: string
): boolean => {
  const moduleKey = (LEGACY_MODULE_MAP[appModule] || appModule.toLowerCase()) as AppModule;
  const actionKey = (LEGACY_ACTION_MAP[action] || action.toLowerCase()) as Action;
  if (typeof userOrRole === 'string' || !userOrRole) {
    // Caller only had a role string; fall back to a minimal user shape.
    return hasPermission({ role: userOrRole || '' } as UserLike, moduleKey, actionKey);
  }
  return hasPermission(userOrRole, moduleKey, actionKey);
};
