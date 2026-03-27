const PLATFORM_ROLES = new Set(['super_admin', 'super_admin_manager']);

const resolveRoleKey = (user: any): string => {
  const directRole = String(user?.role || '').toLowerCase();
  if (directRole === 'super_admin') {
    return directRole;
  }

  if (directRole === 'super_admin_manager') {
    const platformSubRole = String(user?.primaryRoleKey || '').toLowerCase();
    return platformSubRole && platformSubRole !== directRole ? platformSubRole : directRole;
  }

  return String(user?.primaryRoleKey || user?.canonicalRole || user?.role || '').toLowerCase();
};

export const isPlatformUser = (user: any): boolean => {
  return PLATFORM_ROLES.has(String(user?.role || '').toLowerCase());
};

export const getDefaultWorkspacePath = (user: any): string => {
  const roleKey = resolveRoleKey(user);
  if (isPlatformUser(user)) {
    return ['sales_manager', 'sales_rep', 'onboarding_manager', 'account_manager'].includes(roleKey)
      ? '/platform/sales/dashboard'
      : '/platform/dashboard';
  }
  return '/tenant/dashboard';
};

export const getWorkspaceLabel = (user: any): string =>
  isPlatformUser(user) ? 'Platform Workspace' : 'Tenant Workspace';
