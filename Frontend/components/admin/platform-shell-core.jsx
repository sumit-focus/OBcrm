'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import {
  Bell,
  Building2,
  CreditCard,
  LayoutDashboard,
  Layers3,
  Palette,
  Settings2,
  Sparkles,
} from 'lucide-react';
import ProductAppShell from '@/components/product/AppShell';
import { useAuth } from '@/context/AuthContext';
import {
  getDefaultWorkspacePath,
  getWorkspaceLabel,
  isPlatformUser,
} from '@/apps/shared/routing';
import { superAdminAPI } from '@/services/api';
import { hasPermission, normalizeRoleKey } from '@/services/access';

const NAV_ITEMS = [
  { href: '/platform/dashboard', label: 'Dashboard', icon: LayoutDashboard, description: 'Executive platform visibility' },
  { href: '/platform/tenants', label: 'Tenants', icon: Building2, description: 'Lifecycle and isolation control' },
  { href: '/platform/alerts', label: 'Health', icon: Bell, description: 'System pressure and risk' },
  { href: '/platform/billing', label: 'Billing', icon: CreditCard, description: 'Revenue and collections' },
  { href: '/platform/onboarding', label: 'Onboarding', icon: Sparkles, description: 'Create and launch tenants' },
  { href: '/platform/settings?panel=integrations', label: 'Integrations', icon: Layers3, description: 'Connected services' },
  { href: '/platform/settings?panel=branding', label: 'White Label', icon: Palette, description: 'Brand templates and themes' },
  { href: '/platform/settings', label: 'Settings', icon: Settings2, description: 'Platform controls' },
];

const EMPTY_PLATFORM_META = {
  tenantCount: 0,
  activeCount: 0,
  alertCount: 0,
  onboardingCount: 0,
  recentTenants: [],
};

const buildRouteMeta = (pathname) => {
  if (pathname?.startsWith('/platform/tenants')) {
    return {
      title: 'Tenant management',
      description: 'Control branding, feature access, impersonation, and operational readiness for every workspace.',
    };
  }

  if (pathname?.startsWith('/platform/onboarding')) {
    return {
      title: 'Onboarding',
      description: 'Launch new education consultancies with a polished activation journey and system guardrails.',
    };
  }

  if (pathname?.startsWith('/platform/billing')) {
    return {
      title: 'Billing',
      description: 'Track revenue health, overdue exposure, and subscription pressure across the platform.',
    };
  }

  if (pathname?.startsWith('/platform/alerts')) {
    return {
      title: 'Platform health',
      description: 'Watch for billing risk, onboarding gaps, and tenant health regressions before they spread.',
    };
  }

  if (pathname?.startsWith('/platform/settings')) {
    return {
      title: 'Platform settings',
      description: 'Manage integrations, white-label controls, and operating defaults for global SaaS scale.',
    };
  }

  return {
    title: 'Platform dashboard',
    description: 'Owner-level visibility across tenant growth, system health, activation risk, and commercial performance.',
  };
};

const buildBreadcrumbs = (pathname) => {
  const parts = pathname.split('/').filter(Boolean);
  const breadcrumbs = [{ label: 'Platform', href: '/platform/dashboard' }];
  let runningPath = '';

  parts.forEach((segment, index) => {
    runningPath += `/${segment}`;
    if (segment === 'platform') {
      return;
    }

    breadcrumbs.push({
      label: segment.replace(/-/g, ' ').replace(/\b\w/g, (character) => character.toUpperCase()),
      href: index === parts.length - 1 ? undefined : runningPath,
    });
  });

  return breadcrumbs;
};

export default function PlatformShell({ children }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const router = useRouter();
  const { user, isAuthenticated, isLoading, logout } = useAuth();
  const [search, setSearch] = useState(searchParams?.get('search') || '');
  const [platformMeta, setPlatformMeta] = useState(EMPTY_PLATFORM_META);

  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      router.replace('/login');
    }
  }, [isAuthenticated, isLoading, router]);

  useEffect(() => {
    if (!isLoading && isAuthenticated && !isPlatformUser(user)) {
      router.replace(getDefaultWorkspacePath(user));
    }
  }, [isAuthenticated, isLoading, router, user]);

  useEffect(() => {
    setSearch(searchParams?.get('search') || '');
  }, [searchParams]);

  useEffect(() => {
    let isActive = true;

    if (!isLoading && isAuthenticated && isPlatformUser(user)) {
      superAdminAPI
        .getOverview()
        .then((response) => {
          if (!isActive) {
            return;
          }

          const data = response?.data?.data || {};
          const tenants = Array.isArray(data.tenants) ? data.tenants : [];

          setPlatformMeta({
            tenantCount: data?.kpis?.totalTenants || tenants.length,
            activeCount:
              data?.billingOverview?.activeTenants ||
              tenants.filter((tenant) => tenant.status === 'active').length,
            alertCount:
              (data?.supportTools?.pastDueTenants || 0) +
              (data?.supportTools?.onboardingAlerts || 0),
            onboardingCount: data?.supportTools?.onboardingAlerts || 0,
            recentTenants: tenants.slice(0, 8).map((tenant) => ({
              id: tenant.id,
              name: tenant.name,
            })),
          });
        })
        .catch(() => {
          if (isActive) {
            setPlatformMeta(EMPTY_PLATFORM_META);
          }
        });
    }

    return () => {
      isActive = false;
    };
  }, [isAuthenticated, isLoading, user]);

  const roleKey = normalizeRoleKey(user);
  const canManagePlatform =
    roleKey === 'super_admin' || hasPermission(user, 'platformcontrol', 'manage');

  const navigation = useMemo(() => {
    const visibleItems = NAV_ITEMS.filter((item) =>
      canManagePlatform ? true : !['Onboarding', 'White Label', 'Settings'].includes(item.label)
    ).map((item) => ({
      href: item.href,
      label: item.label,
      icon: item.icon,
      description: item.description,
      active:
        pathname === item.href ||
        pathname?.startsWith(item.href.split('?')[0]),
    }));

    return [
      { label: 'Owner control', items: visibleItems.slice(0, 4) },
      { label: 'Operations', items: visibleItems.slice(4) },
    ];
  }, [canManagePlatform, pathname]);

  const routeMeta = useMemo(() => buildRouteMeta(pathname), [pathname]);
  const breadcrumbs = useMemo(() => buildBreadcrumbs(pathname), [pathname]);
  const userRoleLabel =
    roleKey === 'super_admin'
      ? 'Platform owner'
      : roleKey === 'super_admin_manager'
        ? 'Platform manager'
        : getWorkspaceLabel(user);

  return (
    <ProductAppShell
      brand={{
        name: 'Trust Platform',
        primaryColor: '#113a63',
        secondaryColor: '#0f172a',
        accentColor: '#c49b2a',
      }}
      user={{
        name: user?.name,
        email: user?.email,
        role: userRoleLabel,
      }}
      navigation={navigation}
      breadcrumbs={breadcrumbs}
      search={{
        value: search,
        onChange: setSearch,
        onSubmit: () => {
          router.push(
            search.trim()
              ? `/platform/tenants?search=${encodeURIComponent(search.trim())}`
              : '/platform/tenants'
          );
        },
        placeholder: 'Search tenants, plans, owners, or billing risk',
      }}
      workspaceSwitcher={
        platformMeta.recentTenants.length
          ? {
              label: 'Tenant switch',
              value: '',
              options: [
                { value: '', label: 'Jump to recent tenant' },
                ...platformMeta.recentTenants.map((tenant) => ({
                  value: tenant.id,
                  label: tenant.name,
                })),
              ],
              onChange: (tenantId) => {
                if (tenantId) {
                  router.push(`/platform/tenants/${tenantId}`);
                }
              },
            }
          : undefined
      }
      notifications={{ href: '/platform/alerts', count: platformMeta.alertCount }}
      quickActions={
        <div className="flex flex-wrap gap-2">
          <Link
            href="/platform/onboarding"
            className="inline-flex min-h-[46px] items-center gap-2 rounded-[1.15rem] bg-slate-950 px-4 py-3 text-sm font-semibold text-white transition hover:bg-slate-800"
          >
            <Sparkles className="h-4 w-4" />
            Create tenant
          </Link>
        </div>
      }
      header={
        <section className="rounded-[1.9rem] border border-white/80 bg-white/92 px-6 py-5 shadow-[0_24px_80px_rgba(15,23,42,0.08)]">
          <div className="flex flex-col gap-5 xl:flex-row xl:items-end xl:justify-between">
            <div className="min-w-0">
              <p className="text-[0.68rem] font-semibold uppercase tracking-[0.22em] text-sky-700">
                Global SaaS control layer
              </p>
              <h1 className="mt-2 text-[clamp(1.7rem,1.35rem+0.9vw,2.4rem)] font-semibold tracking-[-0.04em] text-slate-950">
                {routeMeta.title}
              </h1>
              <p className="mt-3 max-w-4xl text-sm leading-6 text-slate-600">
                {routeMeta.description}
              </p>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <div className="rounded-2xl bg-slate-50 px-4 py-3">
                <p className="text-[0.68rem] font-semibold uppercase tracking-[0.18em] text-slate-500">Tenants</p>
                <p className="mt-2 text-2xl font-semibold text-slate-950">{platformMeta.tenantCount}</p>
              </div>
              <div className="rounded-2xl bg-slate-50 px-4 py-3">
                <p className="text-[0.68rem] font-semibold uppercase tracking-[0.18em] text-slate-500">Active</p>
                <p className="mt-2 text-2xl font-semibold text-slate-950">{platformMeta.activeCount}</p>
              </div>
              <div className="rounded-2xl bg-slate-50 px-4 py-3">
                <p className="text-[0.68rem] font-semibold uppercase tracking-[0.18em] text-slate-500">Alerts</p>
                <p className="mt-2 text-2xl font-semibold text-slate-950">{platformMeta.alertCount}</p>
              </div>
              <div className="rounded-2xl bg-slate-50 px-4 py-3">
                <p className="text-[0.68rem] font-semibold uppercase tracking-[0.18em] text-slate-500">Onboarding</p>
                <p className="mt-2 text-2xl font-semibold text-slate-950">{platformMeta.onboardingCount}</p>
              </div>
            </div>
          </div>
        </section>
      }
      footerNote="Tenant isolation, impersonation, subscription controls, and feature governance are centralized here for platform-safe operations."
      workspaceLabel="Platform control"
      storageKey="trust:platform-shell:collapsed"
      onLogout={async () => {
        await logout();
        router.replace('/login');
      }}
    >
      {children}
    </ProductAppShell>
  );
}
