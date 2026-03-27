const PLATFORM_ROLES = new Set(['super_admin', 'super_admin_manager']);

const resolveRoleKey = (user: any): string => {
  const directRole = String(user?.role || '').toLowerCase();
  if (PLATFORM_ROLES.has(directRole)) {
    return directRole;
  }

  return String(user?.primaryRoleKey || user?.canonicalRole || user?.role || '').toLowerCase();
};

export const isPlatformUser = (user: any): boolean => {
  return PLATFORM_ROLES.has(resolveRoleKey(user));
};

export const getDefaultWorkspacePath = (user: any): string =>
  isPlatformUser(user) ? '/platform/dashboard' : '/tenant/dashboard';

export const getWorkspaceLabel = (user: any): string =>
  isPlatformUser(user) ? 'Platform Workspace' : 'Tenant Workspace';
