import {
  PLATFORM_DASHBOARD_PATH,
  TENANT_DASHBOARD_PATH,
  getAuthRouteDecision,
  getWorkspaceDestinationFromUser,
  getWorkspaceValueFromToken,
  resolveWorkspaceSession,
} from './authWorkspace';

const buildToken = (payload: Record<string, unknown>) => {
  const encode = (value: Record<string, unknown>) =>
    Buffer.from(JSON.stringify(value)).toString('base64url');

  return `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode(payload)}.signature`;
};

describe('authWorkspace', () => {
  it('routes platform users to the platform dashboard', () => {
    expect(
      getWorkspaceDestinationFromUser({
        primaryRoleKey: 'super_admin',
        workspaceZone: 'platform',
      })
    ).toBe(PLATFORM_DASHBOARD_PATH);
  });

  it('routes tenant users to the tenant dashboard', () => {
    expect(
      getWorkspaceDestinationFromUser({
        primaryRoleKey: 'head_office_admin',
        workspaceZone: 'tenant',
      })
    ).toBe(TENANT_DASHBOARD_PATH);
  });

  it('restores workspace state from a legacy superadmin token', () => {
    const token = buildToken({
      role: 'super_admin',
      primaryRoleKey: 'super_admin',
    });

    expect(getWorkspaceValueFromToken(token)).toBe('platform');
    expect(
      resolveWorkspaceSession({
        legacyToken: token,
      })
    ).toEqual({
      isAuthenticated: true,
      workspace: 'platform',
      source: 'legacy-token',
      hasInvalidLegacyToken: false,
    });
  });

  it('marks malformed legacy tokens as invalid', () => {
    expect(
      resolveWorkspaceSession({
        legacyToken: 'not-a-jwt',
      })
    ).toEqual({
      isAuthenticated: false,
      workspace: '',
      source: 'invalid-legacy-token',
      hasInvalidLegacyToken: true,
    });
  });

  it('prefers the auth token workspace when it conflicts with a stale workspace cookie', () => {
    const token = buildToken({
      role: 'head_office_admin',
      primaryRoleKey: 'head_office_admin',
      workspaceZone: 'tenant',
    });

    expect(
      resolveWorkspaceSession({
        workspaceCookieValue: 'platform',
        legacyToken: token,
      })
    ).toEqual({
      isAuthenticated: true,
      workspace: 'tenant',
      source: 'legacy-token',
      hasInvalidLegacyToken: false,
    });
  });

  it('invalidates the session when a malformed auth token is present even if a workspace cookie exists', () => {
    expect(
      resolveWorkspaceSession({
        workspaceCookieValue: 'tenant',
        legacyToken: 'not-a-jwt',
      })
    ).toEqual({
      isAuthenticated: false,
      workspace: '',
      source: 'invalid-legacy-token',
      hasInvalidLegacyToken: true,
    });
  });

  it('redirects an authenticated platform user away from tenant routes', () => {
    expect(
      getAuthRouteDecision({
        pathname: '/tenant/dashboard',
        workspace: 'platform',
      })
    ).toEqual({
      action: 'redirect',
      destination: PLATFORM_DASHBOARD_PATH,
    });
  });

  it('redirects a tenant user away from platform routes', () => {
    expect(
      getAuthRouteDecision({
        pathname: '/platform/dashboard',
        workspace: 'tenant',
      })
    ).toEqual({
      action: 'redirect',
      destination: TENANT_DASHBOARD_PATH,
    });
  });

  it('sends unauthenticated users to login for protected routes', () => {
    expect(
      getAuthRouteDecision({
        pathname: '/platform/dashboard',
        workspace: '',
      })
    ).toEqual({
      action: 'redirect',
      destination: '/login',
    });
  });
});
