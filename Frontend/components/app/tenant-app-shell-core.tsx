'use client';

import Link from 'next/link';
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
  LogOut,
  Menu,
  Paintbrush2,
  Route,
  Search,
  Settings2,
  Sparkles,
  UserSquare2,
  Users,
  Workflow,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import { useAuth } from '@/context/AuthContext';
import { useBranding } from '@/context/BrandingContext';
import { cn } from '@/lib/utils';
import { formatRoleLabel, getInitials } from '@/components/app/shared';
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
  { href: '/tenant/dashboard', label: 'Dashboard', icon: LayoutDashboard, permission: ['dashboards', 'view'] },
  { href: '/tenant/leads', label: 'Leads', icon: Users, permission: ['leads', 'view'] },
  { href: '/tenant/pipeline', label: 'Pipeline', icon: Route, permission: ['leads', 'view'] },
  { href: '/tenant/follow-ups', label: 'Follow-ups', icon: BellRing, permission: ['followups', 'view'] },
  { href: '/tenant/reminders', label: 'Reminders', icon: BellRing, permission: ['followups', 'view'] },
  { href: '/tenant/students', label: 'Students', icon: GraduationCap, permission: ['leads', 'view'] },
  { href: '/tenant/applications', label: 'Applications', icon: UserSquare2, permission: ['applications', 'view'] },
  { href: '/tenant/courses', label: 'Courses', icon: GraduationCap, roles: TENANT_VISIBLE_ROLES },
  { href: '/tenant/calendar', label: 'Calendar', icon: CalendarDays, roles: TENANT_VISIBLE_ROLES },
  { href: '/tenant/tasks', label: 'Tasks', icon: Clock3, roles: TENANT_VISIBLE_ROLES },
  {
    href: '/tenant/visa',
    label: 'Visa',
    icon: Paintbrush2,
    roles: ['admin', 'tenant_admin', 'manager', 'counselor', 'counsellor', 'follow_up_team', 'branch_manager', 'branch_admin', 'head_office_admin', 'application_officer'],
  },
  { href: '/tenant/transfers', label: 'Transfers', icon: Route, permission: ['transfers', 'view'], featureKey: 'transfers' },
  { href: '/tenant/commissions', label: 'Commissions', icon: CreditCard, permission: ['commissions', 'view'], featureKey: 'commissions' },
  { href: '/tenant/reports', label: 'Reports', icon: Gauge, permission: ['reports', 'view'], featureKey: 'reports' },
  { href: '/tenant/highlights', label: 'Highlights', icon: FileText, roles: TENANT_VISIBLE_ROLES },
  { href: '/tenant/attendance', label: 'Attendance', icon: CalendarDays, roles: TENANT_VISIBLE_ROLES },
  { href: '/tenant/leave', label: 'Leave', icon: CalendarDays, roles: TENANT_VISIBLE_ROLES },
  { href: '/tenant/meetings', label: 'Meetings', icon: CalendarDays, roles: TENANT_VISIBLE_ROLES },
  { href: '/tenant/tickets', label: 'Tickets', icon: FileText, roles: TENANT_VISIBLE_ROLES },
  { href: '/tenant/branches', label: 'Branches', icon: Building2, permission: ['branches', 'view'] },
  { href: '/tenant/users', label: 'Users', icon: Users, permission: ['users', 'view'] },
  { href: '/tenant/employees', label: 'Employees', icon: Users, roles: LEADERSHIP_ROLES },
  { href: '/tenant/user-management', label: 'User Management', icon: Users, permission: ['users', 'view'] },
  { href: '/tenant/automations', label: 'Automations', icon: Workflow, permission: ['automations', 'view'], featureKey: 'automations' },
  { href: '/tenant/forms', label: 'Forms', icon: Route, permission: ['publicforms', 'view'], featureKey: 'publicForms' },
  { href: '/tenant/settings', label: 'Settings', icon: Settings2, permission: ['settings', 'view'] },
  { href: '/tenant/setup', label: 'Setup', icon: Briefcase, roles: LEADERSHIP_ROLES },
  { href: '/tenant/cash-received', label: 'Cash Received', icon: CreditCard, roles: LEADERSHIP_ROLES },
  { href: '/tenant/newsletter-templates', label: 'Newsletter Templates', icon: FileText, roles: LEADERSHIP_ROLES },
];

const PRIMARY_LABELS = new Set([
  'Dashboard',
  'Leads',
  'Pipeline',
  'Follow-ups',
  'Reminders',
  'Students',
  'Applications',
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

const withAlpha = (hex: string | undefined, alpha: string) =>
  /^#([0-9a-f]{6})$/i.test(hex || '') ? `${hex}${alpha}` : hex || '';

const WORKSPACE_META_CACHE_TTL_MS = 30 * 1000;
const workspaceMetaCache = new Map<string, { branches: any[]; unreadCount: number; expiresAt: number }>();

const getWorkspaceMetaCacheKey = (user: any) =>
  `${user?.id || user?._id || 'anonymous'}:${user?.role || ''}:${user?.updatedAt || ''}`;

function QuickActions({ user, onNavigate }: { user: any; onNavigate: (href: string) => void }) {
  const items = [
    hasPermission(user, 'leads', 'create') ? { label: 'Add Lead', href: '/tenant/leads/create', icon: FilePlus2 } : null,
    hasPermission(user, 'followups', 'create') ? { label: 'Add Follow-up', href: '/tenant/follow-ups', icon: BellRing } : null,
    hasPermission(user, 'leads', 'convert') ? { label: 'Add Student', href: '/tenant/students', icon: GraduationCap } : null,
    hasPermission(user, 'tasks', 'create') ? { label: 'Create Task', href: '/tenant/tasks', icon: Clock3 } : null,
    hasPermission(user, 'dashboards', 'view') ? { label: 'Open Calendar', href: '/tenant/calendar', icon: CalendarDays } : null,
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
          Quick Actions
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60">
        <DropdownMenuLabel>Workspace shortcuts</DropdownMenuLabel>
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
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const brandName = branding?.brandName || user?.company?.name || 'Trust Education CRM';
  const brandPrimary = branding?.primaryColor || '#0f766e';
  const brandSecondary = branding?.secondaryColor || user?.company?.settings?.secondaryColor || '#0f172a';
  const brandAccent = branding?.accentColor || user?.company?.settings?.accentColor || '#7dd3fc';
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

  useEffect(() => {
    setSidebarOpen(false);
  }, [pathname]);

  const navigationItems = useMemo(() => {
    const userRole = normalizeRoleKey(user);
    return NAV_ITEMS.filter((item) => {
      if (item.featureKey && !hasFeatureAccess(user, item.featureKey)) {
        return false;
      }
      if (item.permission) {
        return hasPermission(user, item.permission[0], item.permission[1]);
      }
      return item.roles?.includes(userRole) || (user?.role ? item.roles?.includes(user.role) : false);
    });
  }, [user]);

  const primaryItems = navigationItems.filter((item) => PRIMARY_LABELS.has(item.label));
  const adminItems = navigationItems.filter((item) => ADMIN_LABELS.has(item.label));
  const opsItems = navigationItems.filter((item) => !PRIMARY_LABELS.has(item.label) && !ADMIN_LABELS.has(item.label));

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

  const handleWorkspaceSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const nextSearch = workspaceSearch.trim();
    router.push(nextSearch ? `/tenant/leads?search=${encodeURIComponent(nextSearch)}` : '/tenant/leads');
  };

  const selectedBranchName =
    branches.find((branch) => String(branch?._id || '') === String(selectedBranchId || ''))?.name ||
    'All accessible branches';

  const sidebarSection = (label: string, items: any[]) => {
    if (!items.length) return null;
    return (
      <div>
        <p className="px-2 text-[0.68rem] font-semibold uppercase tracking-[0.22em] text-slate-300">{label}</p>
        <div className="mt-2 space-y-1.5">
          {items.map((item) => {
            const isActive = pathname === item.href || pathname?.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  'flex items-center gap-3 rounded-[1.1rem] px-3.5 py-3 text-sm font-medium transition',
                  isActive ? 'bg-white text-slate-950 shadow-[0_20px_44px_rgba(15,23,42,0.18)]' : 'text-slate-200 hover:bg-white/10 hover:text-white'
                )}
              >
                <item.icon className="h-4 w-4 flex-shrink-0" />
                <span className="truncate">{item.label}</span>
              </Link>
            );
          })}
        </div>
      </div>
    );
  };

  const sidebarContent = (
    <div
      className="flex h-full flex-col overflow-hidden rounded-[2rem] border border-white/10 text-slate-100 shadow-[0_36px_110px_rgba(15,23,42,0.34)]"
      style={{ background: `linear-gradient(180deg, ${brandSecondary} 0%, ${brandPrimary} 58%, ${brandSecondary} 100%)` }}
    >
      <div className="flex h-full flex-col gap-6 overflow-y-auto px-4 py-5 sm:px-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center overflow-hidden rounded-[1.1rem] border border-white/10 bg-white/10 text-white">
{brandLogo ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  alt={`${brandName} logo`}
                  className="h-full w-full object-cover"
                  src={brandLogo}
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center text-white">
                  <LayoutDashboard className="h-5 w-5" />
                </div>
              )}
              <p className="text-xs font-semibold text-white/80 mt-1">Powered by Trust</p>
            </div>
            <div className="min-w-0">
 <p className="truncate text-[0.68rem] font-semibold uppercase tracking-[0.25em]" style={{ color: withAlpha(brandAccent, 'f0') }}>
                Trust Tenant Console
              </p>
              <h1 className="truncate text-lg font-semibold text-white">{brandName}</h1>
            </div>
          </div>
          <button type="button" onClick={() => setSidebarOpen(false)} className="inline-flex h-11 w-11 items-center justify-center rounded-2xl border border-white/10 bg-white/5 lg:hidden">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="rounded-[1.7rem] border border-white/10 bg-white/8 p-4 backdrop-blur">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center overflow-hidden rounded-[1rem] bg-white/12 text-sm font-semibold text-white">
              {brandLogo ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  alt={`${brandName} logo`}
                  className="h-full w-full object-cover"
                  src={brandLogo}
                />
              ) : (
                getInitials(user?.name)
              )}
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-white">{user?.name}</p>
              <p className="truncate text-xs text-slate-300">{user?.email}</p>
            </div>
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <span className="inline-flex rounded-full px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.18em]" style={{ backgroundColor: withAlpha(brandAccent, '22'), color: brandAccent }}>
              {formatRoleLabel(user?.canonicalRole || user?.primaryRoleKey || user?.role)}
            </span>
            <span className="inline-flex rounded-full bg-emerald-400/12 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-emerald-200">
              Tenant isolated
            </span>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-[1.45rem] border border-white/10 bg-white/7 px-4 py-3">
            <p className="text-[0.68rem] font-semibold uppercase tracking-[0.18em] text-slate-300">Scope</p>
            <p className="mt-2 text-sm font-semibold text-white">{selectedBranchId ? 'Branch' : 'Tenant'}</p>
          </div>
          <div className="rounded-[1.45rem] border border-white/10 bg-white/7 px-4 py-3">
            <p className="text-[0.68rem] font-semibold uppercase tracking-[0.18em] text-slate-300">Alerts</p>
            <p className="mt-2 text-sm font-semibold text-white">{unreadCount || 0} unread</p>
          </div>
        </div>

        <nav className="space-y-5" aria-label="Tenant navigation">
          {sidebarSection('Command Center', primaryItems)}
          {sidebarSection('Operations', opsItems)}
          {sidebarSection('Administration', adminItems)}
        </nav>

        <div className="rounded-[1.6rem] border border-white/10 px-4 py-4 text-sm text-slate-300" style={{ background: `linear-gradient(135deg, ${withAlpha(brandAccent, '1f')} 0%, rgba(255,255,255,0.06) 100%)` }}>
          Follow-ups, tasks, applications, and staff workflows stay scoped to the tenant and the selected branch filter.
        </div>

        <button type="button" onClick={logout} className="mt-auto inline-flex w-full items-center justify-center gap-2 rounded-[1.15rem] border border-white/10 bg-white/8 px-4 py-3 text-sm font-semibold text-white transition hover:bg-white/12">
          <LogOut className="h-4 w-4" />
          Logout
        </button>
      </div>
    </div>
  );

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
    <div className="min-h-screen bg-[radial-gradient(circle_at_top_left,rgba(20,184,166,0.08),transparent_22%),radial-gradient(circle_at_top_right,rgba(14,165,233,0.08),transparent_20%),linear-gradient(180deg,#f8fbff_0%,#eef5fb_100%)] text-slate-900">
      <div className="mx-auto flex max-w-[1820px] gap-4 px-3 py-3 sm:px-4 xl:px-6">
        <div className={cn('fixed inset-0 z-40 lg:hidden', sidebarOpen ? 'pointer-events-auto' : 'pointer-events-none')}>
          <div className={cn('absolute inset-0 bg-slate-950/40 backdrop-blur-sm transition-opacity', sidebarOpen ? 'opacity-100' : 'opacity-0')} onClick={() => setSidebarOpen(false)} />
          <div className={cn('absolute inset-y-3 left-3 w-[min(320px,calc(100vw-1.5rem))] transition-transform duration-300', sidebarOpen ? 'translate-x-0' : '-translate-x-[110%]')}>
            {sidebarContent}
          </div>
        </div>

        <aside className="hidden w-[310px] flex-shrink-0 lg:block">{sidebarContent}</aside>

        <main className="min-w-0 flex-1">
          <div className="sticky top-3 z-30 space-y-4">
            <div className="rounded-[1.8rem] border border-white/80 bg-white/88 px-4 py-4 shadow-[0_28px_90px_rgba(15,23,42,0.1)] backdrop-blur-xl sm:px-5">
              <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
                <div className="flex items-center gap-3">
                  <button type="button" onClick={() => setSidebarOpen(true)} className="inline-flex h-11 w-11 items-center justify-center rounded-2xl border border-slate-200 bg-white text-slate-700 transition hover:bg-slate-50 lg:hidden">
                    <Menu className="h-4 w-4" />
                  </button>
                  <form className="flex min-w-0 flex-1 items-center gap-3 rounded-[1.2rem] border border-slate-200 bg-slate-50/90 px-4 py-3 shadow-sm xl:min-w-[420px]" onSubmit={handleWorkspaceSearch}>
                    <Search className="h-4 w-4 flex-shrink-0 text-slate-400" />
                    <input
                      className="w-full bg-transparent text-sm text-slate-900 outline-none placeholder:text-slate-400"
                      placeholder="Search leads, students, emails, phones, or applications"
                      value={workspaceSearch}
                      onChange={(event) => setWorkspaceSearch(event.target.value)}
                    />
                  </form>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {branches.length ? (
                    <label className="flex min-h-[46px] items-center gap-2 rounded-[1.15rem] border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 shadow-sm">
                      <Building2 className="h-4 w-4 text-slate-400" />
                      <select
                        className="min-w-[180px] bg-transparent outline-none"
                        value={selectedBranchId}
                        onChange={(event) => {
                          const nextBranchId = event.target.value;
                          setSelectedBranchId(nextBranchId);
                          persistSelectedBranchId(nextBranchId);
                        }}
                      >
                        <option value="">All accessible branches</option>
                        {branches.map((branch) => (
                          <option key={branch._id} value={branch._id}>
                            {branch.name}
                          </option>
                        ))}
                      </select>
                    </label>
                  ) : null}

                  <QuickActions user={user} onNavigate={(href) => router.push(href)} />

                  {hasPermission(user, 'notifications', 'view') ? (
                    <Link href="/tenant/reminders" className="relative inline-flex h-[46px] w-[46px] items-center justify-center rounded-[1.15rem] border border-slate-200 bg-white text-slate-700 shadow-sm transition hover:bg-slate-50">
                      <BellRing className="h-4 w-4" />
                      {unreadCount ? <span className="absolute right-1.5 top-1.5 inline-flex min-h-[18px] min-w-[18px] items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-semibold text-white">{unreadCount}</span> : null}
                    </Link>
                  ) : null}

                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <button type="button" className="flex items-center gap-3 rounded-[1.2rem] border border-slate-200 bg-white px-3 py-2 shadow-sm transition hover:bg-slate-50">
                        <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-slate-950 text-sm font-semibold text-white">
                          {getInitials(user?.name)}
                        </div>
                        <div className="hidden min-w-0 text-left sm:block">
                          <p className="truncate text-sm font-semibold text-slate-950">{user?.name}</p>
                          <p className="truncate text-xs text-slate-500">{formatRoleLabel(user?.canonicalRole || user?.primaryRoleKey || user?.role)}</p>
                        </div>
                      </button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-60">
                      <DropdownMenuLabel>{user?.email}</DropdownMenuLabel>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem onClick={() => router.push('/tenant/dashboard')}>Dashboard</DropdownMenuItem>
                      <DropdownMenuItem onClick={() => router.push('/tenant/settings')}>Settings</DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem onClick={() => { logout(); router.replace('/login'); }}>Logout</DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              </div>
            </div>

            <section className="relative overflow-hidden rounded-[2rem] border border-white/80 bg-[linear-gradient(145deg,rgba(15,23,42,0.03)_0%,rgba(255,255,255,0.95)_30%,rgba(20,184,166,0.08)_100%)] px-5 py-5 shadow-[0_28px_90px_rgba(15,23,42,0.1)] sm:px-6">
              <div className="absolute right-0 top-0 h-36 w-36 rounded-full bg-sky-100/60 blur-3xl" />
              <div className="absolute bottom-0 left-0 h-32 w-32 rounded-full bg-teal-100/60 blur-3xl" />
              <div className="relative flex flex-col gap-5 xl:flex-row xl:items-end xl:justify-between">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex rounded-full px-3 py-1 text-[0.68rem] font-semibold uppercase tracking-[0.22em]" style={{ backgroundColor: withAlpha(brandPrimary, '14'), color: brandPrimary }}>
                      {brandName}
                    </span>
                    <span className="inline-flex rounded-full bg-slate-100 px-3 py-1 text-[0.68rem] font-semibold uppercase tracking-[0.18em] text-slate-500">
                      {selectedBranchName}
                    </span>
                    <span className="inline-flex rounded-full bg-emerald-50 px-3 py-1 text-[0.68rem] font-semibold uppercase tracking-[0.18em] text-emerald-700">
                      Premium workspace
                    </span>
                  </div>
                  {brandLogo ? (
                    <div className="mt-4 inline-flex items-center gap-3 rounded-full border border-white/70 bg-white/90 px-4 py-2 shadow-sm">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        alt={`${brandName} logo`}
                        className="h-10 w-10 rounded-full border border-slate-200 object-cover"
                        src={brandLogo}
                      />
                      <div className="min-w-0 text-left">
                        <p className="truncate text-sm font-semibold text-slate-950">{brandName}</p>
                        <p className="truncate text-xs uppercase tracking-[0.18em] text-slate-500">
                          Tenant branding live
                        </p>
                      </div>
                    </div>
                  ) : null}
                  <h1 className="mt-4 text-[clamp(1.85rem,1.35rem+1vw,2.7rem)] font-semibold tracking-[-0.05em] text-slate-950">{title}</h1>
                  {description ? <p className="mt-3 max-w-4xl text-sm leading-6 text-slate-600">{description}</p> : null}
                  <div className="mt-4 flex flex-wrap gap-2">
                    <span className="inline-flex rounded-full bg-white/90 px-3 py-1 text-xs font-semibold text-slate-600 shadow-sm ring-1 ring-slate-200">Workspace search enabled</span>
                    <span className="inline-flex rounded-full bg-white/90 px-3 py-1 text-xs font-semibold text-slate-600 shadow-sm ring-1 ring-slate-200">Branch-aware filters active</span>
                    <span className="inline-flex rounded-full bg-white/90 px-3 py-1 text-xs font-semibold text-slate-600 shadow-sm ring-1 ring-slate-200">{unreadCount} unread alerts</span>
                  </div>
                </div>
                {actions ? <div className="flex flex-wrap gap-3">{actions}</div> : null}
              </div>
            </section>
          </div>

          <div className="space-y-6 pt-5">
            <ImpersonationBanner />
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
