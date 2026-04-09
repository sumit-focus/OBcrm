import {
  LEGACY_FRONTEND_TOKEN_COOKIE,
  WORKSPACE_SESSION_COOKIE,
} from './authWorkspace';
import {
  clearStoredSession,
  getStoredSession,
  getStoredToken,
  setStoredSession,
} from './session';

const buildToken = (payload: Record<string, unknown>) => {
  const encode = (value: Record<string, unknown>) =>
    Buffer.from(JSON.stringify(value)).toString('base64url');

  return `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode(payload)}.signature`;
};

const platformUser = {
  id: 'user-1',
  companyId: 'company-1',
  tenantId: 'company-1',
  primaryRoleKey: 'super_admin',
  workspaceZone: 'platform',
  name: 'Platform Owner',
};

describe('session storage', () => {
  beforeEach(() => {
    localStorage.clear();
    document.cookie = `${LEGACY_FRONTEND_TOKEN_COOKIE}=; Path=/; Expires=Thu, 01 Jan 1970 00:00:00 GMT`;
    document.cookie = `${WORKSPACE_SESSION_COOKIE}=; Path=/; Expires=Thu, 01 Jan 1970 00:00:00 GMT`;
  });

  it('stores the JWT in localStorage and the workspace in a dedicated cookie', () => {
    const token = buildToken({
      role: 'super_admin',
      primaryRoleKey: 'super_admin',
    });

    setStoredSession({
      token,
      user: platformUser,
      tenantId: platformUser.tenantId,
    });

    expect(localStorage.getItem('token')).toBe(token);
    expect(document.cookie).toContain(`${WORKSPACE_SESSION_COOKIE}=platform`);
    expect(document.cookie).not.toContain(`${LEGACY_FRONTEND_TOKEN_COOKIE}=${encodeURIComponent(token)}`);
  });

  it('migrates the legacy frontend token cookie into localStorage', () => {
    const token = buildToken({
      role: 'super_admin',
      primaryRoleKey: 'super_admin',
    });

    document.cookie = `${LEGACY_FRONTEND_TOKEN_COOKIE}=${encodeURIComponent(token)}; Path=/`;

    expect(getStoredToken()).toBe(token);
    expect(localStorage.getItem('token')).toBe(token);
    expect(document.cookie).not.toContain(`${LEGACY_FRONTEND_TOKEN_COOKIE}=`);
  });

  it('preserves an existing token when the user profile is refreshed without a new JWT', () => {
    const token = buildToken({
      role: 'super_admin',
      primaryRoleKey: 'super_admin',
    });

    setStoredSession({
      token,
      user: platformUser,
      tenantId: platformUser.tenantId,
    });

    setStoredSession({
      token: undefined,
      user: {
        ...platformUser,
        name: 'Updated Platform Owner',
      },
      tenantId: platformUser.tenantId,
    });

    expect(getStoredSession().token).toBe(token);
    expect(getStoredSession().user?.name).toBe('Updated Platform Owner');
  });

  it('clears both storage and workspace cookies on logout', () => {
    const token = buildToken({
      role: 'head_office_admin',
      primaryRoleKey: 'head_office_admin',
    });

    setStoredSession({
      token,
      user: {
        ...platformUser,
        primaryRoleKey: 'head_office_admin',
        workspaceZone: 'tenant',
      },
      tenantId: platformUser.tenantId,
    });

    clearStoredSession();

    expect(localStorage.getItem('token')).toBeNull();
    expect(localStorage.getItem('user')).toBeNull();
    expect(document.cookie).not.toContain(`${WORKSPACE_SESSION_COOKIE}=`);
  });
});
