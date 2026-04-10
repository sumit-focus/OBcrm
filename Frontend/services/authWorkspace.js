/**
 * @typedef {'platform' | 'tenant' | ''} WorkspaceValue
 * @typedef {{
 *   primaryRoleKey?: string;
 *   canonicalRole?: string;
 *   role?: string;
 *   workspaceZone?: string;
 * }} WorkspaceUser
 * @typedef {{
 *   workspaceCookieValue?: string;
 *   legacyToken?: string;
 * }} WorkspaceSessionInput
 * @typedef {{
 *   pathname?: string;
 *   workspace?: string;
 * }} AuthRouteDecisionInput
 * @typedef {{ action: 'allow' } | { action: 'redirect'; destination: string }} AuthRouteDecision
 */

const PLATFORM_ROLE_KEYS = ['super_admin', 'super_admin_manager'];

export const WORKSPACE_SESSION_COOKIE = 'trust_workspace_session';
export const LEGACY_FRONTEND_TOKEN_COOKIE = 'token';
export const PLATFORM_DASHBOARD_PATH = '/platform/dashboard';
export const TENANT_DASHBOARD_PATH = '/tenant/dashboard';

const PROTECTED_ROUTES = [
  '/tenant',
  '/admin',
  '/platform',
  '/counselor',
  '/superadmin',
  '/frontdesk',
  '/accountant',
  '/application-officer',
];
const PUBLIC_ROUTES = ['/login', '/register', '/forgot-password', '/reset-password'];

const normalizeString = (value = '') => String(value || '').trim().toLowerCase();

/** @param {string} [value] @returns {WorkspaceValue} */
export const normalizeWorkspaceValue = (value = '') => {
  const normalizedValue = normalizeString(value);
  return ['platform', 'tenant'].includes(normalizedValue) ? normalizedValue : '';
};

/** @param {WorkspaceUser | null | undefined} [user] */
export const normalizeWorkspaceRoleKey = (user = null) =>
  normalizeString(user?.primaryRoleKey || user?.canonicalRole || user?.role);

/** @param {string} [roleKey] */
export const isPlatformRoleKey = (roleKey = '') =>
  PLATFORM_ROLE_KEYS.includes(normalizeString(roleKey));

/** @param {WorkspaceUser | null | undefined} [user] @returns {WorkspaceValue} */
export const getWorkspaceValueFromUser = (user = null) => {
  if (!user) {
    return '';
  }

  const explicitWorkspace = normalizeWorkspaceValue(user?.workspaceZone);
  if (explicitWorkspace) {
    return explicitWorkspace;
  }

  return isPlatformRoleKey(normalizeWorkspaceRoleKey(user)) ? 'platform' : 'tenant';
};

/** @param {WorkspaceUser | null | undefined} [user] */
export const isPlatformWorkspaceUser = (user = null) =>
  getWorkspaceValueFromUser(user) === 'platform';

/** @param {string} [workspaceValue] */
export const getWorkspaceDestination = (workspaceValue = 'tenant') =>
  normalizeWorkspaceValue(workspaceValue) === 'platform'
    ? PLATFORM_DASHBOARD_PATH
    : TENANT_DASHBOARD_PATH;

/** @param {WorkspaceUser | null | undefined} [user] */
export const getWorkspaceDestinationFromUser = (user = null) =>
  getWorkspaceDestination(getWorkspaceValueFromUser(user));

const decodeBase64Url = (value = '') => {
  const normalizedValue = String(value || '')
    .replace(/-/g, '+')
    .replace(/_/g, '/');
  const paddingLength = normalizedValue.length % 4;
  const paddedValue =
    paddingLength === 0
      ? normalizedValue
      : `${normalizedValue}${'='.repeat(4 - paddingLength)}`;

  try {
    if (typeof atob === 'function') {
      return atob(paddedValue);
    }

    if (typeof Buffer !== 'undefined') {
      return Buffer.from(paddedValue, 'base64').toString('utf8');
    }
  } catch (error) {
    return '';
  }

  return '';
};

/** @param {string} [token] @returns {Record<string, unknown> | null} */
export const decodeJwtPayload = (token = '') => {
  const normalizedToken = String(token || '').trim();
  if (!normalizedToken) {
    return null;
  }

  const parts = normalizedToken.split('.');
  if (parts.length !== 3) {
    return null;
  }

  try {
    const decodedPayload = decodeBase64Url(parts[1] || '');
    return decodedPayload ? JSON.parse(decodedPayload) : null;
  } catch (error) {
    return null;
  }
};

/** @param {string} [token] @returns {WorkspaceValue} */
export const getWorkspaceValueFromToken = (token = '') =>
  getWorkspaceValueFromUser(decodeJwtPayload(token));

/**
 * @param {WorkspaceSessionInput} [input]
 * @returns {{
 *   isAuthenticated: boolean;
 *   workspace: WorkspaceValue;
 *   source: 'cookie' | 'none' | 'invalid-legacy-token' | 'legacy-token';
 *   hasInvalidLegacyToken: boolean;
 * }}
 */
export const resolveWorkspaceSession = ({
  workspaceCookieValue = '',
  legacyToken = '',
} = {}) => {
  const cookieWorkspace = normalizeWorkspaceValue(workspaceCookieValue);
  if (legacyToken) {
    const tokenWorkspace = getWorkspaceValueFromToken(legacyToken);
    if (!tokenWorkspace) {
      return {
        isAuthenticated: false,
        workspace: '',
        source: 'invalid-legacy-token',
        hasInvalidLegacyToken: true,
      };
    }

    if (cookieWorkspace && cookieWorkspace !== tokenWorkspace) {
      return {
        isAuthenticated: true,
        workspace: tokenWorkspace,
        source: 'legacy-token',
        hasInvalidLegacyToken: false,
      };
    }
  }

  if (cookieWorkspace) {
    return {
      isAuthenticated: true,
      workspace: cookieWorkspace,
      source: 'cookie',
      hasInvalidLegacyToken: false,
    };
  }

  if (!legacyToken) {
    return {
      isAuthenticated: false,
      workspace: '',
      source: 'none',
      hasInvalidLegacyToken: false,
    };
  }

  const tokenWorkspace = getWorkspaceValueFromToken(legacyToken);

  return {
    isAuthenticated: true,
    workspace: tokenWorkspace,
    source: 'legacy-token',
    hasInvalidLegacyToken: false,
  };
};

/**
 * @param {AuthRouteDecisionInput} [input]
 * @returns {AuthRouteDecision}
 */
export const getAuthRouteDecision = ({
  pathname = '/',
  workspace = '',
} = {}) => {
  const normalizedPathname = String(pathname || '');
  const normalizedWorkspace = normalizeWorkspaceValue(workspace);
  const isProtectedRoute = PROTECTED_ROUTES.some((route) =>
    normalizedPathname.startsWith(route)
  );
  const isPublicRoute = PUBLIC_ROUTES.some((route) =>
    normalizedPathname.startsWith(route)
  );
  const isPlatformRoute = normalizedPathname.startsWith('/platform');
  const isSuperAdminRoute = normalizedPathname.startsWith('/superadmin');
  const isTenantRoute = normalizedPathname.startsWith('/tenant');

  if (isProtectedRoute && !normalizedWorkspace) {
    return { action: 'redirect', destination: '/login' };
  }

  if (isPublicRoute && normalizedWorkspace) {
    return {
      action: 'redirect',
      destination: getWorkspaceDestination(normalizedWorkspace),
    };
  }

  if (normalizedWorkspace === 'platform') {
    if (isTenantRoute) {
      return { action: 'redirect', destination: PLATFORM_DASHBOARD_PATH };
    }

    return { action: 'allow' };
  }

  if (normalizedWorkspace === 'tenant') {
    if (isPlatformRoute || isSuperAdminRoute) {
      return { action: 'redirect', destination: TENANT_DASHBOARD_PATH };
    }

    return { action: 'allow' };
  }

  return { action: 'allow' };
};
