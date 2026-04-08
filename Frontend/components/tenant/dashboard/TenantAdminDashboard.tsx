'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BellRing,
  CalendarDays,
  Clock3,
  CreditCard,
  GraduationCap,
  RefreshCw,
  UserPlus,
  Users,
  Workflow,
  Globe2,
  BookOpen,
  Activity,
} from 'lucide-react';
import {
  DashboardBarList,
  DashboardHero,
  DashboardKpiCard,
  DashboardPanel,
  DashboardSkeletonPage,
  DashboardTimeline,
} from '@/components/Dashboard/dashboard-primitives';
import {
  EmptyState,
  ErrorState,
  StatusPill,
  formatCurrency,
  formatDateTime,
  formatRoleLabel,
} from '@/components/app/shared';
import {
  TenantWorkspaceFallback,
  useTenantWorkspaceAccess,
} from '@/components/tenant/TenantWorkspaceGate';
import {
  applicationAPI,
  attendanceAPI,
  authAPI,
  dashboardAPI,
  invoiceAPI,
  leadAPI,
  leaveAPI,
  notificationAPI,
  taskAPI,
} from '@/services/api';
import { getApiErrorMessage } from '@/services/apiUtils';
import { hasPermission } from '@/services/access';
import {
  WORKSPACE_BRANCH_EVENT,
  getSelectedBranchId,
} from '@/services/workspace';
import type {
  ApplicationItem,
  AttendanceRecord,
  BranchPerformanceItem,
  FollowUpItem,
  LeadItem,
  InvoiceItem,
  NotificationItem,
  PipelineStage,
  TaskItem,
  TenantDashboardData,
} from './types';

const TenantCalendarPanel = dynamic(() => import('./TenantCalendarPanel'));

type DashboardUser = {
  name?: string;
  role?: string;
  primaryRoleKey?: string;
};

type KeyValueStat = {
  label: string;
  value: number;
};

type EventCountMap = Record<string, number>;

const EMPTY_DATA: TenantDashboardData = {
  stats: {},
  counts: {},
  dueFollowUps: { overdue: [], dueToday: [], upcoming: [], pending: [] },
  applications: [],
  users: [],
  notifications: [],
  tasks: [],
  pipeline: { stages: [], pipeline: {} },
  invoices: [],
  attendance: { records: [], usersOnLeave: [] },
  leaves: [],
};

const toArray = <T,>(value: T[] | undefined | null): T[] =>
  Array.isArray(value) ? value : [];

const toNumber = (value: unknown): number => {
  const numeric = Number(value ?? 0);
  return Number.isFinite(numeric) ? numeric : 0;
};

const todayKey = new Date().toISOString().slice(0, 10);

const formatDateOnly = (value?: string) => {
  if (!value) return 'Not scheduled';
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime())
    ? 'Not scheduled'
    : parsed.toLocaleDateString();
};

const getGreeting = () => {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
};

const getNestedValue = (
  source: Record<string, unknown>,
  path: string
): unknown => {
  return path.split('.').reduce<unknown>((current, part) => {
    if (!current || typeof current !== 'object') return undefined;
    return (current as Record<string, unknown>)[part];
  }, source);
};

const countByKeys = <T extends Record<string, unknown>>(
  items: T[],
  keys: string[]
): KeyValueStat[] => {
  const counts = new Map<string, number>();

  items.forEach((item) => {
    const value = keys.map((key) => getNestedValue(item, key)).find(Boolean);
    if (!value) return;

    const normalized = String(value).trim();
    if (!normalized) return;

    counts.set(normalized, (counts.get(normalized) || 0) + 1);
  });

  return Array.from(counts.entries())
    .map(([label, value]) => ({ label, value }))
    .sort((left, right) => right.value - left.value)
    .slice(0, 5);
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
    return () =>
      window.removeEventListener(WORKSPACE_BRANCH_EVENT, handleBranchChange);
  }, []);

  return selectedBranchId;
};

interface HeaderSectionProps {
  user: DashboardUser | null | undefined;
  selectedBranchId: string;
  remindersDue: number;
  alertCards: string[];
  pendingInvoices: number;
}

const HeaderSection = ({
  user,
  selectedBranchId,
  remindersDue,
  alertCards,
  pendingInvoices,
}: HeaderSectionProps) => (
  <DashboardHero
    eyebrow="Trust Tenant Command Center"
    title={`${getGreeting()}, ${user?.name || 'team'}`}
    description={
      selectedBranchId
        ? 'This dashboard is filtered to the active branch scope. Follow-ups, finance, tasks, and team insights reflect the selected branch only.'
        : 'Track leads, follow-ups, applications, billing, and team momentum from one responsive operations surface.'
    }
    actions={
      <>
        <Link
          href="/tenant/leads/create"
          className="inline-flex items-center gap-2 rounded-2xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:-translate-y-0.5 hover:bg-slate-800"
        >
          Add Lead
        </Link>
        <Link
          href="/tenant/follow-ups"
          className="inline-flex items-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 shadow-sm transition hover:-translate-y-0.5 hover:bg-slate-50"
        >
          Add Follow-up
        </Link>
        <Link
          href="/tenant/students/create"
          className="inline-flex items-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 shadow-sm transition hover:-translate-y-0.5 hover:bg-slate-50"
        >
          <UserPlus className="h-4 w-4" />
          Add Student
        </Link>
      </>
    }
    metrics={[
      {
        label: 'Role',
        value: formatRoleLabel(user?.primaryRoleKey || user?.role || ''),
        helper: 'Permission-aware workspace visibility',
      },
      {
        label: 'Workspace',
        value: selectedBranchId ? 'Branch scope' : 'Tenant scope',
        helper: selectedBranchId || 'All accessible branches',
      },
      {
        label: 'Alerts',
        value: remindersDue,
        helper: alertCards[0] || 'No urgent queue blockers detected.',
      },
    ]}
    aside={
      <div className="rounded-3xl border border-slate-200/80 bg-white/95 p-5 shadow-xl shadow-slate-300/10 backdrop-blur">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-slate-500">
              Today at a glance
            </p>
            <p className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">
              {formatRoleLabel(user?.primaryRoleKey || user?.role || '')}
            </p>
          </div>
          <div className="rounded-xl bg-slate-900 px-3 py-1.5 text-sm font-semibold text-white">
            {selectedBranchId ? 'Branch' : 'Tenant'}
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3">
          <div className="rounded-2xl bg-slate-50 p-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Due reminders
            </p>
            <p className="mt-2 text-3xl font-semibold tracking-tight text-slate-900">
              {remindersDue}
            </p>
          </div>
          <div className="rounded-2xl bg-slate-50 p-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Pending invoices
            </p>
            <p className="mt-2 text-3xl font-semibold tracking-tight text-slate-900">
              {pendingInvoices}
            </p>
          </div>
        </div>

        <div className="mt-4 space-y-3">
          {alertCards.length ? (
            alertCards.map((item) => (
              <div
                key={item}
                className="flex items-start gap-3 rounded-2xl bg-slate-50 px-3 py-3 text-sm text-slate-700"
              >
                <AlertTriangle className="mt-0.5 h-4 w-4 flex-shrink-0 text-amber-500" />
                <span>{item}</span>
              </div>
            ))
          ) : (
            <div className="flex items-start gap-3 rounded-2xl bg-emerald-50/80 px-3 py-3 text-sm text-emerald-800">
              <AlertTriangle className="mt-0.5 h-4 w-4 flex-shrink-0 text-emerald-500" />
              <span>No critical blockers are visible.</span>
            </div>
          )}
        </div>
      </div>
    }
  />
);

interface KpiSectionProps {
  stats: TenantDashboardData['stats'];
  counts: TenantDashboardData['counts'];
  presentToday: number;
  tasksDueToday: number;
  remindersDue: number;
  canViewAttendance: boolean;
}

const KpiSection = ({
  stats,
  counts,
  presentToday,
  tasksDueToday,
  remindersDue,
  canViewAttendance,
}: KpiSectionProps) => (
  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
    <DashboardKpiCard
      tone="sky"
      icon={Users}
      label="Total Leads"
      value={toNumber(stats.totalLeads).toLocaleString()}
      helper="Live tenant lead count"
      href="/tenant/leads"
    />
    <DashboardKpiCard
      tone="amber"
      icon={BellRing}
      label="Active Follow-ups"
      value={(toNumber(counts.pending) + toNumber(counts.overdue)).toLocaleString()}
      helper="Pending plus overdue touchpoints"
      href="/tenant/follow-ups"
    />
    <DashboardKpiCard
      tone="emerald"
      icon={GraduationCap}
      label="Converted Students"
      value={toNumber(stats.totalStudents).toLocaleString()}
      helper="Qualified records already converted"
      href="/tenant/students"
    />
    <DashboardKpiCard
      tone="indigo"
      icon={Workflow}
      label="Applications"
      value={toNumber(stats.totalApplications).toLocaleString()}
      helper="Applicant records inside the pipeline"
      href="/tenant/applications"
    />
    <DashboardKpiCard
      tone="teal"
      icon={CreditCard}
      label="Revenue"
      value={formatCurrency(stats.revenue || 0)}
      helper="Invoice value inside visible scope"
      href="/tenant/cash-received"
    />
    <DashboardKpiCard
      tone="violet"
      icon={Users}
      label="Staff online"
      value={canViewAttendance ? presentToday.toLocaleString() : '--'}
      helper={
        canViewAttendance
          ? 'Present or late staff records today'
          : 'Attendance access required'
      }
      href="/tenant/attendance"
    />
    <DashboardKpiCard
      tone="rose"
      icon={Clock3}
      label="Tasks due today"
      value={tasksDueToday.toLocaleString()}
      helper="Open tasks with a due date today"
      href="/tenant/tasks"
    />
    <DashboardKpiCard
      tone="slate"
      icon={CalendarDays}
      label="Reminders due"
      value={remindersDue.toLocaleString()}
      helper="Overdue plus today’s reminders"
      href="/tenant/reminders"
    />
  </div>
);

interface MainGridProps {
  followUpRows: Array<{
    id: string;
    title: string;
    detail: string;
    dateValue?: string;
    tone: string;
    href: string;
    assignedTo: string;
  }>;
  pipelineRows: KeyValueStat[];
  tasks: TaskItem[];
  applications: ApplicationItem[];
  eventCounts: EventCountMap;
  agendaItems: Array<{
    id: string;
    title: string;
    subtitle?: string;
    dateValue?: string;
    tone: string;
    href: string;
  }>;
  activityItems: Array<{
    id: string;
    title: string;
    description: string;
    timestamp: string;
    tone: string;
    href: string;
  }>;
  canViewAttendance: boolean;
  presentToday: number;
  canViewLeave: boolean;
  leaveToday: number;
  leadSources: KeyValueStat[];
  topCountries: KeyValueStat[];
  topCourses: KeyValueStat[];
  branchPerformance: BranchPerformanceItem[];
  stageBreakdown: KeyValueStat[];
}

const MainGrid = ({
  followUpRows,
  pipelineRows,
  tasks,
  applications,
  eventCounts,
  agendaItems,
  activityItems,
  canViewAttendance,
  presentToday,
  canViewLeave,
  leaveToday,
  leadSources,
  topCountries,
  topCourses,
  branchPerformance,
  stageBreakdown,
}: MainGridProps) => (
  <div className="grid grid-cols-1 gap-8 2xl:grid-cols-12 2xl:gap-10">
    <div className="space-y-8 2xl:col-span-8">
      <DashboardPanel
        eyebrow="Operations Command Center"
        title="Follow-up Queue"
        description="Critical follow-ups requiring immediate attention in your workspace."
      >
        {followUpRows.length ? (
          <div className="space-y-4">
            {followUpRows.map((row) => (
              <Link
                key={row.id}
                href={row.href}
                className="group flex flex-col gap-4 rounded-3xl border border-slate-100/60 bg-white/80 backdrop-blur-sm p-6 transition-all duration-200 hover:-translate-y-1 hover:border-slate-200/80 hover:bg-white hover:shadow-lg"
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="flex-1 min-w-0">
                    <p className="text-base font-semibold text-slate-900 group-hover:text-slate-800">
                      {row.title}
                    </p>
                    <p className="mt-2 text-sm text-slate-600 leading-6">{row.detail}</p>
                  </div>
                  <StatusPill tone={row.tone}>
                    {String(row.tone).replace(/_/g, ' ')}
                  </StatusPill>
                </div>
                <div className="text-xs font-medium uppercase tracking-wider text-slate-400 bg-slate-50 rounded-full px-3 py-1 inline-block">
                  Assigned to {row.assignedTo}
                </div>
              </Link>
            ))}
          </div>
        ) : (
          <EmptyState
            title="No urgent follow-ups"
            description="The follow-up queue is clear in the current workspace scope."
          />
        )}
      </DashboardPanel>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
        <DashboardPanel
          eyebrow="Task Management"
          title="Upcoming Tasks"
          description="Operational follow-through across the tenant team."
        >
          {tasks.length ? (
            <div className="space-y-4">
              {tasks.map((task) => (
                <Link
                  key={String(task._id || task.id)}
                  href="/tenant/tasks"
                  className="flex items-start justify-between gap-4 rounded-2xl border border-slate-100/60 bg-white/70 backdrop-blur-sm p-5 transition-all duration-200 hover:bg-white hover:shadow-md"
                >
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold text-slate-900">
                      {task.title || 'Task'}
                    </p>
                    <p className="mt-1 text-sm text-slate-500">
                      {task.assignedTo?.name || 'Assigned team member'} ·{' '}
                      {formatDateOnly(task.dueDate)}
                    </p>
                  </div>
                  <StatusPill tone={task.derivedStatus || task.status || 'pending'}>
                    {task.derivedStatus || task.status || 'pending'}
                  </StatusPill>
                </Link>
              ))}
            </div>
          ) : (
            <EmptyState
              title="No open tasks"
              description="Tasks will appear here once they are assigned in the tenant workspace."
            />
          )}
        </DashboardPanel>

        <DashboardPanel
          eyebrow="Applications"
          title="Recent applications"
          description="Latest applicant records and current status."
        >
          {applications.length ? (
            <div className="space-y-3">
              {applications.map((item) => (
                <Link
                  key={String(item._id || item.id)}
                  href="/tenant/applications"
                  className="flex items-start justify-between gap-3 rounded-2xl border border-slate-100 bg-white p-4 transition hover:bg-slate-50/70"
                >
                  <div>
                    <p className="text-sm font-semibold text-slate-900">
                      {item.studentId?.fullName ||
                        item.studentId?.name ||
                        item.leadId?.fullName ||
                        'Applicant'}
                    </p>
                    <p className="mt-1 text-sm text-slate-500">
                      {formatDateTime(item.updatedAt || item.createdAt)}
                    </p>
                  </div>
                  <StatusPill tone={item.status || 'application'}>
                    {String(item.status || 'application').replace(/_/g, ' ')}
                  </StatusPill>
                </Link>
              ))}
            </div>
          ) : (
            <EmptyState
              title="No applications yet"
              description="Application records will appear here once leads are moved into the admissions workflow."
            />
          )}
        </DashboardPanel>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <TenantCalendarPanel eventCounts={eventCounts} agendaItems={agendaItems} />

        <DashboardPanel
          eyebrow="Performance"
          title="Branch leaderboard"
          description="Top-performing branches by visible lead volume."
        >
          {branchPerformance.length ? (
            <div className="space-y-3">
              {branchPerformance.map((branch, index) => (
                <div
                  key={`${branch.branchName || 'branch'}-${index}`}
                  className="flex items-center justify-between rounded-2xl border border-slate-100 bg-white p-4"
                >
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-900 text-sm font-semibold text-white">
                      {index + 1}
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-slate-900">
                        {branch.branchName || 'Unnamed branch'}
                      </p>
                      <p className="text-sm text-slate-500">
                        {toNumber(branch.leads).toLocaleString()} leads
                      </p>
                    </div>
                  </div>
                  <StatusPill tone="indigo">active</StatusPill>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState
              title="No branch insight yet"
              description="Branch performance appears once leads are grouped by branch."
            />
          )}
        </DashboardPanel>
      </div>
    </div>

    <div className="space-y-6 2xl:col-span-4">
      <DashboardPanel
        eyebrow="Activity"
        title="Notifications & Activity"
        description="Recent alerts and tenant-level updates."
      >
        <DashboardTimeline
          items={activityItems}
          emptyTitle="No recent activity"
          emptyDescription="Recent notifications and workflow changes will appear here."
        />
      </DashboardPanel>

      <DashboardPanel
        eyebrow="Pipeline"
        title="Admission pipeline"
        description="Stage pressure and operational bottlenecks."
      >
        <DashboardBarList
          items={pipelineRows.map((item) => ({ ...item, tone: 'indigo' as const }))}
          emptyTitle="No pipeline records"
          emptyDescription="Lead stages will appear once visible records enter the workflow."
        />
      </DashboardPanel>

      <DashboardPanel
        eyebrow="Applications"
        title="Application stages"
        description="Top status categories across visible applications."
      >
        <DashboardBarList
          items={stageBreakdown.map((item) => ({ ...item, tone: 'violet' as const }))}
          emptyTitle="No status data yet"
          emptyDescription="Application status distribution will appear here."
        />
      </DashboardPanel>

      <DashboardPanel
        eyebrow="HR Snapshot"
        title="Team snapshot"
        description="Live attendance and availability."
      >
        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-2xl bg-slate-50 p-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Present
            </p>
            <p className="mt-2 text-3xl font-semibold tracking-tight text-slate-900">
              {canViewAttendance ? presentToday : '--'}
            </p>
          </div>
          <div className="rounded-2xl bg-slate-50 p-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              On leave
            </p>
            <p className="mt-2 text-3xl font-semibold tracking-tight text-slate-900">
              {canViewLeave || canViewAttendance ? leaveToday : '--'}
            </p>
          </div>
        </div>
      </DashboardPanel>

      <DashboardPanel
        eyebrow="Insights"
        title="Top lead sources"
        description="Top origin channels from visible lead records."
      >
        <div className="mb-4 flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-slate-500">
          <Activity className="h-4 w-4" />
          Conversion discovery channels
        </div>
        <DashboardBarList
          items={leadSources.map((item) => ({ ...item, tone: 'teal' as const }))}
          emptyTitle="No source insight yet"
          emptyDescription="Lead source breakdown appears after visible leads capture source metadata."
        />
      </DashboardPanel>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 2xl:grid-cols-1">
        <DashboardPanel
          eyebrow="Geography"
          title="Top destination countries"
          description="Most requested destinations in current scope."
        >
          <div className="mb-4 flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-slate-500">
            <Globe2 className="h-4 w-4" />
            Study destinations
          </div>
          <DashboardBarList
            items={topCountries.map((item) => ({ ...item, tone: 'sky' as const }))}
            emptyTitle="No country trend yet"
            emptyDescription="Preferred destination countries will appear here."
          />
        </DashboardPanel>

        <DashboardPanel
          eyebrow="Programs"
          title="Top course interests"
          description="Most searched or selected academic paths."
        >
          <div className="mb-4 flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-slate-500">
            <BookOpen className="h-4 w-4" />
            Academic demand
          </div>
          <DashboardBarList
            items={topCourses.map((item) => ({ ...item, tone: 'amber' as const }))}
            emptyTitle="No course trend yet"
            emptyDescription="Course preferences will appear here once records include academic intent."
          />
        </DashboardPanel>
      </div>
    </div>
  </div>
);

export default function TenantAdminDashboard() {
  const {
    user,
    hasTenantWorkspace,
    isLoading: workspaceAccessLoading,
  } = useTenantWorkspaceAccess();

  const selectedBranchId = useSelectedBranchId();
  const latestRequestRef = useRef(0);

  const [data, setData] = useState<TenantDashboardData>(EMPTY_DATA);
  const [loading, setLoading] = useState(true);
  const [secondaryLoading, setSecondaryLoading] = useState(false);
  const [error, setError] = useState('');
  const [warnings, setWarnings] = useState<string[]>([]);

  const canViewFollowUps = hasPermission(user, 'followups', 'view');
  const canViewApplications = hasPermission(user, 'applications', 'view');
  const canViewUsers = hasPermission(user, 'users', 'view');
  const canViewNotifications = hasPermission(user, 'notifications', 'view');
  const canViewTasks = hasPermission(user, 'tasks', 'view');
  const canViewAccounting = hasPermission(user, 'accounting', 'view');
  const canViewAttendance = hasPermission(user, 'attendance', 'view');
  const canViewLeave = hasPermission(user, 'leave', 'view');

  const branchParams = useMemo(
    () => (selectedBranchId ? { branchId: selectedBranchId } : {}),
    [selectedBranchId]
  );

  const loadDashboard = useCallback(async () => {
    if (!hasTenantWorkspace) {
      setData(EMPTY_DATA);
      setLoading(false);
      return;
    }

    const requestId = Date.now();
    latestRequestRef.current = requestId;

    setLoading(true);
    setSecondaryLoading(false);
    setError('');
    setWarnings([]);

    const criticalRequests = [
      {
        label: 'dashboard metrics',
        request: dashboardAPI.getDashboardStats(branchParams),
      },
      {
        label: 'follow-up summary',
        request: canViewFollowUps
          ? leadAPI.getFollowUpSummary(branchParams)
          : Promise.resolve(null),
      },
      {
        label: 'follow-up queue',
        request: canViewFollowUps
          ? leadAPI.getDueFollowUps(branchParams)
          : Promise.resolve(null),
      },
    ];

    const secondaryRequests = [
      {
        label: 'applications',
        request: canViewApplications
          ? applicationAPI.list({ ...branchParams, limit: 10 })
          : Promise.resolve(null),
      },
      {
        label: 'users',
        request: canViewUsers
          ? authAPI.getUsers({ ...branchParams, compact: 'dashboard' })
          : Promise.resolve(null),
      },
      {
        label: 'notifications',
        request: canViewNotifications
          ? notificationAPI.getNotifications({ limit: 8 })
          : Promise.resolve(null),
      },
      {
        label: 'tasks',
        request: canViewTasks
          ? taskAPI.getTasks(branchParams)
          : Promise.resolve(null),
      },
      {
        label: 'pipeline',
        request: leadAPI.getPipeline(branchParams),
      },
      {
        label: 'invoices',
        request: canViewAccounting
          ? invoiceAPI.getInvoices(branchParams)
          : Promise.resolve(null),
      },
      {
        label: 'attendance',
        request: canViewAttendance
          ? attendanceAPI.getAttendance({ ...branchParams, date: todayKey })
          : Promise.resolve(null),
      },
      {
        label: 'leave',
        request: canViewLeave
          ? leaveAPI.getLeaves({
            ...branchParams,
            status: 'approved',
            from: todayKey,
            to: todayKey,
          })
          : Promise.resolve(null),
      },
    ];

    try {
      const criticalSettled = await Promise.allSettled(
        criticalRequests.map((item) => item.request)
      );

      if (latestRequestRef.current !== requestId) return;

      setData({
        ...EMPTY_DATA,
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
              overdue:
                criticalSettled[2].value?.data?.data?.overdue || [],
              dueToday:
                criticalSettled[2].value?.data?.data?.dueToday || [],
              upcoming:
                criticalSettled[2].value?.data?.data?.upcoming || [],
              pending:
                criticalSettled[2].value?.data?.data?.pending || [],
            }
            : EMPTY_DATA.dueFollowUps,
      });

      setWarnings(
        criticalSettled
          .map((result, index) =>
            result.status === 'rejected' ? criticalRequests[index].label : null
          )
          .filter((value): value is string => Boolean(value))
      );

      setLoading(false);
      setSecondaryLoading(true);

      const secondarySettled = await Promise.allSettled(
        secondaryRequests.map((item) => item.request)
      );

      if (latestRequestRef.current !== requestId) return;

      setData((current) => ({
        ...current,
        applications:
          secondarySettled[0].status === 'fulfilled'
            ? toArray(secondarySettled[0].value?.data?.data)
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
        pipeline:
          secondarySettled[4].status === 'fulfilled'
            ? secondarySettled[4].value?.data?.data || EMPTY_DATA.pipeline
            : EMPTY_DATA.pipeline,
        invoices:
          secondarySettled[5].status === 'fulfilled'
            ? secondarySettled[5].value?.data?.data?.invoices ||
            secondarySettled[5].value?.data?.data ||
            []
            : [],
        attendance:
          secondarySettled[6].status === 'fulfilled'
            ? secondarySettled[6].value?.data?.data || {
              records: [],
              usersOnLeave: [],
            }
            : { records: [], usersOnLeave: [] },
        leaves:
          secondarySettled[7].status === 'fulfilled'
            ? secondarySettled[7].value?.data?.data || []
            : [],
      }));

      const secondaryWarningLabels = secondarySettled
        .map((result, index) =>
          result.status === 'rejected' ? secondaryRequests[index].label : null
        )
        .filter((value): value is string => Boolean(value));

      setWarnings((current) =>
        Array.from(new Set([...current, ...secondaryWarningLabels]))
      );
    } catch (requestError) {
      if (latestRequestRef.current !== requestId) return;
      setError(
        getApiErrorMessage(requestError, 'Failed to load the tenant dashboard.')
      );
      setData(EMPTY_DATA);
    } finally {
      if (latestRequestRef.current === requestId) {
        setLoading(false);
        setSecondaryLoading(false);
      }
    }
  }, [
    branchParams,
    canViewApplications,
    canViewAttendance,
    canViewAccounting,
    canViewFollowUps,
    canViewLeave,
    canViewNotifications,
    canViewTasks,
    canViewUsers,
    hasTenantWorkspace,
  ]);

  useEffect(() => {
    if (!workspaceAccessLoading) {
      void loadDashboard();
    }
  }, [loadDashboard, workspaceAccessLoading]);

  useEffect(() => {
    const handleDashboardRefresh = () => {
      void loadDashboard();
    };

    window.addEventListener('dashboard:refresh', handleDashboardRefresh);

    return () => {
      window.removeEventListener('dashboard:refresh', handleDashboardRefresh);
    };
  }, [loadDashboard]);

  const remindersDue =
    toNumber(data.counts.overdue) + toNumber(data.counts.dueToday);

  const tasksDueToday = toArray(data.tasks).filter(
    (task) =>
      String(task?.dueDate || '').slice(0, 10) === todayKey &&
      task?.status !== 'completed'
  ).length;

  const presentToday = toArray(data.attendance?.records).filter((record) =>
    ['present', 'late'].includes(record.status)
  ).length;

  const leaveToday =
    toArray(data.attendance?.usersOnLeave).length || toArray(data.leaves).length;

  const pipelineRows = toArray(data.pipeline.stages)
    .map((stage: PipelineStage) => ({
      label: stage.label || stage.key,
      value: toNumber(data.pipeline.pipeline?.[stage.key]?.count),
    }))
    .filter((item) => item.value > 0)
    .slice(0, 6);

  const eventCounts = useMemo(
    () =>
      [...toArray(data.dueFollowUps?.overdue), ...toArray(data.tasks)].reduce<EventCountMap>(
        (accumulator, item) => {
          const taskItem = item as TaskItem;
          const key = String(
            (item as FollowUpItem)?.scheduledAt || taskItem?.dueDate || ''
          ).slice(0, 10);

          if (key) {
            accumulator[key] = (accumulator[key] || 0) + 1;
          }

          return accumulator;
        },
        {}
      ),
    [data.dueFollowUps?.overdue, data.tasks]
  );

  const followUpRows = toArray(data.dueFollowUps?.overdue)
    .concat(toArray(data.dueFollowUps?.dueToday))
    .slice(0, 6)
    .map((item) => ({
      id: String(item._id || item.leadId || item.scheduledAt),
      title: item.leadName || 'Unnamed lead',
      detail: `${item.mobile || item.phone || item.email || 'No contact'} · ${formatDateOnly(
        item.scheduledAt
      )}`,
      dateValue: item.scheduledAt,
      tone: item.urgency || item.status || 'pending',
      href: item.leadId ? `/tenant/leads/${item.leadId}` : '/tenant/follow-ups',
      assignedTo: item.assignedCounsellor?.name || 'Unassigned',
    }));

  const applications = toArray(data.applications).slice(0, 5);
  const tasks = toArray(data.tasks).slice(0, 5);
  const notifications = toArray(data.notifications).slice(0, 5);

  const agendaItems = [
    ...followUpRows.map((row) => ({
      id: row.id,
      title: row.title,
      subtitle: row.assignedTo,
      dateValue: row.dateValue,
      tone: row.tone,
      href: row.href,
    })),
    ...tasks.map((task) => ({
      id: `task-${String(task._id || task.id)}`,
      title: task.title || 'Task',
      subtitle: task.assignedTo?.name || 'Assigned team member',
      dateValue: task.dueDate,
      tone: task.derivedStatus || task.status || 'pending',
      href: '/tenant/tasks',
    })),
  ];

  const activityItems = notifications.map((item) => ({
    id: String(item._id || item.id || item.createdAt || item.title),
    title: item.title || 'Workspace notification',
    description: item.message || 'A tenant notification was recorded.',
    timestamp: item.createdAt ? formatDateTime(item.createdAt) : 'Recently',
    tone: item.type || 'system',
    href: item.link || '/tenant/reminders',
  }));

  const allPipelineLeads: LeadItem[] = Object.values(
    data.pipeline?.pipeline || {}
  ).flatMap((entry: { count: number; leads: LeadItem[] }) =>
    toArray(entry?.leads)
  );

  const allApplicationRelatedItems: Array<ApplicationItem | LeadItem> = [
    ...allPipelineLeads,
    ...applications,
  ];

  const stageBreakdown = Object.entries(data.stats.applicationsByStatus || {})
    .map(([label, value]) => ({
      label: label.replace(/_/g, ' '),
      value: toNumber(value),
    }))
    .sort((left, right) => right.value - left.value)
    .slice(0, 5);

  const topCountries = countByKeys(allApplicationRelatedItems, [
    'preferredCountry',
    'destinationCountry',
    'country',
  ]);

  const topCourses = countByKeys(allApplicationRelatedItems, [
    'selectedCourse.name',
    'courseName',
    'preferredCourse',
    'program.name',
  ]);

  const leadSources = countByKeys(allPipelineLeads, [
    'leadSource',
    'source',
    'sourceName',
  ]);

  const branchPerformance = toArray(data.stats?.branchPerformance)
    .sort(
      (left: BranchPerformanceItem, right: BranchPerformanceItem) =>
        toNumber(right.leads) - toNumber(left.leads)
    )
    .slice(0, 3);

  const pendingInvoices = toArray(data.invoices).filter(
    (invoice: InvoiceItem) => invoice.status === 'pending'
  ).length;

  const alertCards = [
    remindersDue ? `${remindersDue} reminders need attention.` : '',
    leaveToday ? `${leaveToday} staff members are unavailable today.` : '',
    pendingInvoices ? `${pendingInvoices} invoices are still pending.` : '',
  ].filter(Boolean);

  if (workspaceAccessLoading || loading) {
    return <DashboardSkeletonPage />;
  }

  if (!hasTenantWorkspace) {
    return <TenantWorkspaceFallback />;
  }

  if (error) {
    return <ErrorState message={error} onRetry={loadDashboard} />;
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50/80 via-white to-slate-100/60">
      <div className="mx-auto max-w-[1920px] px-6 py-8 sm:px-8 lg:px-12">
        {secondaryLoading ? (
          <div className="mb-8 rounded-3xl border border-sky-200/60 bg-sky-50/80 backdrop-blur-sm px-6 py-4 text-sm text-slate-700 shadow-lg">
            <div className="flex items-center gap-3">
              <div className="h-5 w-5 animate-spin rounded-full border-2 border-sky-500/30 border-t-sky-500" />
              Refreshing operational analytics...
            </div>
          </div>
        ) : null}

        {warnings.length ? (
          <div className="mb-8 rounded-3xl border border-amber-200/60 bg-amber-50/80 backdrop-blur-sm px-6 py-4 text-sm text-amber-900 shadow-lg">
            <div className="flex items-center gap-3">
              <AlertTriangle className="h-5 w-5 text-amber-600" />
              <div>
                <p className="font-semibold text-amber-900">Limited Functionality</p>
                <p className="mt-1 text-amber-700">Some secondary widgets are unavailable: {warnings.join(', ')}.</p>
              </div>
            </div>
          </div>
        ) : null}

        <div className="space-y-8">
          <HeaderSection
            user={user as DashboardUser}
            selectedBranchId={selectedBranchId}
            remindersDue={remindersDue}
            alertCards={alertCards}
            pendingInvoices={pendingInvoices}
          />

          <KpiSection
            stats={data.stats}
            counts={data.counts}
            presentToday={presentToday}
            tasksDueToday={tasksDueToday}
            remindersDue={remindersDue}
            canViewAttendance={canViewAttendance}
          />

          <MainGrid
            followUpRows={followUpRows}
            pipelineRows={pipelineRows}
            tasks={tasks}
            applications={applications}
            eventCounts={eventCounts}
            agendaItems={agendaItems}
            activityItems={activityItems}
            canViewAttendance={canViewAttendance}
            presentToday={presentToday}
            canViewLeave={canViewLeave}
            leaveToday={leaveToday}
            leadSources={leadSources}
            topCountries={topCountries}
            topCourses={topCourses}
            branchPerformance={branchPerformance}
            stageBreakdown={stageBreakdown}
          />
        </div>
      </div>
    </div>
  );
}