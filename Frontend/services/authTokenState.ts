export const resolvePersistedAuthToken = (
  value: string | null | undefined = null
) => {
  if (!value) {
    return null;
  }

  return String(value).split('.').length === 3 ? value : null;
};

export const resolveAuthTokenState = (
  nextToken: string | null | undefined,
  storedToken: string | null
) => {
  const persistedToken =
    typeof nextToken === 'undefined'
      ? undefined
      : resolvePersistedAuthToken(nextToken);
  const activeToken =
    persistedToken ||
    (typeof nextToken === 'undefined' ? storedToken : null);

  return {
    persistedToken,
    activeToken,
  };
};
