/** @type {import('next').NextConfig} */
const DEFAULT_LOCAL_API_URL = 'http://localhost:5000/api';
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

const configuredBackendApiUrl =
  process.env.NEXT_PUBLIC_API_URL || process.env.REACT_APP_API_URL || '';
const backendApiUrl = normalizeBackendApiUrl(
  configuredBackendApiUrl ||
  (process.env.NODE_ENV === 'production' ? '' : DEFAULT_LOCAL_API_URL)
);

if (process.env.NODE_ENV === 'production' && !configuredBackendApiUrl) {
  // Fail safe by disabling rewrites instead of silently shipping against an old backend URL.
  console.warn(
    '[next.config] Missing NEXT_PUBLIC_API_URL or REACT_APP_API_URL. Production API rewrites are disabled until it is configured.'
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
    remotePatterns: [
      {
        protocol: 'https',
        hostname: '**', // Allows all HTTPS domains. For strict production security, replace '**' with your specific image host (e.g., 's3.amazonaws.com').
      },
    ],
  },
  async rewrites() {
    if (!backendApiUrl) {
      return [];
    }

    return [
      {
        source: '/api/:path*',
        destination: `${backendApiUrl.replace(/\/+$/, '')}/:path*`,
      },
    ];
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
  headers: async () => [
    {
      source: '/:path*',
      headers: [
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
  ],
};

module.exports = nextConfig;
