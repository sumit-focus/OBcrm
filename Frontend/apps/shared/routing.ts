const getRoleKey = (user: any): string =>
  String(user?.primaryRoleKey || user?.canonicalRole || user?.role || '')
    .trim()
    .toLowerCase();

export const isPlatformUser = (user: any): boolean =>
  String(user?.workspaceZone || '').trim().toLowerCase() === 'platform' ||
  ['super_admin', 'super_admin_manager'].includes(getRoleKey(user));

export const getTenantWorkspaceId = (user: any): string => {
  if (isPlatformUser(user)) {
    return '';
  }

  return String(user?.tenantId || user?.companyId || '').trim();
};

export const hasTenantWorkspaceContext = (user: any): boolean =>
  Boolean(getTenantWorkspaceId(user));

export const getDefaultWorkspacePath = (user: any): string =>
  isPlatformUser(user) ? '/platform/dashboard' : '/tenant/dashboard';

export const getWorkspaceLabel = (user: any): string =>
  isPlatformUser(user) ? 'Platform Workspace' : 'Tenant Workspace';
