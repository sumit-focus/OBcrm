'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import {
  BellRing,
  Briefcase,
  Building2,
  CalendarDays,
  Clock3,
  CreditCard,
  FilePlus2,
  FileText,
  Gauge,
  GraduationCap,
  LayoutDashboard,
  Paintbrush2,
  Route,
  Settings2,
  Sparkles,
  UserSquare2,
  Users,
  Workflow,
} from 'lucide-react';
import ProductAppShell from '@/components/product/AppShell';
import type { ProductNavItem, ProductNavSection } from '@/components/product/Sidebar';
import { useAuth } from '@/context/AuthContext';
import { useBranding } from '@/context/BrandingContext';
import { formatRoleLabel } from '@/components/app/shared';
import { getDefaultWorkspacePath, isPlatformUser } from '@/apps/shared/routing';
import { hasFeatureAccess, hasPermission, normalizeRoleKey } from '@/services/access';
import { branchAPI, notificationAPI } from '@/services/api';
import {
  getSelectedBranchId,
  setSelectedBranchId as persistSelectedBranchId,
} from '@/services/workspace';
import ImpersonationBanner from '@/components/tenant/ImpersonationBanner';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import type { ProductBreadcrumb } from '@/components/product/Topbar';

type AppShellProps = {
  title: ReactNode;
  description?: ReactNode;
  children: ReactNode;
  actions?: ReactNode;
};

const TENANT_VISIBLE_ROLES = [
  'admin',
  'tenant_admin',
  'manager',
  'frontdesk',
  'front_desk',
  'counselor',
  'counsellor',
  'follow_up_team',
  'branch_manager',
  'branch_admin',
  'head_office_admin',
  'application_officer',
  'accountant',
];

const LEADERSHIP_ROLES = [
  'admin',
  'tenant_admin',
  'manager',
  'branch_manager',
  'branch_admin',
  'head_office_admin',
];

const NAV_ITEMS = [
  { href: '/tenant/dashboard', label: 'Dashboard', icon: LayoutDashboard, permission: ['dashboards', 'view'], description: 'Role-based command center' },
  { href: '/tenant/leads', label: 'Leads', icon: Users, permission: ['leads', 'view'], description: 'Intake and ownership queue' },
  { href: '/tenant/pipeline', label: 'Pipeline', icon: Route, permission: ['leads', 'view'], description: 'Lead to visa funnel' },
  { href: '/tenant/follow-ups', label: 'Follow-ups', icon: BellRing, permission: ['followups', 'view'], description: 'Calendar and task cadence' },
  { href: '/tenant/reminders', label: 'Reminders', icon: BellRing, permission: ['followups', 'view'], description: 'Alerts and nudges' },
  { href: '/tenant/students', label: 'Students', icon: GraduationCap, permission: ['leads', 'view'], description: 'Converted record base' },
  { href: '/tenant/applications', label: 'Applications', icon: UserSquare2, permission: ['applications', 'view'], description: 'Admissions progress' },
  { href: '/tenant/documents', label: 'Documents', icon: FileText, permission: ['applications', 'view'], description: 'Verification and missing docs' },
  { href: '/tenant/courses', label: 'Courses', icon: GraduationCap, roles: TENANT_VISIBLE_ROLES, description: 'Course and destination fit' },
  { href: '/tenant/calendar', label: 'Calendar', icon: CalendarDays, roles: TENANT_VISIBLE_ROLES, description: 'Meetings and due dates' },
  { href: '/tenant/tasks', label: 'Tasks', icon: Clock3, roles: TENANT_VISIBLE_ROLES, description: 'Daily team actions' },
  {
    href: '/tenant/visa',
    label: 'Visa',
    icon: Paintbrush2,
    roles: ['admin', 'tenant_admin', 'manager', 'counselor', 'counsellor', 'follow_up_team', 'branch_manager', 'branch_admin', 'head_office_admin', 'application_officer'],
    description: 'Application to outcome',
  },
  { href: '/tenant/transfers', label: 'Transfers', icon: Route, permission: ['transfers', 'view'], featureKey: 'transfers', description: 'Cross-branch handoffs' },
  { href: '/tenant/commissions', label: 'Commissions', icon: CreditCard, permission: ['commissions', 'view'], featureKey: 'commissions', description: 'Payout visibility' },
  { href: '/tenant/reports', label: 'Reports', icon: Gauge, permission: ['reports', 'view'], featureKey: 'reports', description: 'Branch and staff insights' },
  { href: '/tenant/highlights', label: 'Highlights', icon: FileText, roles: TENANT_VISIBLE_ROLES, description: 'Executive snapshots' },
  { href: '/tenant/attendance', label: 'Attendance', icon: CalendarDays, roles: TENANT_VISIBLE_ROLES, description: 'Daily presence' },
  { href: '/tenant/leave', label: 'Leave', icon: CalendarDays, roles: TENANT_VISIBLE_ROLES, description: 'Leave approvals' },
  { href: '/tenant/meetings', label: 'Meetings', icon: CalendarDays, roles: TENANT_VISIBLE_ROLES, description: 'Internal schedules' },
  { href: '/tenant/tickets', label: 'Tickets', icon: FileText, roles: TENANT_VISIBLE_ROLES, description: 'Issue management' },
  { href: '/tenant/branches', label: 'Branches', icon: Building2, permission: ['branches', 'view'], description: 'Multi-branch control' },
  { href: '/tenant/users', label: 'Users', icon: Users, permission: ['users', 'view'], description: 'User roster' },
  { href: '/tenant/employees', label: 'Employees', icon: Users, roles: LEADERSHIP_ROLES, description: 'People operations' },
  { href: '/tenant/user-management', label: 'User Management', icon: Users, permission: ['users', 'view'], description: 'Roles and access' },
  { href: '/tenant/automations', label: 'Automations', icon: Workflow, permission: ['automations', 'view'], featureKey: 'automations', description: 'Rule execution' },
  { href: '/tenant/forms', label: 'Forms', icon: Route, permission: ['publicforms', 'view'], featureKey: 'publicForms', description: 'Public capture forms' },
  { href: '/tenant/settings', label: 'Settings', icon: Settings2, permission: ['settings', 'view'], description: 'Tenant preferences' },
  { href: '/tenant/setup', label: 'Setup', icon: Briefcase, roles: LEADERSHIP_ROLES, description: 'Workflow and branding' },
  { href: '/tenant/cash-received', label: 'Cash Received', icon: CreditCard, roles: LEADERSHIP_ROLES, description: 'Collections desk' },
  { href: '/tenant/newsletter-templates', label: 'Newsletter Templates', icon: FileText, roles: LEADERSHIP_ROLES, description: 'Campaign templates' },
];

const PRIMARY_LABELS = new Set([
  'Dashboard',
  'Leads',
  'Pipeline',
  'Follow-ups',
  'Reminders',
  'Students',
  'Applications',
  'Documents',
  'Courses',
  'Calendar',
  'Tasks',
]);

const ADMIN_LABELS = new Set([
  'Branches',
  'Users',
  'Employees',
  'User Management',
  'Automations',
  'Forms',
  'Settings',
  'Setup',
  'Cash Received',
  'Newsletter Templates',
]);

const WORKSPACE_META_CACHE_TTL_MS = 30 * 1000;
const workspaceMetaCache = new Map<string, { branches: any[]; unreadCount: number; expiresAt: number }>();

const getWorkspaceMetaCacheKey = (user: any) =>
  `${user?.id || user?._id || 'anonymous'}:${user?.role || ''}:${user?.updatedAt || ''}`;

function QuickActions({ user, onNavigate }: { user: any; onNavigate: (href: string) => void }) {
  const items = [
    hasPermission(user, 'leads', 'create')
      ? { label: 'Add lead', href: '/tenant/leads/create', icon: FilePlus2 }
      : null,
    hasPermission(user, 'leads', 'assign')
      ? { label: 'Assign counsellor', href: '/tenant/leads', icon: Users }
      : null,
    hasPermission(user, 'followups', 'create')
      ? { label: 'Schedule follow-up', href: '/tenant/follow-ups', icon: BellRing }
      : null,
    hasPermission(user, 'leads', 'edit')
      ? { label: 'Move pipeline', href: '/tenant/pipeline', icon: Route }
      : null,
    hasPermission(user, 'accounting', 'create')
      ? { label: 'Create invoice', href: '/tenant/cash-received', icon: CreditCard }
      : null,
    hasPermission(user, 'documents', 'upload')
      ? { label: 'Upload docs', href: '/tenant/documents', icon: FileText }
      : null,
  ].filter(Boolean) as { label: string; href: string; icon: any }[];

  if (!items.length) {
    return null;
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className="inline-flex min-h-[46px] items-center gap-2 rounded-[1.15rem] bg-slate-950 px-4 py-3 text-sm font-semibold text-white transition hover:bg-slate-800"
        >
          <Sparkles className="h-4 w-4" />
          Quick actions
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60">
        <DropdownMenuLabel>Workflow shortcuts</DropdownMenuLabel>
        <DropdownMenuSeparator />
        {items.map((item) => (
          <DropdownMenuItem key={item.href} onClick={() => onNavigate(item.href)} className="gap-3 py-3">
            <item.icon className="h-4 w-4 text-slate-600" />
            <span>{item.label}</span>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

const buildBreadcrumbs = (pathname: string, navItems: ProductNavItem[]): ProductBreadcrumb[] => {
  const items = pathname.split('/').filter(Boolean);
  const breadcrumbs: ProductBreadcrumb[] = [{ label: 'Tenant', href: '/tenant/dashboard' }];
  let runningPath = '';

  items.forEach((segment, index) => {
    runningPath += `/${segment}`;
    if (segment === 'tenant') {
      return;
    }

    const matched = navItems.find((item) => item.href === runningPath);
    const label = matched?.label ||
      segment
        .replace(/-/g, ' ')
        .replace(/\b\w/g, (character) => character.toUpperCase());

    breadcrumbs.push({
      label,
      href: index === items.length - 1 ? undefined : runningPath,
    });
  });

  return breadcrumbs;
};

export default function AppShell({
  title,
  description = '',
  children,
  actions = null,
}: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { isAuthenticated, isLoading, logout, user } = useAuth();
  const branding = useBranding();
  const [workspaceSearch, setWorkspaceSearch] = useState('');
  const [branches, setBranches] = useState<any[]>([]);
  const [selectedBranchId, setSelectedBranchId] = useState('');
  const [unreadCount, setUnreadCount] = useState(0);

  const brandName = branding?.brandName || user?.company?.name || 'Trust Education CRM';
  const brandPrimary = branding?.primaryColor || '#113a63';
  const brandSecondary = branding?.secondaryColor || '#0f172a';
  const brandAccent = branding?.accentColor || '#c49b2a';
  const brandLogo = branding?.logoUrl || '';

  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      router.replace('/login');
    }
  }, [isAuthenticated, isLoading, router]);

  useEffect(() => {
    if (!isLoading && isAuthenticated && isPlatformUser(user)) {
      router.replace(getDefaultWorkspacePath(user));
    }
  }, [isAuthenticated, isLoading, router, user]);

  useEffect(() => {
    setSelectedBranchId(getSelectedBranchId());
  }, []);

  const navigationItems = useMemo<ProductNavItem[]>(() => {
    const userRole = normalizeRoleKey(user);
    return NAV_ITEMS.filter((item) => {
      if (item.featureKey && !hasFeatureAccess(user, item.featureKey)) {
        return false;
      }
      if (item.permission) {
        return hasPermission(user, item.permission[0], item.permission[1]);
      }
      return item.roles?.includes(userRole) || (user?.role ? item.roles?.includes(user.role) : false);
    }).map((item) => ({
      href: item.href,
      label: item.label,
      icon: item.icon,
      description: item.description,
      active: pathname === item.href || pathname?.startsWith(`${item.href}/`),
      badge: item.label === 'Reminders' && unreadCount ? unreadCount : undefined,
    }));
  }, [pathname, unreadCount, user]);

  const navigation = useMemo<ProductNavSection[]>(() => {
    const primaryItems = navigationItems.filter((item) => PRIMARY_LABELS.has(item.label));
    const adminItems = navigationItems.filter((item) => ADMIN_LABELS.has(item.label));
    const opsItems = navigationItems.filter((item) => !PRIMARY_LABELS.has(item.label) && !ADMIN_LABELS.has(item.label));

    return [
      { label: 'Command center', items: primaryItems },
      { label: 'Operations', items: opsItems },
      { label: 'Administration', items: adminItems },
    ];
  }, [navigationItems]);

  const breadcrumbs = useMemo(() => buildBreadcrumbs(pathname, navigationItems), [navigationItems, pathname]);

  useEffect(() => {
    let active = true;

    const loadWorkspaceMeta = async () => {
      if (!isAuthenticated || !user) {
        return;
      }

      const cacheKey = getWorkspaceMetaCacheKey(user);
      const cachedMeta = workspaceMetaCache.get(cacheKey);
      const canViewBranches = hasPermission(user, 'branches', 'view');
      const canViewNotifications = hasPermission(user, 'notifications', 'view');

      if (cachedMeta && cachedMeta.expiresAt > Date.now()) {
        setBranches(cachedMeta.branches);
        setUnreadCount(cachedMeta.unreadCount);
        return;
      }

      const requests = await Promise.allSettled([
        canViewBranches ? branchAPI.getBranches() : Promise.resolve(null),
        canViewNotifications ? notificationAPI.getNotifications({ summaryOnly: true }) : Promise.resolve(null),
      ]);

      if (!active) {
        return;
      }

      const nextBranches = requests[0].status === 'fulfilled' ? requests[0].value?.data?.data || [] : [];
      const nextUnreadCount = requests[1].status === 'fulfilled' ? requests[1].value?.data?.data?.unreadCount || 0 : 0;

      workspaceMetaCache.set(cacheKey, {
        branches: nextBranches,
        unreadCount: nextUnreadCount,
        expiresAt: Date.now() + WORKSPACE_META_CACHE_TTL_MS,
      });

      setBranches(nextBranches);
      setUnreadCount(nextUnreadCount);
    };

    loadWorkspaceMeta();
    return () => {
      active = false;
    };
  }, [isAuthenticated, user]);

  const handleWorkspaceSearchSubmit = () => {
    const nextSearch = workspaceSearch.trim();
    router.push(nextSearch ? `/tenant/leads?search=${encodeURIComponent(nextSearch)}` : '/tenant/leads');
  };

  const handleWorkspaceSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    handleWorkspaceSearchSubmit();
  };

  const selectedBranchName =
    branches.find((branch) => String(branch?._id || '') === String(selectedBranchId || ''))?.name ||
    'All accessible branches';

  if (isLoading || !isAuthenticated) {
    return (
      <div className="flex min-h-screen items-center justify-center px-4">
        <div className="rounded-[1.6rem] border border-white/80 bg-white/95 px-6 py-4 text-sm font-medium text-slate-600 shadow-[0_24px_80px_rgba(15,23,42,0.08)]">
          Preparing your workspace...
        </div>
      </div>
    );
  }

  return (
    <ProductAppShell
      brand={{
        name: brandName,
        logo: brandLogo,
        primaryColor: brandPrimary,
        secondaryColor: brandSecondary,
        accentColor: brandAccent,
      }}
      user={{
        name: user?.name,
        email: user?.email,
        role: formatRoleLabel(user?.canonicalRole || user?.primaryRoleKey || user?.role),
      }}
      navigation={navigation}
      breadcrumbs={breadcrumbs}
      search={{
        value: workspaceSearch,
        onChange: setWorkspaceSearch,
        onSubmit: handleWorkspaceSearchSubmit,
        placeholder: 'Search leads, students, applications, or staff',
      }}
      workspaceSwitcher={
        branches.length
          ? {
              label: 'Branch',
              value: selectedBranchId,
              options: [
                { value: '', label: 'All accessible branches' },
                ...branches.map((branch) => ({ value: branch._id, label: branch.name })),
              ],
              onChange: (nextBranchId) => {
                setSelectedBranchId(nextBranchId);
                persistSelectedBranchId(nextBranchId);
              },
            }
          : undefined
      }
      notifications={
        hasPermission(user, 'notifications', 'view')
          ? { href: '/tenant/reminders', count: unreadCount }
          : undefined
      }
      quickActions={<QuickActions user={user} onNavigate={(href) => router.push(href)} />}
      header={
        <section className="relative overflow-hidden rounded-[2rem] border border-white/80 bg-[linear-gradient(145deg,rgba(17,58,99,0.06)_0%,rgba(255,255,255,0.95)_32%,rgba(196,155,42,0.08)_100%)] px-5 py-5 shadow-[0_28px_90px_rgba(15,23,42,0.1)] sm:px-6">
          <div className="absolute right-0 top-0 h-40 w-40 rounded-full bg-sky-100/60 blur-3xl" />
          <div className="absolute bottom-0 left-0 h-36 w-36 rounded-full bg-amber-100/50 blur-3xl" />
          <div className="relative flex flex-col gap-5 xl:flex-row xl:items-end xl:justify-between">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex rounded-full px-3 py-1 text-[0.68rem] font-semibold uppercase tracking-[0.22em]" style={{ backgroundColor: `${brandPrimary}14`, color: brandPrimary }}>
                  {brandName}
                </span>
                <span className="inline-flex rounded-full bg-slate-100 px-3 py-1 text-[0.68rem] font-semibold uppercase tracking-[0.18em] text-slate-500">
                  {selectedBranchName}
                </span>
                <span className="inline-flex rounded-full bg-emerald-50 px-3 py-1 text-[0.68rem] font-semibold uppercase tracking-[0.18em] text-emerald-700">
                  Tenant isolated
                </span>
              </div>
              <h1 className="mt-4 text-[clamp(1.85rem,1.35rem+1vw,2.7rem)] font-semibold tracking-[-0.05em] text-slate-950">
                {title}
              </h1>
              {description ? <p className="mt-3 max-w-4xl text-sm leading-6 text-slate-600">{description}</p> : null}
              <div className="mt-4 flex flex-wrap gap-2">
                <span className="inline-flex rounded-full bg-white/90 px-3 py-1 text-xs font-semibold text-slate-600 shadow-sm ring-1 ring-slate-200">
                  Workspace search enabled
                </span>
                <span className="inline-flex rounded-full bg-white/90 px-3 py-1 text-xs font-semibold text-slate-600 shadow-sm ring-1 ring-slate-200">
                  Branch-aware filters active
                </span>
                <span className="inline-flex rounded-full bg-white/90 px-3 py-1 text-xs font-semibold text-slate-600 shadow-sm ring-1 ring-slate-200">
                  {unreadCount} unread alerts
                </span>
              </div>
            </div>
            {actions ? <div className="flex flex-wrap gap-3">{actions}</div> : null}
          </div>
          <form className="sr-only" onSubmit={handleWorkspaceSearch}>
            <button type="submit">Search</button>
          </form>
        </section>
      }
      footerNote="Follow-ups, tasks, pipeline changes, and automation runs remain scoped to the current tenant and selected branch."
      workspaceLabel="Tenant command center"
      storageKey="trust:tenant-shell:collapsed"
      onLogout={async () => {
        await logout();
        router.replace('/login');
      }}
    >
      <ImpersonationBanner />
      {children}
    </ProductAppShell>
  );
}
