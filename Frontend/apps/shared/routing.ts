export const isPlatformUser = (user: any): boolean => {
  const roleKey = String(
    user?.primaryRoleKey || user?.canonicalRole || user?.role || ''
  ).toLowerCase();

  return ['super_admin', 'super_admin_manager'].includes(roleKey);
};

export const getDefaultWorkspacePath = (user: any): string =>
  isPlatformUser(user) ? '/platform/dashboard' : '/tenant/dashboard';

export const getWorkspaceLabel = (user: any): string =>
  isPlatformUser(user) ? 'Platform Workspace' : 'Tenant Workspace';
