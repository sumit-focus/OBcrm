import {
  resolveAuthTokenState,
  resolvePersistedAuthToken,
} from './authTokenState';

const buildToken = (payload: Record<string, unknown>) => {
  const encode = (value: Record<string, unknown>) =>
    Buffer.from(JSON.stringify(value)).toString('base64url');

  return `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode(payload)}.signature`;
};

describe('auth token state', () => {
  it('preserves the stored JWT when auth/me refreshes without a new token', () => {
    const storedToken = buildToken({
      userId: 'user-1',
      companyId: 'company-1',
      role: 'admin',
    });

    expect(resolveAuthTokenState(undefined, storedToken)).toEqual({
      persistedToken: undefined,
      activeToken: storedToken,
    });
  });

  it('accepts a newly issued JWT and uses it as the active token', () => {
    const issuedToken = buildToken({
      userId: 'user-2',
      companyId: 'company-2',
      role: 'super_admin',
    });

    expect(resolveAuthTokenState(issuedToken, null)).toEqual({
      persistedToken: issuedToken,
      activeToken: issuedToken,
    });
  });

  it('rejects malformed tokens', () => {
    expect(resolvePersistedAuthToken('invalid-token')).toBeNull();
    expect(resolveAuthTokenState('invalid-token', null)).toEqual({
      persistedToken: null,
      activeToken: null,
    });
  });
});
