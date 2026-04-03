'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import { startTransition, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ComponentType, ReactNode } from 'react';
import {
  BellRing,
  CalendarDays,
  Clock3,
  FileText,
  Filter,
  GraduationCap,
  MapPin,
  PhoneCall,
  RefreshCw,
  RotateCcw,
  Search,
  Users,
} from 'lucide-react';
import {
  EmptyState,
  ErrorState,
  LoadingState,
  StatusPill,
  formatDateTime,
  formatRoleLabel,
  getInitials,
} from '@/components/app/shared';
import {
  TenantWorkspaceFallback,
  useTenantWorkspaceAccess,
} from '@/components/tenant/TenantWorkspaceGate';
import {
  applicationAPI,
  authAPI,
  dashboardAPI,
  leadAPI,
  notificationAPI,
  taskAPI,
} from '@/services/api';
import { getApiErrorMessage } from '@/services/apiUtils';
import { hasPermission } from '@/services/access';
import {
  getSelectedBranchId,
  WORKSPACE_BRANCH_EVENT,
} from '@/services/workspace';
import {
  dashboardAnniversaries,
  dashboardBirthdays,
  dashboardHighlights,
  dashboardTasks,
} from './dashboardMockData';

const TenantCalendarPanel = dynamic(() => import('./TenantCalendarPanel'), {
  loading: () => (
    <section className="rounded-[1.75rem] border border-slate-200 bg-white p-5 text-sm text-slate-500 shadow-sm">
      Loading calendar panel...
    </section>
  ),
});

const EMPTY_DATA = {
  stats: {},
  counts: {},
  dueFollowUps: { overdue: [], dueToday: [], upcoming: [], pending: [] },
  applications: [],
  users: [],
  notifications: [],
  tasks: [],
};

const STAY_TABS = [
  { key: 'scheduled_followup', label: 'Scheduled Followup' },
  { key: 'expected_offer', label: 'Expected Offer' },
  { key: 'issued_offer', label: 'Issued Offer' },
  { key: 'application', label: 'Application' },
  { key: 'visa_lodgement', label: 'Visa Lodgement' },
];

const MOCK_QUEUE_ROWS = [
  {
    id: 'mock-1',
    name: 'Pemba Dorjee Sherpa',
    meta: '9816353093',
    dateValue: '2026-03-29T12:23:00.000Z',
    assignedTo: 'Kanchan Poudyal',
    status: 'due_today',
    href: '/tenant/follow-ups',
  },
  {
    id: 'mock-2',
    name: 'Pinpa Lama Tamang',
    meta: '9808510681',
    dateValue: '2026-03-29T14:02:00.000Z',
    assignedTo: 'Kanchan Poudyal',
    status: 'pending',
    href: '/tenant/follow-ups',
  },
  {
    id: 'mock-3',
    name: 'Anil Shrestha',
    meta: '9803011767',
    dateValue: '2026-03-29T14:53:00.000Z',
    assignedTo: 'Kanchan Poudyal',
    status: 'overdue',
    href: '/tenant/follow-ups',
  },
];

const toNumber = (value: unknown) => {
  const numeric = Number(value ?? 0);
  return Number.isFinite(numeric) ? numeric : 0;
};

const toArray = <T,>(value: T[] | undefined | null): T[] =>
  Array.isArray(value) ? value : [];

const dedupeRows = <T extends { id?: string }>(rows: T[]) => {
  const seen = new Set<string>();
  return rows.filter((row, index) => {
    const dedupeKey = row.id || `row-${index}`;
    if (seen.has(dedupeKey)) {
      return false;
    }
    seen.add(dedupeKey);
    return true;
  });
};

const formatDateOnly = (value: string) => {
  if (!value) return 'Not set';
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? 'Not set' : parsed.toLocaleDateString();
};

const formatTimeOnly = (value: string) => {
  if (!value) return '--';
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime())
    ? '--'
    : parsed.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
};

const getGreeting = (date: Date) => {
  const hour = date.getHours();
  if (hour < 12) return 'Good Morning';
  if (hour < 17) return 'Good Afternoon';
  return 'Good Evening';
};

const useSelectedBranchId = () => {
  const [selectedBranchId, setSelectedBranchId] = useState('');

  useEffect(() => {
    setSelectedBranchId(getSelectedBranchId());
    const handleBranchChange = (event: Event) => {
      const nextEvent = event as CustomEvent<{ branchId?: string }>;
      setSelectedBranchId(nextEvent?.detail?.branchId || getSelectedBranchId());
    };
    window.addEventListener(WORKSPACE_BRANCH_EVENT, handleBranchChange);
    return () => window.removeEventListener(WORKSPACE_BRANCH_EVENT, handleBranchChange);
  }, []);

  return selectedBranchId;
};

function SurfaceCard({
  title,
  eyebrow,
  children,
  className = '',
  footer = null,
}: {
  title?: string;
  eyebrow?: string;
  children: ReactNode;
  className?: string;
  footer?: ReactNode;
}) {
  return (
    <section
      className={`overflow-hidden rounded-[1.75rem] border border-white/70 bg-white/95 p-5 shadow-[0_28px_80px_rgba(15,23,42,0.08)] backdrop-blur ${className}`.trim()}
    >
      {title || eyebrow ? (
        <div className="border-b border-slate-100 pb-4">
          {eyebrow ? (
            <p className="text-xs font-semibold uppercase tracking-[0.24em] text-sky-700">
              {eyebrow}
            </p>
          ) : null}
          {title ? <h3 className="mt-2 text-lg font-semibold text-slate-950">{title}</h3> : null}
        </div>
      ) : null}
      <div className={title || eyebrow ? 'pt-4' : ''}>{children}</div>
      {footer ? <div className="mt-4 border-t border-slate-100 pt-4">{footer}</div> : null}
    </section>
  );
}

function KpiCard({
  title,
  value,
  helper,
  icon: Icon,
  accent,
}: {
  title: string;
  value: string;
  helper: string;
  icon: ComponentType<{ className?: string }>;
  accent: string;
}) {
  return (
    <div className="group relative overflow-hidden rounded-[1.6rem] border border-white/70 bg-white px-4 py-4 shadow-[0_20px_70px_rgba(15,23,42,0.07)]">
      <div className={`absolute inset-x-0 top-0 h-1.5 bg-gradient-to-r ${accent}`.trim()} />
      <div className="relative flex items-center gap-3">
        <div
          className={`flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br text-white shadow-lg shadow-slate-200 ${accent}`.trim()}
        >
          <Icon className="h-5 w-5" />
        </div>
        <div>
          <p className="text-[0.7rem] font-semibold uppercase tracking-[0.22em] text-slate-500">
            {title}
          </p>
          <p className="mt-1 text-2xl font-semibold text-slate-950">{value}</p>
          <p className="mt-1 text-xs text-slate-500">{helper}</p>
        </div>
      </div>
    </div>
  );
}

function ListCard({
  title,
  accent,
  items,
  emptyText,
}: {
  title: string;
  accent: string;
  items: { day: string; weekDay: string; name: string; meta: string }[];
  emptyText: string;
}) {
  return (
    <SurfaceCard
      title={title}
      footer={
        <p className="text-xs text-slate-500">
          Static tenant-safe placeholder data for unsupported HR modules.
        </p>
      }
    >
      <div className="space-y-3">
        {items.length ? (
          items.map((item) => (
            <div
              key={`${title}-${item.name}-${item.day}`}
              className="flex items-center gap-4 rounded-2xl border border-slate-100 bg-[linear-gradient(180deg,#ffffff_0%,#f8fbff_100%)] px-3 py-3"
            >
              <div className="min-w-[48px] text-center">
                <div className={`text-2xl font-semibold ${accent}`.trim()}>{item.day}</div>
                <div className="text-xs text-slate-500">{item.weekDay}</div>
              </div>
              <div>
                <div className="text-sm font-medium text-slate-900">{item.name}</div>
                <div className="text-xs text-slate-500">{item.meta}</div>
              </div>
            </div>
          ))
        ) : (
          <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50 px-4 py-10 text-center text-sm text-slate-500">
            {emptyText}
          </div>
        )}
      </div>
    </SurfaceCard>
  );
}

export default function TenantAdminDashboard() {
  const { user, hasTenantWorkspace, isLoading: workspaceAccessLoading } =
    useTenantWorkspaceAccess();
  const selectedBranchId = useSelectedBranchId();
  const latestRequestRef = useRef(0);
  const [data, setData] = useState<any>(EMPTY_DATA);
  const [loading, setLoading] = useState(true);
  const [secondaryLoading, setSecondaryLoading] = useState(false);
  const [error, setError] = useState('');
  const [warnings, setWarnings] = useState<string[]>([]);
  const [tab, setTab] = useState('scheduled_followup');
  const [draftSearch, setDraftSearch] = useState('');
  const [draftDate, setDraftDate] = useState('');
  const [search, setSearch] = useState('');
  const [dateFilter, setDateFilter] = useState('');
  const [now, setNow] = useState(() => new Date());

  const canViewFollowUps = hasPermission(user, 'followups', 'view');
  const canViewApplications = hasPermission(user, 'applications', 'view');
  const canViewUsers = hasPermission(user, 'users', 'view');
  const canViewNotifications = hasPermission(user, 'notifications', 'view');
  const canViewTasks = hasPermission(user, 'tasks', 'view');

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 60000);
    return () => window.clearInterval(timer);
  }, []);

  const loadDashboard = useCallback(async () => {
    if (!hasTenantWorkspace) {
      setData(EMPTY_DATA);
      setWarnings([]);
      setError('');
      setLoading(false);
      setSecondaryLoading(false);
      return;
    }

    const requestId = Date.now();
    latestRequestRef.current = requestId;
    setLoading(true);
    setSecondaryLoading(false);
    setError('');
    setWarnings([]);

    const branchParams = selectedBranchId ? { branchId: selectedBranchId } : {};
    const criticalRequests = [
      { label: 'dashboard metrics', request: dashboardAPI.getDashboardStats(branchParams) },
      {
        label: 'follow-up summary',
        request: canViewFollowUps ? leadAPI.getFollowUpSummary(branchParams) : Promise.resolve(null),
      },
      {
        label: 'follow-up queue',
        request: canViewFollowUps ? leadAPI.getDueFollowUps(branchParams) : Promise.resolve(null),
      },
    ];
    const secondaryRequests = [
      {
        label: 'applications',
        request: canViewApplications ? applicationAPI.list({ ...branchParams, limit: 12 }) : Promise.resolve(null),
      },
      {
        label: 'team directory',
        request: canViewUsers ? authAPI.getUsers({ ...branchParams, compact: 'dashboard' }) : Promise.resolve(null),
      },
      {
        label: 'highlights',
        request: canViewNotifications ? notificationAPI.getNotifications({ limit: 4 }) : Promise.resolve(null),
      },
      {
        label: 'tasks',
        request: canViewTasks ? taskAPI.getTasks({ ...branchParams, limit: 5 }) : Promise.resolve(null),
      },
    ];

    try {
      const criticalSettled = await Promise.allSettled(
        criticalRequests.map((item) => item.request)
      );
      if (latestRequestRef.current !== requestId) {
        return;
      }

      const criticalWarnings = criticalSettled
        .map((result, index) =>
          result.status === 'rejected' ? criticalRequests[index].label : null
        )
        .filter(Boolean) as string[];
      const nextData = {
        stats:
          criticalSettled[0].status === 'fulfilled'
            ? criticalSettled[0].value?.data?.data || {}
            : {},
        counts:
          criticalSettled[1].status === 'fulfilled'
            ? criticalSettled[1].value?.data?.data?.counts || {}
            : {},
        dueFollowUps:
          criticalSettled[2].status === 'fulfilled'
            ? {
                overdue: criticalSettled[2].value?.data?.data?.overdue || [],
                dueToday: criticalSettled[2].value?.data?.data?.dueToday || [],
                upcoming: criticalSettled[2].value?.data?.data?.upcoming || [],
                pending: criticalSettled[2].value?.data?.data?.pending || [],
              }
            : EMPTY_DATA.dueFollowUps,
        applications: [],
        users: [],
        notifications: [],
        tasks: [],
      };

      const hasCriticalData =
        Boolean(Object.keys(nextData.stats || {}).length) ||
        Boolean(Object.keys(nextData.counts || {}).length) ||
        Boolean(
          nextData.dueFollowUps.overdue.length ||
            nextData.dueFollowUps.dueToday.length ||
            nextData.dueFollowUps.upcoming.length ||
            nextData.dueFollowUps.pending.length
        );

      setData(nextData);
      setWarnings(criticalWarnings);
      setError(
        !hasCriticalData && criticalWarnings.length
          ? `Some primary dashboard data could not be loaded: ${criticalWarnings.join(', ')}.`
          : ''
      );
      setLoading(false);
      setSecondaryLoading(true);

      const secondarySettled = await Promise.allSettled(
        secondaryRequests.map((item) => item.request)
      );
      if (latestRequestRef.current !== requestId) {
        return;
      }

      const secondaryWarnings = secondarySettled
        .map((result, index) =>
          result.status === 'rejected' ? secondaryRequests[index].label : null
        )
        .filter(Boolean) as string[];

      startTransition(() => {
        setData((current: any) => ({
          ...current,
          applications:
            secondarySettled[0].status === 'fulfilled' &&
            Array.isArray(secondarySettled[0].value?.data?.data)
              ? secondarySettled[0].value.data.data
              : [],
          users:
            secondarySettled[1].status === 'fulfilled'
              ? secondarySettled[1].value?.data?.data?.users || []
              : [],
          notifications:
            secondarySettled[2].status === 'fulfilled'
              ? secondarySettled[2].value?.data?.data?.notifications || []
              : [],
          tasks:
            secondarySettled[3].status === 'fulfilled'
              ? secondarySettled[3].value?.data?.data?.tasks || []
              : [],
        }));
        setWarnings(Array.from(new Set([...criticalWarnings, ...secondaryWarnings])));
      });
    } catch (requestError) {
      if (latestRequestRef.current !== requestId) {
        return;
      }
      setError(getApiErrorMessage(requestError, 'Failed to load the tenant dashboard.'));
      setData(EMPTY_DATA);
      setWarnings([]);
    } finally {
      if (latestRequestRef.current === requestId) {
        setLoading(false);
        setSecondaryLoading(false);
      }
    }
  }, [
    canViewApplications,
    canViewFollowUps,
    canViewNotifications,
    canViewTasks,
    canViewUsers,
    hasTenantWorkspace,
    selectedBranchId,
  ]);

  useEffect(() => {
    if (!workspaceAccessLoading) {
      loadDashboard();
    }
  }, [loadDashboard, workspaceAccessLoading]);

  const queueRows = useMemo(() => {
    const followupRows = [
      ...toArray(data.dueFollowUps?.overdue),
      ...toArray(data.dueFollowUps?.dueToday),
      ...toArray(data.dueFollowUps?.upcoming),
      ...toArray(data.dueFollowUps?.pending),
    ].map((item: any) => ({
      id: item._id || `${item.leadId || 'lead'}-${item.scheduledAt || ''}`,
      name: item.leadName || 'Unnamed lead',
      meta: item.mobile || item.phone || item.email || 'No contact info',
      dateValue: item.scheduledAt || '',
      assignedTo: item.assignedCounsellor?.name || 'Unassigned',
      status: item.urgency || item.status || 'pending',
      href: item.leadId ? `/tenant/leads/${item.leadId}` : '/tenant/follow-ups',
    }));

    const applicationRows = toArray(data.applications).map((item: any) => ({
      id: item._id || `application-${item.createdAt || item.updatedAt || 'record'}`,
      name:
        item.studentId?.fullName ||
        item.studentId?.name ||
        item.leadId?.fullName ||
        item.leadId?.name ||
        'Applicant record',
      meta: String(item.status || 'application').replace(/_/g, ' '),
      dateValue: item.updatedAt || item.createdAt || '',
      assignedTo: item.assignedCounsellor?.name || 'Admissions team',
      status: String(item.status || 'application'),
      href: '/tenant/applications',
    }));

    const rowsByTab: Record<string, any[]> = {
      scheduled_followup: followupRows,
      expected_offer: applicationRows.filter((item) =>
        ['pending', 'review', 'submitted', 'application'].some((term) =>
          item.meta.toLowerCase().includes(term)
        )
      ),
      issued_offer: applicationRows.filter((item) => item.meta.toLowerCase().includes('offer')),
      application: applicationRows,
      visa_lodgement: applicationRows.filter((item) => item.meta.toLowerCase().includes('visa')),
    };

    const nextRows = rowsByTab[tab]?.length
      ? rowsByTab[tab]
      : tab === 'scheduled_followup'
        ? MOCK_QUEUE_ROWS
        : [];
    const normalizedQuery = search.trim().toLowerCase();

    return dedupeRows(nextRows).filter((item) => {
      const matchesQuery =
        !normalizedQuery ||
        [item.name, item.meta, item.assignedTo].join(' ').toLowerCase().includes(normalizedQuery);
      const matchesDate = !dateFilter || item.dateValue.slice(0, 10) === dateFilter;
      return matchesQuery && matchesDate;
    });
  }, [data.applications, data.dueFollowUps, dateFilter, search, tab]);

  const calendarEventCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    const rows = [
      ...toArray(data.dueFollowUps?.overdue),
      ...toArray(data.dueFollowUps?.dueToday),
      ...toArray(data.dueFollowUps?.upcoming),
      ...toArray(data.dueFollowUps?.pending),
    ];
    rows.forEach((item: any) => {
      if (!item.scheduledAt) return;
      const key = item.scheduledAt.slice(0, 10);
      counts[key] = (counts[key] || 0) + 1;
    });
    return counts;
  }, [data.dueFollowUps]);

  const highlights = useMemo(() => {
    const liveItems = toArray(data.notifications)
      .filter((item: any) => item.title || item.message)
      .slice(0, 2)
      .map((item: any) => ({
        id: String(item._id || item.id || item.createdAt || item.title),
        title: item.title || item.message || 'Workflow update',
        timestamp: item.createdAt ? formatDateTime(item.createdAt) : 'Recently updated',
      }));
    return liveItems.length ? liveItems : dashboardHighlights;
  }, [data.notifications]);

  const taskItems = useMemo(() => {
    const liveTasks = toArray(data.tasks)
      .slice(0, 4)
      .map((task: any) => ({
        id: String(task._id || task.id),
        ownerInitial:
          String(task.assignedTo?.name || task.assignedTo?.email || 'T')
            .trim()
            .charAt(0)
            .toUpperCase() || 'T',
        ownerTone:
          task.derivedStatus === 'overdue'
            ? 'bg-gradient-to-br from-rose-500 to-orange-500'
            : task.status === 'completed'
              ? 'bg-gradient-to-br from-emerald-500 to-teal-500'
              : 'bg-gradient-to-br from-violet-500 to-indigo-600',
        window: task.dueDate ? formatDateOnly(task.dueDate) : 'No due date',
        title: task.title || 'Task',
      }));

    return liveTasks.length ? liveTasks : dashboardTasks;
  }, [data.tasks]);

  if (workspaceAccessLoading) return <LoadingState label="Preparing dashboard..." />;
  if (!hasTenantWorkspace) return <TenantWorkspaceFallback />;
  if (loading) return <LoadingState label="Loading tenant dashboard..." />;

  const cards = [
    {
      title: 'Employees',
      value: canViewUsers ? toArray(data.users).length.toLocaleString() : '--',
      helper: canViewUsers ? 'Visible tenant users' : 'Role-restricted',
      icon: Users,
      accent: 'from-emerald-500 to-teal-500',
    },
    {
      title: 'Leads',
      value: toNumber(data.stats.totalLeads).toLocaleString(),
      helper: 'Live tenant lead count',
      icon: Users,
      accent: 'from-fuchsia-500 to-pink-500',
    },
    {
      title: 'Students',
      value: toNumber(data.stats.totalStudents).toLocaleString(),
      helper: 'Converted student records',
      icon: GraduationCap,
      accent: 'from-rose-500 to-orange-500',
    },
    {
      title: 'Call Log',
      value: (
        toNumber(data.counts.completed) +
        toNumber(data.counts.pending) +
        toNumber(data.counts.overdue)
      ).toLocaleString(),
      helper: 'Follow-up activity volume',
      icon: PhoneCall,
      accent: 'from-sky-500 to-blue-600',
    },
    {
      title: 'Courses',
      value: toNumber(data.stats.courseCount).toLocaleString(),
      helper: 'Catalog programs in scope',
      icon: FileText,
      accent: 'from-amber-500 to-orange-500',
    },
    {
      title: 'Applications',
      value: toNumber(data.stats.totalApplications).toLocaleString(),
      helper: 'Applicant pipeline records',
      icon: FileText,
      accent: 'from-violet-500 to-indigo-600',
    },
  ];

  const greeting = `${getGreeting(now)}, ${user?.name || 'Team'}!`;
  const reminderText =
    !toNumber(data.counts.overdue) && !toNumber(data.counts.dueToday)
      ? 'No urgent reminders in the active scope.'
      : `${toNumber(data.counts.overdue)} overdue and ${toNumber(data.counts.dueToday)} due today.`;
  const clockLocation =
    user?.company?.country || user?.company?.name || user?.branch?.name || 'Tenant Workspace';

  return (
    <div className="space-y-7">
      {error ? <ErrorState message={error} onRetry={loadDashboard} /> : null}
      {warnings.length ? (
        <div className="rounded-[1.6rem] border border-amber-200 bg-[linear-gradient(135deg,#fff7ed_0%,#fffbeb_100%)] px-4 py-3 text-sm text-amber-900 shadow-sm">
          Some widgets are using safe fallbacks because {warnings.join(', ')} could not be loaded.
        </div>
      ) : null}
      {secondaryLoading ? (
        <div className="rounded-[1.6rem] border border-sky-200 bg-[linear-gradient(135deg,#eff6ff_0%,#f8fafc_100%)] px-4 py-3 text-sm text-slate-700 shadow-sm">
          Loading secondary widgets like highlights, team directory, tasks, and application activity...
        </div>
      ) : null}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.55fr)_340px]">
        <div className="space-y-6">
          <div className="relative overflow-hidden rounded-[2rem] border border-white/70 bg-[linear-gradient(140deg,rgba(14,165,233,0.08)_0%,rgba(255,255,255,0.96)_38%,rgba(20,184,166,0.08)_100%)] p-6 shadow-[0_32px_90px_rgba(15,23,42,0.08)]">
            <div className="absolute right-0 top-0 h-40 w-40 rounded-full bg-sky-100/70 blur-3xl" />
            <div className="absolute bottom-0 left-0 h-28 w-28 rounded-full bg-emerald-100/70 blur-3xl" />
            <div className="relative">
              <p className="text-xs font-semibold uppercase tracking-[0.28em] text-sky-700">
                Tenant Operations
              </p>
              <h1 className="mt-3 text-3xl font-semibold tracking-tight text-slate-950">
                {greeting}
              </h1>
              <p className="mt-2 max-w-3xl text-sm text-slate-600">
                {selectedBranchId
                  ? 'You are viewing a branch-filtered operational dashboard.'
                  : "Let's keep leads, applications, and follow-ups moving smoothly today."}
              </p>
            </div>
          </div>

          <div className="grid gap-4 lg:grid-cols-[280px_minmax(0,1fr)]">
            <SurfaceCard className="bg-[linear-gradient(180deg,#ffffff_0%,#f6fbff_100%)]">
              <div className="flex h-full flex-col items-center justify-center text-center">
                <div className="flex h-24 w-24 items-center justify-center rounded-full border-4 border-white bg-[linear-gradient(135deg,#0ea5e9_0%,#2563eb_55%,#7c3aed_100%)] text-3xl font-semibold text-white shadow-[0_20px_45px_rgba(37,99,235,0.25)]">
                  {getInitials(user?.name || '')}
                </div>
                <p className="mt-4 text-xl font-semibold text-slate-950">{user?.name}</p>
                <p className="mt-1 text-sm text-slate-500">
                  {formatRoleLabel(
                    user?.canonicalRole || user?.primaryRoleKey || user?.role || ''
                  )}
                </p>
                <div className="mt-4 rounded-full bg-sky-50 px-3 py-1 text-xs font-semibold text-sky-700">
                  {selectedBranchId ? 'Branch filter active' : 'All accessible branches'}
                </div>
              </div>
            </SurfaceCard>

            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {cards.map((card) => (
                <KpiCard key={card.title} {...card} />
              ))}
            </div>
          </div>

          <SurfaceCard
            title="Stay Updated"
            eyebrow="Follow-up / Admissions"
            className="bg-[linear-gradient(180deg,#ffffff_0%,#f9fbff_100%)]"
            footer={
              <div className="flex items-center justify-between gap-3">
                <p className="text-xs text-slate-500">
                  Safe demo rows appear only when a matching live dataset is not available.
                </p>
                <Link
                  href="/tenant/follow-ups"
                  className="text-sm font-semibold text-sky-700 hover:text-sky-800"
                >
                  Open follow-ups
                </Link>
              </div>
            }
          >
            <div className="grid gap-4 lg:grid-cols-[220px_minmax(0,1fr)]">
              <div className="space-y-2">
                {STAY_TABS.map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => setTab(item.key)}
                    className={`w-full rounded-2xl border px-4 py-3 text-left text-sm font-medium transition ${
                      tab === item.key
                        ? 'border-sky-600 bg-[linear-gradient(135deg,#2563eb_0%,#4f46e5_100%)] text-white shadow-lg shadow-blue-200'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              <div>
                <div className="mb-4 flex flex-wrap gap-3">
                  <label className="relative min-w-[220px] flex-1">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      value={draftSearch}
                      onChange={(event) => setDraftSearch(event.target.value)}
                      placeholder="Search"
                      className="w-full rounded-2xl border border-slate-200 bg-white py-2.5 pl-10 pr-4 text-sm outline-none transition focus:border-sky-500"
                    />
                  </label>
                  <input
                    type="date"
                    value={draftDate}
                    onChange={(event) => setDraftDate(event.target.value)}
                    className="rounded-2xl border border-slate-200 bg-white px-4 py-2.5 text-sm outline-none transition focus:border-sky-500"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setSearch(draftSearch);
                      setDateFilter(draftDate);
                    }}
                    className="inline-flex items-center gap-2 rounded-2xl bg-sky-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-sky-700"
                  >
                    <Filter className="h-4 w-4" />
                    Filter
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setDraftSearch('');
                      setDraftDate('');
                      setSearch('');
                      setDateFilter('');
                    }}
                    className="inline-flex items-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
                  >
                    <RotateCcw className="h-4 w-4" />
                    Reset
                  </button>
                </div>

                {queueRows.length ? (
                  <div className="overflow-x-auto rounded-[1.5rem] border border-slate-200 shadow-[inset_0_1px_0_rgba(255,255,255,0.8)]">
                    <table className="min-w-full text-sm">
                      <thead className="bg-[linear-gradient(90deg,#4338ca_0%,#6d28d9_55%,#7c3aed_100%)] text-white">
                        <tr>
                          <th className="px-4 py-3 text-left">#</th>
                          <th className="px-4 py-3 text-left">Followable</th>
                          <th className="px-4 py-3 text-left">FollowUp Date</th>
                          <th className="px-4 py-3 text-left">FollowUp Time</th>
                          <th className="px-4 py-3 text-left">Assigned To</th>
                        </tr>
                      </thead>
                      <tbody>
                        {queueRows.slice(0, 8).map((row, index) => (
                          <tr key={row.id} className="border-t border-slate-100 bg-white">
                            <td className="px-4 py-3 align-top">{index + 1}</td>
                            <td className="px-4 py-3 align-top">
                              <Link href={row.href} className="block">
                                <div className="font-medium text-sky-700">{row.name}</div>
                                <div className="text-slate-500">{row.meta}</div>
                              </Link>
                            </td>
                            <td className="px-4 py-3 align-top">{formatDateOnly(row.dateValue)}</td>
                            <td className="px-4 py-3 align-top">{formatTimeOnly(row.dateValue)}</td>
                            <td className="px-4 py-3 align-top">
                              <div className="font-medium text-slate-900">{row.assignedTo}</div>
                              <div className="mt-1">
                                <StatusPill tone={row.status}>{row.status.replace(/_/g, ' ')}</StatusPill>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="rounded-[1.5rem] border border-dashed border-slate-200 bg-slate-50 p-8">
                    <EmptyState
                      title="No records in this tab"
                      description="Adjust the filters or switch to a different operational tab."
                    />
                  </div>
                )}
              </div>
            </div>
          </SurfaceCard>

          <TenantCalendarPanel eventCounts={calendarEventCounts} />

          <div className="grid gap-6 xl:grid-cols-3">
            <ListCard
              title="Upcoming Birthdays"
              accent="text-sky-700"
              items={dashboardBirthdays}
              emptyText="No birthdays available today."
            />
            <ListCard
              title="On Leave Today"
              accent="text-rose-600"
              items={[]}
              emptyText="No one is on leave today."
            />
            <ListCard
              title="Join Anniversaries"
              accent="text-emerald-700"
              items={dashboardAnniversaries}
              emptyText="No anniversaries available today."
            />
          </div>
        </div>

        <div className="space-y-6">
          <SurfaceCard className="bg-[linear-gradient(135deg,#ffffff_0%,#effdf8_100%)]">
            <div className="flex items-start justify-between gap-4">
              <div>
                <div className="flex items-center gap-1.5 text-sm text-slate-500">
                  <MapPin className="h-4 w-4" />
                  {clockLocation}
                </div>
                <div className="mt-2 text-4xl font-semibold leading-none text-slate-950">
                  {now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </div>
                <div className="mt-2 text-sm text-slate-500">
                  {now.toLocaleDateString(undefined, {
                    day: '2-digit',
                    month: 'short',
                    year: 'numeric',
                  })}
                </div>
              </div>
              <Link
                href="/tenant/attendance"
                className="inline-flex items-center rounded-full bg-[linear-gradient(135deg,#22c55e_0%,#10b981_100%)] px-5 py-3 text-sm font-semibold text-white shadow-lg shadow-emerald-200 transition hover:brightness-105"
              >
                Clock In
              </Link>
            </div>
          </SurfaceCard>

          <SurfaceCard title="Key Highlights" eyebrow="Insights" className="border-t-4 border-t-sky-500">
            <div className="space-y-3">
              {highlights.map((item) => (
                <div key={item.id} className="rounded-2xl border border-slate-100 bg-[linear-gradient(180deg,#ffffff_0%,#f8fbff_100%)] p-3">
                  <div className="flex items-start gap-3">
                    <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-rose-100 text-sm font-semibold text-rose-600">
                      H
                    </div>
                    <div>
                      <div className="text-sm font-medium text-sky-700">{item.title}</div>
                      <div className="mt-1 text-xs text-slate-500">{item.timestamp}</div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </SurfaceCard>

          <SurfaceCard title="Reminder" eyebrow="Follow-up Queue" className="border-t-4 border-t-amber-400">
            <div className="rounded-2xl border border-slate-100 bg-[linear-gradient(180deg,#fffbeb_0%,#fff7ed_100%)] p-4">
              <p className="text-sm font-semibold text-slate-900">{reminderText}</p>
              <p className="mt-2 text-xs text-slate-500">
                Pending: {toNumber(data.counts.pending)} | Overdue: {toNumber(data.counts.overdue)} | Due today: {toNumber(data.counts.dueToday)}
              </p>
            </div>
            <div className="mt-4">
              <Link
                href="/tenant/reminders"
                className="inline-flex items-center gap-2 text-sm font-semibold text-sky-700 hover:text-sky-800"
              >
                Open reminders
                <BellRing className="h-4 w-4" />
              </Link>
            </div>
          </SurfaceCard>

          <SurfaceCard title="Tasks" eyebrow="Operational Queue" className="border-t-4 border-t-violet-500">
            <div className="space-y-3">
              {taskItems.map((task) => (
                <div key={task.id} className="flex items-start gap-3">
                  <div className={`flex h-10 w-10 items-center justify-center rounded-full text-sm font-semibold text-white ${task.ownerTone}`.trim()}>
                    {task.ownerInitial}
                  </div>
                  <div>
                    <div className="text-xs font-medium text-sky-600">{task.window}</div>
                    <div className="mt-1 text-sm font-medium text-slate-900">{task.title}</div>
                  </div>
                </div>
              ))}
            </div>
            <div className="mt-4">
              <Link
                href="/tenant/tasks"
                className="inline-flex items-center gap-2 text-sm font-semibold text-sky-700 hover:text-sky-800"
              >
                View task board
                <Clock3 className="h-4 w-4" />
              </Link>
            </div>
          </SurfaceCard>

          <SurfaceCard className="bg-[linear-gradient(135deg,#ffffff_0%,#f8fafc_100%)]">
            <div className="flex items-center gap-2 text-sm text-slate-600">
              <CalendarDays className="h-4 w-4 text-sky-600" />
              Calendar, highlights, and reminders are ready for live module wiring without changing this layout.
            </div>
          </SurfaceCard>

          <SurfaceCard
            footer={
              <button
                type="button"
                onClick={loadDashboard}
                className="inline-flex items-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
              >
                <RefreshCw className="h-4 w-4" />
                Refresh dashboard
              </button>
            }
          >
            <div className="flex items-center gap-2 text-sm text-slate-600">
              <Search className="h-4 w-4 text-sky-600" />
              This layout uses real tenant counts and follow-up data where contracts already exist, with safe mock content only for unsupported HR widgets.
            </div>
          </SurfaceCard>
        </div>
      </div>
    </div>
  );
}
