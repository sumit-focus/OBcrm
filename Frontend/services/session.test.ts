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
  companyId: null,
  tenantId: null,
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

  it('does not persist the JWT and keeps only non-secret workspace state', () => {
    const token = buildToken({
      role: 'super_admin',
      primaryRoleKey: 'super_admin',
    });

    setStoredSession({
      token,
      user: platformUser,
      tenantId: platformUser.tenantId,
    });

    expect(localStorage.getItem('token')).toBeNull();
    expect(getStoredSession().token).toBeNull();
    expect(localStorage.getItem('user')).toContain('Platform Owner');
    expect(localStorage.getItem('tenantId')).toBeNull();
    expect(document.cookie).toContain(`${WORKSPACE_SESSION_COOKIE}=platform`);
    expect(document.cookie).not.toContain(`${LEGACY_FRONTEND_TOKEN_COOKIE}=${encodeURIComponent(token)}`);
  });

  it('clears any legacy frontend token cookie instead of migrating it into storage', () => {
    const token = buildToken({
      role: 'super_admin',
      primaryRoleKey: 'super_admin',
    });

    document.cookie = `${LEGACY_FRONTEND_TOKEN_COOKIE}=${encodeURIComponent(token)}; Path=/`;

    expect(getStoredToken()).toBeNull();
    expect(localStorage.getItem('token')).toBeNull();
    expect(document.cookie).not.toContain(`${LEGACY_FRONTEND_TOKEN_COOKIE}=`);
  });

  it('preserves the user profile when the session refreshes without persisting a JWT', () => {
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
      token: null,
      user: {
        ...platformUser,
        name: 'Updated Platform Owner',
      },
      tenantId: platformUser.tenantId,
    });

    expect(getStoredSession().token).toBeNull();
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
