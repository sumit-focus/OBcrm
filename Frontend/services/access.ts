'use client';

export const normalizeRoleKey = (user: any): string =>
  String(user?.primaryRoleKey || user?.canonicalRole || user?.role || '')
    .trim()
    .toLowerCase();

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

export const hasFeatureAccess = (user: any, featureKey: string): boolean => {
  if (!featureKey) {
    return true;
  }

  const roleKey = normalizeRoleKey(user);
  if (roleKey === 'super_admin') {
    return true;
  }

  const directSources = [
    user?.featureAccess,
    user?.subscription?.featureAccess,
    user?.company?.subscription?.featureAccess,
  ];

  for (const source of directSources) {
    if (source && Object.prototype.hasOwnProperty.call(source, featureKey)) {
      return Boolean(source[featureKey]);
    }
  }

  return false;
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
