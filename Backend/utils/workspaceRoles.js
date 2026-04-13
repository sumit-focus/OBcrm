const CANONICAL_ROLE_MAP = {
  super_admin: 'SUPER_ADMIN',
  super_admin_manager: 'SUPER_ADMIN_MANAGER',
  head_office_admin: 'TENANT_ADMIN',
  tenant_admin: 'TENANT_ADMIN',
  admin: 'TENANT_ADMIN',
  branch_manager: 'BRANCH_MANAGER',
  branch_admin: 'BRANCH_ADMIN',
  manager: 'BRANCH_MANAGER',
  counselor: 'COUNSELLOR',
  counsellor: 'COUNSELLOR',
  follow_up_team: 'COUNSELLOR',
  accountant: 'FINANCE',
  finance: 'FINANCE',
  application_officer: 'OPERATIONS',
  frontdesk: 'OPERATIONS',
  sales: 'OPERATIONS',
  operations: 'OPERATIONS',
  agent: 'OPERATIONS',
};

const PLATFORM_WORKSPACE_ROLE_KEYS = ['super_admin', 'super_admin_manager'];
const PLATFORM_OWNER_ROLE_KEYS = ['super_admin'];
const PLATFORM_DASHBOARD_PATH = '/platform/dashboard';
const TENANT_DASHBOARD_PATH = '/tenant/dashboard';

const normalizeRoleValue = (roleValue = '') =>
  String(roleValue || '')
    .trim()
    .toLowerCase();

const resolveCanonicalRole = (...roleCandidates) => {
  const normalizedRole = roleCandidates.map(normalizeRoleValue).find(Boolean);
  return CANONICAL_ROLE_MAP[normalizedRole] || 'OPERATIONS';
};

const resolveWorkspaceRoleKey = (...roleCandidates) =>
  roleCandidates.map(normalizeRoleValue).find(Boolean) || '';

const resolveWorkspaceZone = (...roleCandidates) =>
  PLATFORM_WORKSPACE_ROLE_KEYS.includes(resolveWorkspaceRoleKey(...roleCandidates))
    ? 'platform'
    : 'tenant';

const isPlatformWorkspaceRole = (...roleCandidates) =>
  PLATFORM_WORKSPACE_ROLE_KEYS.includes(resolveWorkspaceRoleKey(...roleCandidates));

const isPlatformOwnerRole = (...roleCandidates) =>
  PLATFORM_OWNER_ROLE_KEYS.includes(resolveWorkspaceRoleKey(...roleCandidates));

const getWorkspaceRedirectPath = (...roleCandidates) =>
  resolveWorkspaceZone(...roleCandidates) === 'platform'
    ? PLATFORM_DASHBOARD_PATH
    : TENANT_DASHBOARD_PATH;

module.exports = {
  CANONICAL_ROLE_MAP,
  PLATFORM_DASHBOARD_PATH,
  TENANT_DASHBOARD_PATH,
  normalizeRoleValue,
  resolveCanonicalRole,
  resolveWorkspaceRoleKey,
  resolveWorkspaceZone,
  isPlatformWorkspaceRole,
  isPlatformOwnerRole,
  getWorkspaceRedirectPath,
};
