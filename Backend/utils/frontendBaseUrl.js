const trimTrailingSlash = (value = '') => String(value || '').trim().replace(/\/+$/, '');

const getConfiguredFrontendUrl = () => {
  const candidates = [
    process.env.FRONTEND_URL,
    String(process.env.FRONTEND_URLS || '')
      .split(',')
      .map((value) => value.trim())
      .find(Boolean),
    process.env.SOCKET_ORIGIN,
  ];

  return candidates.map(trimTrailingSlash).find(Boolean) || '';
};

const getFrontendBaseUrl = () => {
  const configuredUrl = getConfiguredFrontendUrl();

  if (configuredUrl) {
    return configuredUrl;
  }

  if (String(process.env.NODE_ENV || '').toLowerCase() !== 'production') {
    return 'http://localhost:3000';
  }

  return '';
};

const joinFrontendPath = (path = '') => {
  const normalizedPath = `/${String(path || '').replace(/^\/+/, '')}`;
  const baseUrl = getFrontendBaseUrl();

  return baseUrl ? `${baseUrl}${normalizedPath}` : normalizedPath;
};

module.exports = {
  getFrontendBaseUrl,
  joinFrontendPath,
};
