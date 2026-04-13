const normalizeOrigin = (value = '') => String(value || '').trim().replace(/\/+$/, '');
const normalizeNodeEnv = (value = process.env.NODE_ENV || 'development') =>
  String(value || 'development').trim().toLowerCase();

const DEFAULT_PRODUCTION_ORIGINS = ['https://obcrms-frontend.vercel.app'];
const DEFAULT_LOCAL_ORIGINS = [
  'http://localhost:3000',
  'http://localhost:5173',
  'http://localhost:5000',
  'http://127.0.0.1:3000',
  'http://127.0.0.1:5173',
  'http://127.0.0.1:5000',
];

const buildConfiguredOrigins = (env = process.env) =>
  [
    env.FRONTEND_URL,
    ...(String(env.FRONTEND_URLS || '')
      .split(',')
      .map((value) => value.trim())),
    env.SOCKET_ORIGIN,
  ]
    .map(normalizeOrigin)
    .filter(Boolean);

const buildOriginList = ({
  env = process.env,
  nodeEnv = process.env.NODE_ENV || 'development',
} = {}) => {
  const normalizedNodeEnv = normalizeNodeEnv(nodeEnv);
  const configuredOrigins = buildConfiguredOrigins(env);
  const defaultOrigins =
    normalizedNodeEnv === 'production'
      ? DEFAULT_PRODUCTION_ORIGINS
      : [...DEFAULT_PRODUCTION_ORIGINS, ...DEFAULT_LOCAL_ORIGINS];

  return [...new Set([...configuredOrigins, ...defaultOrigins])];
};

const isOriginAllowed = (origin, allowedOrigins = buildOriginList()) => {
  if (!origin) {
    return true;
  }

  const normalizedOrigin = normalizeOrigin(origin);
  if (!normalizedOrigin) {
    return false;
  }

  return allowedOrigins.some(
    (allowedOrigin) => normalizeOrigin(allowedOrigin) === normalizedOrigin
  );
};

module.exports = {
  DEFAULT_LOCAL_ORIGINS,
  DEFAULT_PRODUCTION_ORIGINS,
  buildConfiguredOrigins,
  buildOriginList,
  isOriginAllowed,
  normalizeNodeEnv,
  normalizeOrigin,
};
