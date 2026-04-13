/** @type {import('next').NextConfig} */
const DEFAULT_LOCAL_API_URL = 'http://127.0.0.1:5001/api';
const BROWSER_PROXY_API_PATH = '/backend-api';
const trimTrailingSlash = (value = '') => String(value).replace(/\/+$/, '');
const normalizeBackendApiUrl = (value = '') => {
  const trimmed = trimTrailingSlash(value);

  if (!trimmed) {
    return '';
  }

  try {
    const parsed = new URL(trimmed);
    const normalizedPath = trimTrailingSlash(parsed.pathname || '');

    if (!normalizedPath) {
      parsed.pathname = '/api';
      return trimTrailingSlash(parsed.toString());
    }

    return trimTrailingSlash(parsed.toString());
  } catch (error) {
    return trimmed;
  }
};

const looksLikePlaceholderBackendUrl = (value = '') =>
  /YOUR_BACKEND_SERVICE|your-backend-project|example\.com/i.test(String(value || ''));

const configuredBackendApiUrl =
  process.env.NEXT_PUBLIC_API_URL || process.env.REACT_APP_API_URL || '';
const backendApiUrl = normalizeBackendApiUrl(
  configuredBackendApiUrl ||
  (process.env.NODE_ENV === 'production' ? '' : DEFAULT_LOCAL_API_URL)
);

if (
  process.env.NODE_ENV === 'production' &&
  (!configuredBackendApiUrl || looksLikePlaceholderBackendUrl(configuredBackendApiUrl))
) {
  throw new Error(
    '[next.config] Missing a valid NEXT_PUBLIC_API_URL or REACT_APP_API_URL. Configure a real backend API URL in the deployment environment before building preview or production.'
  );
}

const nextConfig = {
  reactStrictMode: true,
  // Drastically reduces Docker image size by tracing and copying only necessary files
  output: 'standalone',
  // Strips console.log in production but keeps errors/warnings for your Error Boundary
  compiler: {
    removeConsole: process.env.NODE_ENV === 'production' ? {
      exclude: ['error', 'warn'],
    } : false,
  },
  // Optimizes barrel files to ensure tree-shaking is incredibly efficient
  experimental: {
    optimizePackageImports: ['lucide-react'],
  },
  env: {
    NEXT_PUBLIC_API_URL: backendApiUrl,
    REACT_APP_API_URL: backendApiUrl,
    NEXT_PUBLIC_APP_NAME:
      process.env.NEXT_PUBLIC_APP_NAME || 'Trust Education CRM',
  },
  images: {
    // ✅ SECURITY FIX: Lock down image sources to prevent loading from malicious domains.
    // The backend URL is derived to ensure we only load assets from our own trusted API.
    remotePatterns: [
      {
        protocol: 'https',
        // Ensure the hostname is derived from the actual backend API URL.
        // This prevents arbitrary image loading from untrusted sources.
        hostname: new URL(backendApiUrl).hostname,
      },
    ],
  },
  async rewrites() {
    // The proxy rewrite was only for local development and has been disabled.
    // The frontend now calls the backend API directly using the full URL
    // provided by NEXT_PUBLIC_API_URL. This is the standard and recommended
    // approach for Vercel deployments.
    return [];
  },
  async redirects() {
    return [
      {
        source: '/admin',
        destination: '/platform/dashboard',
        permanent: false,
      },
      {
        source: '/admin/leads',
        destination: '/tenant/leads',
        permanent: false,
      },
      {
        source: '/admin/leads/:path*',
        destination: '/tenant/leads/:path*',
        permanent: false,
      },
      {
        source: '/admin/followups',
        destination: '/tenant/follow-ups',
        permanent: false,
      },
      {
        source: '/admin/follow-ups',
        destination: '/tenant/follow-ups',
        permanent: false,
      },
      {
        source: '/admin/students',
        destination: '/tenant/students',
        permanent: false,
      },
      {
        source: '/admin/applications',
        destination: '/tenant/applications',
        permanent: false,
      },
      {
        source: '/admin/applications/lookup',
        destination: '/tenant/applications/lookup',
        permanent: false,
      },
      {
        source: '/admin/branches',
        destination: '/tenant/branches',
        permanent: false,
      },
      {
        source: '/admin/reports',
        destination: '/tenant/reports',
        permanent: false,
      },
      {
        source: '/admin/settings',
        destination: '/tenant/settings',
        permanent: false,
      },
      {
        source: '/admin/users',
        destination: '/tenant/users',
        permanent: false,
      },
      {
        source: '/admin/transfers',
        destination: '/tenant/transfers',
        permanent: false,
      },
      {
        source: '/admin/overview',
        destination: '/platform/dashboard',
        permanent: false,
      },
      {
        source: '/admin/tenants',
        destination: '/platform/tenants',
        permanent: false,
      },
      {
        source: '/admin/tenants/:path*',
        destination: '/platform/tenants/:path*',
        permanent: false,
      },
      {
        source: '/admin/onboarding',
        destination: '/platform/onboarding',
        permanent: false,
      },
      {
        source: '/admin/templates',
        destination: '/platform/settings',
        permanent: false,
      },
      {
        source: '/superadmin',
        destination: '/platform/dashboard',
        permanent: false,
      },
      {
        source: '/superadmin/tenants',
        destination: '/platform/tenants',
        permanent: false,
      },
      {
        source: '/superadmin/tenants/:path*',
        destination: '/platform/tenants/:path*',
        permanent: false,
      },
      {
        source: '/superadmin/onboarding',
        destination: '/platform/onboarding',
        permanent: false,
      },
      {
        source: '/superadmin/billing',
        destination: '/platform/billing',
        permanent: false,
      },
      {
        source: '/superadmin/users',
        destination: '/platform/settings?panel=team',
        permanent: false,
      },
      {
        source: '/superadmin/roles',
        destination: '/platform/settings?panel=roles',
        permanent: false,
      },
      {
        source: '/superadmin/settings',
        destination: '/platform/settings',
        permanent: false,
      },
      {
        source: '/superadmin/:path*',
        destination: '/platform/dashboard',
        permanent: false,
      },
      {
        source: '/super-admin',
        destination: '/platform/dashboard',
        permanent: false,
      },
      {
        source: '/super-admin/tenants',
        destination: '/platform/tenants',
        permanent: false,
      },
      {
        source: '/super-admin/tenants/:path*',
        destination: '/platform/tenants/:path*',
        permanent: false,
      },
      {
        source: '/super-admin/onboarding',
        destination: '/platform/onboarding',
        permanent: false,
      },
      {
        source: '/super-admin/billing',
        destination: '/platform/billing',
        permanent: false,
      },
      {
        source: '/super-admin/users',
        destination: '/platform/settings?panel=team',
        permanent: false,
      },
      {
        source: '/super-admin/roles',
        destination: '/platform/settings?panel=roles',
        permanent: false,
      },
      {
        source: '/super-admin/settings',
        destination: '/platform/settings',
        permanent: false,
      },
      {
        source: '/super-admin/:path*',
        destination: '/platform/dashboard',
        permanent: false,
      },
      {
        source: '/owner',
        destination: '/platform/dashboard',
        permanent: false,
      },
      {
        source: '/owner/tenants',
        destination: '/platform/tenants',
        permanent: false,
      },
      {
        source: '/owner/onboarding',
        destination: '/platform/onboarding',
        permanent: false,
      },
      {
        source: '/owner/billing',
        destination: '/platform/billing',
        permanent: false,
      },
      {
        source: '/owner/settings',
        destination: '/platform/settings',
        permanent: false,
      },
      {
        source: '/owner/roles',
        destination: '/platform/settings?panel=roles',
        permanent: false,
      },
      {
        source: '/owner/:path*',
        destination: '/platform/dashboard',
        permanent: false,
      },
      {
        source: '/dashboard',
        destination: '/tenant/dashboard',
        permanent: false,
      },
      {
        source: '/leads/:path*',
        destination: '/tenant/leads/:path*',
        permanent: false,
      },
      {
        source: '/follow-ups',
        destination: '/tenant/follow-ups',
        permanent: false,
      },
      {
        source: '/students',
        destination: '/tenant/students',
        permanent: false,
      },
      {
        source: '/students/:path*',
        destination: '/tenant/students/:path*',
        permanent: false,
      },
      {
        source: '/applications',
        destination: '/tenant/applications',
        permanent: false,
      },
      {
        source: '/applications/lookup',
        destination: '/tenant/applications/lookup',
        permanent: false,
      },
      {
        source: '/visa',
        destination: '/tenant/visa',
        permanent: false,
      },
      {
        source: '/transfers',
        destination: '/tenant/transfers',
        permanent: false,
      },
      {
        source: '/commissions',
        destination: '/tenant/commissions',
        permanent: false,
      },
      {
        source: '/reports',
        destination: '/tenant/reports',
        permanent: false,
      },
      {
        source: '/organization',
        destination: '/tenant/settings',
        permanent: false,
      },
      {
        source: '/invoices',
        destination: '/tenant/cash-received',
        permanent: false,
      },
      {
        source: '/automations',
        destination: '/tenant/automations',
        permanent: false,
      },
      {
        source: '/public-forms',
        destination: '/tenant/forms',
        permanent: false,
      },
      {
        source: '/staff',
        destination: '/tenant/dashboard',
        permanent: false,
      },
      {
        source: '/staff/:path*',
        destination: '/tenant/dashboard',
        permanent: false,
      },
    ];
  },
  headers: async () => {
    const backendOrigin = backendApiUrl ? new URL(backendApiUrl).origin : '';
    const backendHost = backendApiUrl ? new URL(backendApiUrl).hostname : '';
    const backendSocketOrigin = backendApiUrl
      ? `${new URL(backendApiUrl).protocol === 'https:' ? 'wss:' : 'ws:'}//${new URL(backendApiUrl).host}`
      : '';

    const scriptSrc =
      process.env.NODE_ENV === 'production'
        ? "script-src 'self' 'unsafe-inline'"
        : "script-src 'self' 'unsafe-eval' 'unsafe-inline'";

    const styleSrc =
      process.env.NODE_ENV === 'production'
        ? "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com"
        : "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com";

    const connectSrc = [
      "connect-src 'self'",
      backendOrigin,
      backendSocketOrigin,
    ]
      .filter(Boolean)
      .join(' ');

    const imgSrc = [
      "img-src 'self' data:",
      backendOrigin,
      backendHost ? `https://${backendHost}` : '',
    ]
      .filter(Boolean)
      .join(' ');

    const fontSrc = "font-src 'self' https://fonts.gstatic.com";

    return [
      {
        source: '/:path*',
        headers: [
          {
            key: 'Content-Security-Policy',
            value: [
              "default-src 'self'",
              fontSrc,
              imgSrc,
              scriptSrc,
              styleSrc,
              connectSrc,
              "frame-src 'none'",
            ].join('; '),
          },
          {
            key: 'Strict-Transport-Security',
            value: 'max-age=63072000; includeSubDomains; preload',
          },
          {
            key: 'X-Content-Type-Options',
            value: 'nosniff',
          },
          {
            key: 'X-Frame-Options',
            value: 'DENY',
          },
          {
            key: 'X-XSS-Protection',
            value: '1; mode=block',
          },
        ],
      },
    ];
  },
};

module.exports = nextConfig;
