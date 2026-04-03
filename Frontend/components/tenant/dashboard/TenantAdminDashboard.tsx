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
  Users,
  Workflow,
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
import { WORKSPACE_BRANCH_EVENT, getSelectedBranchId } from '@/services/workspace';

const TenantCalendarPanel = dynamic(() => import('./TenantCalendarPanel'));

const EMPTY_DATA = {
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

const toArray = <T,>(value: T[] | undefined | null): T[] => (Array.isArray(value) ? value : []);
const toNumber = (value: unknown) => {
  const numeric = Number(value ?? 0);
  return Number.isFinite(numeric) ? numeric : 0;
};
const todayKey = new Date().toISOString().slice(0, 10);
const formatDateOnly = (value?: string) => {
  if (!value) return 'Not scheduled';
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? 'Not scheduled' : parsed.toLocaleDateString();
};
const getGreeting = () => {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
};
const countByKeys = (items: any[], keys: string[]) => {
  const counts = new Map<string, number>();
  items.forEach((item) => {
    const value = keys
      .map((key) => key.split('.').reduce<any>((current, part) => current?.[part], item))
      .find(Boolean);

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
    return () => window.removeEventListener(WORKSPACE_BRANCH_EVENT, handleBranchChange);
  }, []);

  return selectedBranchId;
};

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
      { label: 'dashboard metrics', request: dashboardAPI.getDashboardStats(branchParams) },
      { label: 'follow-up summary', request: canViewFollowUps ? leadAPI.getFollowUpSummary(branchParams) : Promise.resolve(null) },
      { label: 'follow-up queue', request: canViewFollowUps ? leadAPI.getDueFollowUps(branchParams) : Promise.resolve(null) },
    ];

    const secondaryRequests = [
      { label: 'applications', request: canViewApplications ? applicationAPI.list({ ...branchParams, limit: 10 }) : Promise.resolve(null) },
      { label: 'users', request: canViewUsers ? authAPI.getUsers({ ...branchParams, compact: 'dashboard' }) : Promise.resolve(null) },
      { label: 'notifications', request: canViewNotifications ? notificationAPI.getNotifications({ limit: 8 }) : Promise.resolve(null) },
      { label: 'tasks', request: canViewTasks ? taskAPI.getTasks(branchParams) : Promise.resolve(null) },
      { label: 'pipeline', request: leadAPI.getPipeline(branchParams) },
      { label: 'invoices', request: canViewAccounting ? invoiceAPI.getInvoices(branchParams) : Promise.resolve(null) },
      { label: 'attendance', request: canViewAttendance ? attendanceAPI.getAttendance({ ...branchParams, date: todayKey }) : Promise.resolve(null) },
      { label: 'leave', request: canViewLeave ? leaveAPI.getLeaves({ ...branchParams, status: 'approved', from: todayKey, to: todayKey }) : Promise.resolve(null) },
    ];

    try {
      const criticalSettled = await Promise.allSettled(criticalRequests.map((item) => item.request));
      if (latestRequestRef.current !== requestId) return;

      setData({
        ...EMPTY_DATA,
        stats: criticalSettled[0].status === 'fulfilled' ? criticalSettled[0].value?.data?.data || {} : {},
        counts: criticalSettled[1].status === 'fulfilled' ? criticalSettled[1].value?.data?.data?.counts || {} : {},
        dueFollowUps: criticalSettled[2].status === 'fulfilled'
          ? {
              overdue: criticalSettled[2].value?.data?.data?.overdue || [],
              dueToday: criticalSettled[2].value?.data?.data?.dueToday || [],
              upcoming: criticalSettled[2].value?.data?.data?.upcoming || [],
              pending: criticalSettled[2].value?.data?.data?.pending || [],
            }
          : EMPTY_DATA.dueFollowUps,
      });
      setWarnings(
        criticalSettled
          .map((result, index) => (result.status === 'rejected' ? criticalRequests[index].label : null))
          .filter(Boolean) as string[]
      );
      setLoading(false);
      setSecondaryLoading(true);

      const secondarySettled = await Promise.allSettled(secondaryRequests.map((item) => item.request));
      if (latestRequestRef.current !== requestId) return;

      setData((current: any) => ({
        ...current,
        applications: secondarySettled[0].status === 'fulfilled' ? toArray(secondarySettled[0].value?.data?.data) : [],
        users: secondarySettled[1].status === 'fulfilled' ? secondarySettled[1].value?.data?.data?.users || [] : [],
        notifications: secondarySettled[2].status === 'fulfilled' ? secondarySettled[2].value?.data?.data?.notifications || [] : [],
        tasks: secondarySettled[3].status === 'fulfilled' ? secondarySettled[3].value?.data?.data?.tasks || [] : [],
        pipeline: secondarySettled[4].status === 'fulfilled' ? secondarySettled[4].value?.data?.data || EMPTY_DATA.pipeline : EMPTY_DATA.pipeline,
        invoices: secondarySettled[5].status === 'fulfilled' ? secondarySettled[5].value?.data?.data?.invoices || secondarySettled[5].value?.data?.data || [] : [],
        attendance: secondarySettled[6].status === 'fulfilled' ? secondarySettled[6].value?.data?.data || { records: [], usersOnLeave: [] } : { records: [], usersOnLeave: [] },
        leaves: secondarySettled[7].status === 'fulfilled' ? secondarySettled[7].value?.data?.data || [] : [],
      }));

      const secondaryWarningLabels = secondarySettled
        .map((result, index) => (result.status === 'rejected' ? secondaryRequests[index].label : null))
        .filter((value): value is string => Boolean(value));

      setWarnings((current) => Array.from(new Set([...current, ...secondaryWarningLabels])));
    } catch (requestError) {
      if (latestRequestRef.current !== requestId) return;
      setError(getApiErrorMessage(requestError, 'Failed to load the tenant dashboard.'));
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
      loadDashboard();
    }
  }, [loadDashboard, workspaceAccessLoading]);

  const remindersDue = toNumber(data.counts.overdue) + toNumber(data.counts.dueToday);
  const tasksDueToday = toArray(data.tasks).filter((task: any) => String(task?.dueDate || '').slice(0, 10) === todayKey && task?.status !== 'completed').length;
  const presentToday = toArray(data.attendance?.records).filter((record: any) => ['present', 'late'].includes(record.status)).length;
  const leaveToday = toArray(data.attendance?.usersOnLeave).length || toArray(data.leaves).length;
  const pipelineRows = toArray(data.pipeline?.stages)
    .map((stage: any) => ({
      label: stage.label || stage.key,
      value: toNumber(data.pipeline?.pipeline?.[stage.key]?.count),
    }))
    .filter((item) => item.value > 0)
    .slice(0, 6);
  const eventCounts = useMemo(
    () =>
      [...toArray(data.dueFollowUps?.overdue), ...toArray(data.tasks)].reduce<Record<string, number>>(
        (accumulator, item: any) => {
          const key = String(item?.scheduledAt || item?.dueDate || '').slice(0, 10);
          if (key) accumulator[key] = (accumulator[key] || 0) + 1;
          return accumulator;
        },
        {}
      ),
    [data.dueFollowUps?.overdue, data.tasks]
  );
  const followUpRows = toArray(data.dueFollowUps?.overdue)
    .concat(toArray(data.dueFollowUps?.dueToday))
    .slice(0, 6)
    .map((item: any) => ({
      id: String(item._id || item.leadId || item.scheduledAt),
      title: item.leadName || 'Unnamed lead',
      detail: `${item.mobile || item.phone || item.email || 'No contact'} · ${formatDateOnly(item.scheduledAt)}`,
      dateValue: item.scheduledAt,
      tone: item.urgency || item.status || 'pending',
      href: item.leadId ? `/tenant/leads/${item.leadId}` : '/tenant/follow-ups',
      assignedTo: item.assignedCounsellor?.name || 'Unassigned',
    }));
  const applications = toArray(data.applications).slice(0, 5);
  const tasks = toArray(data.tasks).slice(0, 5);
  const notifications = toArray(data.notifications).slice(0, 5);
  const agendaItems = [...followUpRows, ...tasks.map((task: any) => ({
    id: `task-${task._id || task.id}`,
    title: task.title || 'Task',
    subtitle: task.assignedTo?.name || 'Assigned team member',
    dateValue: task.dueDate,
    tone: task.derivedStatus || task.status || 'pending',
    href: '/tenant/tasks',
  }))];
  const activityItems = notifications.map((item: any) => ({
    id: String(item._id || item.id || item.createdAt || item.title),
    title: item.title || 'Workspace notification',
    description: item.message || 'A tenant notification was recorded.',
    timestamp: item.createdAt ? formatDateTime(item.createdAt) : 'Recently',
    tone: item.type || 'system',
    href: item.link || '/tenant/reminders',
  }));
  const stageBreakdown = Object.entries(data.stats.applicationsByStatus || {})
    .map(([label, value]) => ({ label: label.replace(/_/g, ' '), value: toNumber(value) }))
    .sort((left, right) => right.value - left.value)
    .slice(0, 5);
  const topCountries = countByKeys(
    [...Object.values(data.pipeline?.pipeline || {}).flatMap((entry: any) => toArray(entry?.leads)), ...applications],
    ['preferredCountry', 'destinationCountry', 'country']
  );
  const topCourses = countByKeys(
    [...Object.values(data.pipeline?.pipeline || {}).flatMap((entry: any) => toArray(entry?.leads)), ...applications],
    ['selectedCourse.name', 'courseName', 'preferredCourse', 'program.name']
  );
  const leadSources = countByKeys(
    Object.values(data.pipeline?.pipeline || {}).flatMap((entry: any) => toArray(entry?.leads)),
    ['leadSource', 'source', 'sourceName']
  );
  const branchPerformance = toArray(data.stats.branchPerformance)
    .sort((left: any, right: any) => toNumber(right.leads) - toNumber(left.leads))
    .slice(0, 3);
  const alertCards = [
    remindersDue ? `${remindersDue} reminders need attention.` : '',
    leaveToday ? `${leaveToday} staff members are unavailable today.` : '',
    toArray(data.invoices).filter((invoice: any) => invoice.status === 'pending').length
      ? `${toArray(data.invoices).filter((invoice: any) => invoice.status === 'pending').length} invoices are still pending.`
      : '',
  ].filter(Boolean);

  if (workspaceAccessLoading || loading) return <DashboardSkeletonPage />;
  if (!hasTenantWorkspace) return <TenantWorkspaceFallback />;
  if (error) return <ErrorState message={error} onRetry={loadDashboard} />;

  return (
    <div className="space-y-6">
      {secondaryLoading ? (
        <div className="rounded-[1.5rem] border border-sky-200 bg-[linear-gradient(135deg,#eff6ff_0%,#f8fafc_100%)] px-4 py-3 text-sm text-slate-700 shadow-sm">
          Refreshing operational detail widgets...
        </div>
      ) : null}
      {warnings.length ? (
        <div className="rounded-[1.5rem] border border-amber-200 bg-[linear-gradient(135deg,#fff7ed_0%,#fffbeb_100%)] px-4 py-3 text-sm text-amber-900 shadow-sm">
          Some secondary widgets are unavailable right now: {warnings.join(', ')}.
        </div>
      ) : null}

      <DashboardHero
        eyebrow="Tenant Command Center"
        title={`${getGreeting()}, ${user?.name || 'team'}`}
        description={
          selectedBranchId
            ? 'This dashboard is filtered to the active branch scope. Follow-ups, finance, tasks, and team insights reflect the selected branch only.'
            : 'Track leads, follow-ups, applications, billing, and team momentum from one responsive operations surface.'
        }
        actions={
          <>
            <Link href="/tenant/leads/create" className="inline-flex items-center gap-2 rounded-[1.1rem] bg-slate-950 px-4 py-3 text-sm font-semibold text-white transition hover:bg-slate-800">
              Add Lead
            </Link>
            <Link href="/tenant/follow-ups" className="inline-flex items-center gap-2 rounded-[1.1rem] border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50">
              Add Follow-up
            </Link>
            <Link href="/tenant/tasks" className="inline-flex items-center gap-2 rounded-[1.1rem] border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50">
              Create Task
            </Link>
          </>
        }
        metrics={[
          { label: 'Role', value: formatRoleLabel(user?.primaryRoleKey || user?.role || ''), helper: 'Permission-aware workspace visibility' },
          { label: 'Workspace', value: selectedBranchId ? 'Branch scope' : 'Tenant scope', helper: selectedBranchId || 'All accessible branches' },
          { label: 'Alerts', value: remindersDue, helper: alertCards[0] || 'No urgent queue blockers detected.' },
        ]}
        aside={
          <div className="rounded-[1.7rem] border border-slate-200/90 bg-white/92 p-5 shadow-[0_24px_80px_rgba(15,23,42,0.08)]">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-[0.68rem] font-semibold uppercase tracking-[0.22em] text-slate-500">Today at a glance</p>
                <p className="mt-2 text-2xl font-semibold tracking-[-0.04em] text-slate-950">{formatRoleLabel(user?.primaryRoleKey || user?.role || '')}</p>
              </div>
              <div className="rounded-2xl bg-slate-950 px-3 py-2 text-sm font-semibold text-white">
                {selectedBranchId ? 'Branch' : 'Tenant'}
              </div>
            </div>
            <div className="mt-4 space-y-3">
              {alertCards.length ? alertCards.map((item) => (
                <div key={item} className="flex items-start gap-3 rounded-[1.1rem] bg-slate-50 px-3 py-3 text-sm text-slate-700">
                  <AlertTriangle className="mt-0.5 h-4 w-4 text-amber-500" />
                  <span>{item}</span>
                </div>
              )) : (
                <div className="rounded-[1.1rem] bg-emerald-50 px-3 py-3 text-sm text-emerald-700">
                  No critical blockers are visible in the current workspace.
                </div>
              )}
            </div>
          </div>
        }
      />

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4 2xl:grid-cols-8">
        <DashboardKpiCard tone="sky" icon={Users} label="Total Leads" value={toNumber(data.stats.totalLeads).toLocaleString()} helper="Live tenant lead count" href="/tenant/leads" />
        <DashboardKpiCard tone="amber" icon={BellRing} label="Active Follow-ups" value={(toNumber(data.counts.pending) + toNumber(data.counts.overdue)).toLocaleString()} helper="Pending plus overdue touchpoints" href="/tenant/follow-ups" />
        <DashboardKpiCard tone="emerald" icon={GraduationCap} label="Converted Students" value={toNumber(data.stats.totalStudents).toLocaleString()} helper="Qualified records already converted" href="/tenant/students" />
        <DashboardKpiCard tone="indigo" icon={Workflow} label="Applications in Progress" value={toNumber(data.stats.totalApplications).toLocaleString()} helper="Applicant records inside the pipeline" href="/tenant/applications" />
        <DashboardKpiCard tone="teal" icon={CreditCard} label="Revenue" value={formatCurrency(data.stats.revenue || 0)} helper="Invoice value inside visible scope" href="/tenant/cash-received" />
        <DashboardKpiCard tone="violet" icon={Users} label="Staff online" value={canViewAttendance ? presentToday.toLocaleString() : '--'} helper={canViewAttendance ? 'Present or late staff records today' : 'Attendance access required'} href="/tenant/attendance" />
        <DashboardKpiCard tone="rose" icon={Clock3} label="Tasks due today" value={tasksDueToday.toLocaleString()} helper="Open tasks with a due date today" href="/tenant/tasks" />
        <DashboardKpiCard tone="slate" icon={CalendarDays} label="Reminders due" value={remindersDue.toLocaleString()} helper="Overdue plus today’s reminders" href="/tenant/reminders" />
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <DashboardPanel className="xl:col-span-2" eyebrow="Operations Grid" title="Follow-up queue" description="The most urgent follow-ups in the visible workspace.">
          {followUpRows.length ? (
            <div className="space-y-3">
              {followUpRows.map((row) => (
                <Link key={row.id} href={row.href} className="flex flex-col gap-3 rounded-[1.25rem] border border-slate-100 bg-[linear-gradient(180deg,#ffffff_0%,#f8fbff_100%)] p-4 transition hover:border-slate-200">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold text-slate-950">{row.title}</p>
                      <p className="mt-1 text-sm text-slate-500">{row.detail}</p>
                    </div>
                    <StatusPill tone={row.tone}>{String(row.tone).replace(/_/g, ' ')}</StatusPill>
                  </div>
                  <div className="text-xs font-medium uppercase tracking-[0.14em] text-slate-400">
                    Assigned to {row.assignedTo}
                  </div>
                </Link>
              ))}
            </div>
          ) : (
            <EmptyState title="No urgent follow-ups" description="The follow-up queue is clear in the current scope." />
          )}
        </DashboardPanel>

        <DashboardPanel eyebrow="Alerts" title="Notifications and reminders" description="Recent alerts and tenant-level updates.">
          {notifications.length ? (
            <div className="space-y-3">
              {notifications.map((item: any) => (
                <Link key={item._id || item.id} href={item.link || '/tenant/reminders'} className="block rounded-[1.2rem] border border-slate-100 bg-[linear-gradient(180deg,#ffffff_0%,#f8fbff_100%)] p-4">
                  <p className="text-sm font-semibold text-slate-950">{item.title || 'Notification'}</p>
                  <p className="mt-1 text-sm text-slate-500">{item.message || 'Workspace update available.'}</p>
                  <p className="mt-3 text-xs uppercase tracking-[0.16em] text-slate-400">{formatDateTime(item.createdAt)}</p>
                </Link>
              ))}
            </div>
          ) : (
            <EmptyState title="No active notifications" description="Tenant alerts and reminder events will appear here as soon as they are generated." />
          )}
        </DashboardPanel>

        <DashboardPanel eyebrow="Pipeline" title="Admission pipeline" description="Stage pressure and operational bottlenecks across visible leads.">
          <DashboardBarList items={pipelineRows.map((item) => ({ ...item, tone: 'indigo' as const }))} emptyTitle="No pipeline records" emptyDescription="Lead stages will appear once visible records enter the workflow." />
        </DashboardPanel>

        <DashboardPanel eyebrow="Tasks" title="Upcoming tasks" description="Operational follow-through across the tenant team.">
          {tasks.length ? (
            <div className="space-y-3">
              {tasks.map((task: any) => (
                <Link key={task._id || task.id} href="/tenant/tasks" className="flex items-start justify-between gap-3 rounded-[1.2rem] border border-slate-100 bg-white p-4">
                  <div>
                    <p className="text-sm font-semibold text-slate-950">{task.title || 'Task'}</p>
                    <p className="mt-1 text-sm text-slate-500">{task.assignedTo?.name || 'Assigned team member'} · {formatDateOnly(task.dueDate)}</p>
                  </div>
                  <StatusPill tone={task.derivedStatus || task.status || 'pending'}>{task.derivedStatus || task.status || 'pending'}</StatusPill>
                </Link>
              ))}
            </div>
          ) : (
            <EmptyState title="No open tasks" description="Tasks will appear here once they are assigned in the tenant workspace." />
          )}
        </DashboardPanel>

        <DashboardPanel eyebrow="Applications" title="Recent applications" description="Latest applicant records and current status.">
          {applications.length ? (
            <div className="space-y-3">
              {applications.map((item: any) => (
                <Link key={item._id || item.id} href="/tenant/applications" className="flex items-start justify-between gap-3 rounded-[1.2rem] border border-slate-100 bg-white p-4">
                  <div>
                    <p className="text-sm font-semibold text-slate-950">{item.studentId?.fullName || item.studentId?.name || item.leadId?.fullName || 'Applicant'}</p>
                    <p className="mt-1 text-sm text-slate-500">{formatDateTime(item.updatedAt || item.createdAt)}</p>
                  </div>
                  <StatusPill tone={item.status || 'application'}>{String(item.status || 'application').replace(/_/g, ' ')}</StatusPill>
                </Link>
              ))}
            </div>
          ) : (
            <EmptyState title="No applications yet" description="Application records will appear here once leads are moved into the admissions workflow." />
          )}
        </DashboardPanel>

        <DashboardPanel eyebrow="Insights" title="Application stage bottlenecks" description="Current pressure across visible application statuses.">
          <DashboardBarList items={stageBreakdown.map((item) => ({ ...item, tone: 'amber' as const }))} emptyTitle="No stage pressure yet" emptyDescription="Application bottlenecks will show here once applicant statuses are available." />
        </DashboardPanel>
      </div>

      <div className="grid gap-6 xl:grid-cols-[1.2fr_0.8fr]">
        <TenantCalendarPanel eventCounts={eventCounts} agendaItems={agendaItems} />
        <DashboardPanel eyebrow="Activity" title="Recent activity timeline" description="Applications, notifications, and operational updates in order.">
          <DashboardTimeline items={activityItems} emptyTitle="No recent activity" emptyDescription="Recent notifications and workflow changes will appear here." />
        </DashboardPanel>
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <DashboardPanel eyebrow="HR Snapshot" title="Attendance today" description="Live attendance count inside the visible workspace.">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-[1.2rem] bg-slate-50 p-4">
              <p className="text-[0.68rem] font-semibold uppercase tracking-[0.2em] text-slate-500">Present</p>
              <p className="mt-2 text-3xl font-semibold tracking-[-0.04em] text-slate-950">{canViewAttendance ? presentToday : '--'}</p>
            </div>
            <div className="rounded-[1.2rem] bg-slate-50 p-4">
              <p className="text-[0.68rem] font-semibold uppercase tracking-[0.2em] text-slate-500">On leave</p>
              <p className="mt-2 text-3xl font-semibold tracking-[-0.04em] text-slate-950">{canViewLeave || canViewAttendance ? leaveToday : '--'}</p>
            </div>
          </div>
        </DashboardPanel>

        <DashboardPanel eyebrow="Insight Panel" title="Top countries" description="Most visible destination preferences.">
          <DashboardBarList items={topCountries.map((item) => ({ ...item, tone: 'sky' as const }))} emptyTitle="No country insight yet" emptyDescription="Destination data will populate once leads or applications capture preferred countries." />
        </DashboardPanel>

        <DashboardPanel eyebrow="Insight Panel" title="Lead source performance" description="Top origin channels from visible lead records.">
          <DashboardBarList items={leadSources.map((item) => ({ ...item, tone: 'teal' as const }))} emptyTitle="No source insight yet" emptyDescription="Lead source breakdown appears after visible leads capture source metadata." />
        </DashboardPanel>
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        <DashboardPanel eyebrow="Insight Panel" title="Top courses" description="Programs most often attached to visible records.">
          <DashboardBarList items={topCourses.map((item) => ({ ...item, tone: 'violet' as const }))} emptyTitle="No course insight yet" emptyDescription="Course insight appears once records include program or course information." />
        </DashboardPanel>

        <DashboardPanel eyebrow="Insight Panel" title="Most active branch" description="Branch performance based on visible lead movement.">
          {branchPerformance.length ? (
            <div className="space-y-3">
              {branchPerformance.map((branch: any) => (
                <div key={branch.branchId || branch.branchName} className="rounded-[1.2rem] border border-slate-100 bg-white p-4">
                  <p className="text-sm font-semibold text-slate-950">{branch.branchName || 'Unassigned'}</p>
                  <p className="mt-1 text-sm text-slate-500">{toNumber(branch.leads)} leads · {toNumber(branch.converted)} converted</p>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState title="No branch insight yet" description="Branch performance appears when enough scoped lead records are available." />
          )}
        </DashboardPanel>
      </div>

      <div className="flex justify-end">
        <button type="button" onClick={loadDashboard} className="inline-flex items-center gap-2 rounded-[1.1rem] border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50">
          <RefreshCw className="h-4 w-4" />
          Refresh dashboard
        </button>
      </div>
    </div>
  );
}
