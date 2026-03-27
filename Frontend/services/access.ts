'use client';

const PLATFORM_ROLES = new Set(['super_admin', 'super_admin_manager']);

export const normalizeRoleKey = (user: any): string => {
  const directRole = String(user?.role || '')
    .trim()
    .toLowerCase();

  if (directRole === 'super_admin') {
    return directRole;
  }

  if (directRole === 'super_admin_manager') {
    const platformSubRole = String(user?.primaryRoleKey || '')
      .trim()
      .toLowerCase();
    return platformSubRole && platformSubRole !== directRole ? platformSubRole : directRole;
  }

  return String(user?.primaryRoleKey || user?.role || '')
    .trim()
    .toLowerCase();
};

export const getPermissionMatch = (user: any, moduleKey: string, action = 'view'): any => {
  const permissions = Array.isArray(user?.effectivePermissions)
    ? user.effectivePermissions
    : Array.isArray(user?.effectiveAccess?.permissions)
      ? user.effectiveAccess.permissions
    : [];
  return permissions.find(
    (permission: any) =>
      permission?.module === moduleKey &&
      (permission.actions?.includes('manage') ||
        permission.actions?.includes('full_access') ||
        permission.actions?.includes(action))
  );
};

export const hasPermission = (user: any, moduleKey: string, action = 'view'): boolean => {
  const roleKey = normalizeRoleKey(user);
  if (['super_admin', 'head_office_admin'].includes(roleKey)) {
    return true;
  }
  return Boolean(getPermissionMatch(user, moduleKey, action));
};

export const isLeadershipUser = (user: any): boolean => {
  const roleKey = normalizeRoleKey(user);
  return (
    ['head_office_admin', 'branch_manager'].includes(roleKey) ||
    hasPermission(user, 'users', 'view') ||
    hasPermission(user, 'leads', 'assign')
  );
};

export const canCreateStudents = (user: any): boolean => {
  const roleKey = normalizeRoleKey(user);
  const legacyRole = String(user?.role || '').trim().toLowerCase();

  return (
    ['head_office_admin', 'branch_manager', 'follow_up_team'].includes(roleKey) ||
    ['admin', 'manager', 'counselor', 'counsellor'].includes(legacyRole)
  );
};

export const getEntityLabel = (record: any, fallback = 'Client'): string => {
  if (record?.serviceType === 'test_prep' || record?.entityType === 'student') {
    return 'Student';
  }
  if (record?.serviceType === 'consultancy' || record?.entityType === 'client') {
    return 'Client';
  }
  return fallback;
};
