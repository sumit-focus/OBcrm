'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  BellRing,
  BookOpen,
  Clock3,
  CreditCard,
  FileText,
  Globe2,
  Layers3,
  Sparkles,
  Target,
  TrendingUp,
  UserCog,
  Users,
  Workflow,
} from 'lucide-react';
import {
  DashboardBarList,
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
import { useBranding } from '@/context/BrandingContext';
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
  BranchPerformanceItem,
  FollowUpItem,
  InvoiceItem,
  LeadItem,
  TaskItem,
  TenantDashboardData,
} from './types';

const TenantCalendarPanel = dynamic(() => import('./TenantCalendarPanel'));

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

const getNestedValue = (source: Record<string, unknown>, path: string): unknown =>
  path.split('.').reduce<unknown>((current, part) => {
    if (!current || typeof current !== 'object') return undefined;
    return (current as Record<string, unknown>)[part];
  }, source);

const countByKeys = <T extends Record<string, unknown>>(items: T[], keys: string[]) => {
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

const resolveTone = (value?: string) => {
  const normalized = String(value || '').trim().toLowerCase();
  if (['completed', 'success', 'paid', 'active', 'resolved'].includes(normalized)) {
    return 'completed';
  }
  if (['overdue', 'urgent', 'failed', 'blocked', 'lost'].includes(normalized)) {
    return 'overdue';
  }
  if (['due_today', 'pending', 'warning', 'reminder', 'upcoming'].includes(normalized)) {
    return 'due_today';
  }
  return 'pending';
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

const buildCommandActions = (user: any) =>
  [
    hasPermission(user, 'leads', 'create')
      ? {
          label: 'Add lead',
          detail: 'Capture new enquiries directly into the active tenant funnel.',
          href: '/tenant/leads/create',
          icon: Users,
        }
      : null,
    hasPermission(user, 'leads', 'assign')
      ? {
          label: 'Assign counsellor',
          detail: 'Distribute ownership and balance the counselling load quickly.',
          href: '/tenant/leads',
          icon: UserCog,
        }
      : null,
    hasPermission(user, 'followups', 'create')
      ? {
          label: 'Schedule follow-up',
          detail: 'Lock the next conversation before a warm lead cools down.',
          href: '/tenant/follow-ups',
          icon: BellRing,
        }
      : null,
    hasPermission(user, 'leads', 'edit')
      ? {
          label: 'Work lead queues',
          detail: 'Open the centralized lead queues and act from filtered operational lists.',
          href: '/tenant/leads',
          icon: Layers3,
        }
      : null,
    hasPermission(user, 'accounting', 'create')
      ? {
          label: 'Create invoice',
          detail: 'Issue finance actions without leaving the operating system.',
          href: '/tenant/cash-received',
          icon: CreditCard,
        }
      : null,
    hasPermission(user, 'documents', 'upload')
      ? {
          label: 'Upload docs',
          detail: 'Push missing application files into the next workflow stage.',
          href: '/tenant/applications',
          icon: FileText,
        }
      : null,
  ].filter(Boolean) as Array<{
    label: string;
    detail: string;
    href: string;
    icon: any;
  }>;

export default function TenantAdminDashboard() {
  const { brandName } = useBranding();
  const { user, hasTenantWorkspace, isLoading: workspaceAccessLoading } =
    useTenantWorkspaceAccess();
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
        request: canViewTasks ? taskAPI.getTasks(branchParams) : Promise.resolve(null),
      },
      { label: 'pipeline', request: leadAPI.getPipeline(branchParams) },
      {
        label: 'invoices',
        request: canViewAccounting ? invoiceAPI.getInvoices(branchParams) : Promise.resolve(null),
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
      const criticalSettled = await Promise.allSettled(criticalRequests.map((item) => item.request));
      if (latestRequestRef.current !== requestId) return;

      setData({
        ...EMPTY_DATA,
        stats:
          criticalSettled[0].status === 'fulfilled' ? criticalSettled[0].value?.data?.data || {} : {},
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
      });

      setWarnings(
        criticalSettled
          .map((result, index) => (result.status === 'rejected' ? criticalRequests[index].label : null))
          .filter((value): value is string => Boolean(value))
      );

      setLoading(false);
      setSecondaryLoading(true);

      const secondarySettled = await Promise.allSettled(secondaryRequests.map((item) => item.request));
      if (latestRequestRef.current !== requestId) return;

      setData((current) => ({
        ...current,
        applications:
          secondarySettled[0].status === 'fulfilled' ? toArray(secondarySettled[0].value?.data?.data) : [],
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
            ? secondarySettled[5].value?.data?.data?.invoices || secondarySettled[5].value?.data?.data || []
            : [],
        attendance:
          secondarySettled[6].status === 'fulfilled'
            ? secondarySettled[6].value?.data?.data || { records: [], usersOnLeave: [] }
            : { records: [], usersOnLeave: [] },
        leaves:
          secondarySettled[7].status === 'fulfilled'
            ? secondarySettled[7].value?.data?.data || []
            : [],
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
      void loadDashboard();
    }
  }, [loadDashboard, workspaceAccessLoading]);

  useEffect(() => {
    const handleDashboardRefresh = () => {
      void loadDashboard();
    };

    window.addEventListener('dashboard:refresh', handleDashboardRefresh);
    return () => window.removeEventListener('dashboard:refresh', handleDashboardRefresh);
  }, [loadDashboard]);

  const remindersDue = toNumber(data.counts.overdue) + toNumber(data.counts.dueToday);
  const allTasks = toArray(data.tasks);
  const tasksDueToday = allTasks.filter(
    (task) =>
      String(task?.dueDate || '').slice(0, 10) === todayKey &&
      String(task?.status || '').toLowerCase() !== 'completed'
  ).length;
  const overdueTasks = allTasks.filter((task) => {
    const normalizedStatus = String(task?.derivedStatus || task?.status || '').toLowerCase();
    if (normalizedStatus === 'completed') {
      return false;
    }
    if (normalizedStatus === 'overdue') {
      return true;
    }
    const dueDateKey = String(task?.dueDate || '').slice(0, 10);
    return Boolean(dueDateKey && dueDateKey < todayKey);
  }).length;
  const presentToday = toArray(data.attendance?.records).filter((record) =>
    ['present', 'late'].includes(record.status)
  ).length;
  const leaveToday = toArray(data.attendance?.usersOnLeave).length || toArray(data.leaves).length;

  const allPipelineLeads: LeadItem[] = Object.values(data.pipeline?.pipeline || {}).flatMap(
    (entry: any) => toArray(entry?.leads)
  );
  const leadsToday = allPipelineLeads.filter(
    (lead) => String(lead?.createdAt || '').slice(0, 10) === todayKey
  ).length;

  const pipelineRows = toArray((data.pipeline as any)?.queues || data.pipeline.stages)
    .map((item: any) => ({
      label: item.label || item.key,
      value: toNumber(
        typeof item.count !== 'undefined'
          ? item.count
          : (data.pipeline.pipeline as any)?.[item.key]?.count
      ),
    }))
    .filter((item) => item.value > 0)
    .slice(0, 6);

  const followUpRows = toArray(data.dueFollowUps?.overdue)
    .concat(toArray(data.dueFollowUps?.dueToday))
    .slice(0, 6)
    .map((item) => ({
      id: String(item._id || item.leadId || item.scheduledAt),
      title: item.leadName || 'Unnamed lead',
      detail: `${item.mobile || item.phone || item.email || 'No contact'} - ${formatDateOnly(
        item.scheduledAt
      )}`,
      dateValue: item.scheduledAt,
      tone: resolveTone(item.urgency || item.status || 'pending'),
      href: item.leadId ? `/tenant/leads/${item.leadId}` : '/tenant/follow-ups',
      assignedTo: item.assignedCounsellor?.name || 'Unassigned',
    }));

  const applications = toArray(data.applications).slice(0, 6);
  const tasks = allTasks.slice(0, 6);

  const eventCounts = useMemo(
    () =>
      [...toArray(data.dueFollowUps?.overdue), ...allTasks].reduce<Record<string, number>>(
        (accumulator, item) => {
          const key = String(
            (item as FollowUpItem)?.scheduledAt || (item as TaskItem)?.dueDate || ''
          ).slice(0, 10);
          if (key) {
            accumulator[key] = (accumulator[key] || 0) + 1;
          }
          return accumulator;
        },
        {}
      ),
    [data.dueFollowUps?.overdue, allTasks]
  );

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
      tone: resolveTone(task.derivedStatus || task.status || 'pending'),
      href: '/tenant/tasks',
    })),
  ];

  const activityItems = toArray(data.notifications)
    .slice(0, 5)
    .map((item) => ({
      id: String(item._id || item.id || item.createdAt || item.title),
      title: item.title || 'Workspace notification',
      description: item.message || 'A tenant notification was recorded.',
      timestamp: item.createdAt ? formatDateTime(item.createdAt) : 'Recently',
      tone: resolveTone(item.type || 'pending'),
      href: item.link || '/tenant/reminders',
    }));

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
  const leadSources = countByKeys(allPipelineLeads, ['leadSource', 'source', 'sourceName']);
  const branchPerformance = toArray(data.stats?.branchPerformance)
    .sort(
      (left: BranchPerformanceItem, right: BranchPerformanceItem) =>
        toNumber(right.leads) - toNumber(left.leads)
    )
    .slice(0, 4);

  const counsellorPerformance = useMemo(() => {
    const performanceMap = new Map<
      string,
      { label: string; value: number; converted: number; overdue: number }
    >();

    allPipelineLeads.forEach((lead) => {
      const label = String(lead.assignedCounsellor?.name || 'Unassigned').trim();
      const current = performanceMap.get(label) || {
        label,
        value: 0,
        converted: 0,
        overdue: 0,
      };

      current.value += 1;
      if (lead.convertedToStudent) {
        current.converted += 1;
      }
      current.overdue += toArray(lead.followUps).filter(
        (followUp) => String(followUp?.status || '').toLowerCase() === 'overdue'
      ).length;
      performanceMap.set(label, current);
    });

    return Array.from(performanceMap.values())
      .sort((left, right) => right.value - left.value)
      .slice(0, 5)
      .map((item) => ({
        label: item.label,
        value: item.value,
        helper: `${item.converted} converted - ${item.overdue} overdue`,
      }));
  }, [allPipelineLeads]);

  const pendingInvoices = toArray(data.invoices).filter(
    (invoice: InvoiceItem) => String(invoice.status || '').toLowerCase() === 'pending'
  ).length;
  const pendingFollowUps =
    toNumber(data.counts.pending) +
    toNumber(data.counts.dueToday) +
    toNumber(data.counts.overdue);

  const warningItems = Array.from(
    new Set([
      ...(remindersDue
        ? [`${remindersDue} reminders need attention before the next outreach cycle slips.`]
        : []),
      ...(overdueTasks
        ? [`${overdueTasks} tasks are already overdue and need operational cleanup.`]
        : []),
      ...(pendingInvoices
        ? [`${pendingInvoices} invoices are still waiting for finance action.`]
        : []),
      ...(leaveToday
        ? [`${leaveToday} team members are unavailable today, so workloads may need rebalance.`]
        : []),
      ...warnings.map(
        (item) =>
          `${item.charAt(0).toUpperCase()}${item.slice(1)} data is temporarily unavailable.`
      ),
    ])
  );

  const prioritySignals = [
    {
      label: 'Overdue follow-ups',
      value: toNumber(data.counts.overdue),
      detail: 'Students waiting for a promised touchpoint or next-step confirmation.',
      href: '/tenant/follow-ups',
      tone: toNumber(data.counts.overdue) ? 'overdue' : 'completed',
    },
    {
      label: 'Overdue tasks',
      value: overdueTasks,
      detail: 'Internal delivery commitments that are already behind schedule.',
      href: '/tenant/tasks',
      tone: overdueTasks ? 'overdue' : 'completed',
    },
    {
      label: 'Pending invoices',
      value: pendingInvoices,
      detail: 'Collections and billing records that still need finance closure.',
      href: '/tenant/cash-received',
      tone: pendingInvoices ? 'due_today' : 'completed',
    },
    {
      label: 'Staff unavailable',
      value: leaveToday,
      detail: 'Approved leave or absence affecting branch execution capacity today.',
      href: '/tenant/leave',
      tone: leaveToday ? 'due_today' : 'completed',
    },
  ].filter((item) => Number(item.value) > 0);

  const commandActions = useMemo(() => buildCommandActions(user), [user]);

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
      <div className="mx-auto max-w-[1920px] px-5 py-8 sm:px-8 lg:px-12">
        {secondaryLoading ? (
          <div className="mb-6 rounded-3xl border border-sky-200/60 bg-sky-50/80 px-5 py-4 text-sm text-slate-700 shadow-sm">
            Refreshing secondary analytics and operational side panels...
          </div>
        ) : null}

        {warnings.length ? (
          <div className="mb-6 rounded-3xl border border-amber-200/60 bg-amber-50/80 px-5 py-4 text-sm text-amber-900 shadow-sm">
            Some non-blocking widgets are running with partial data: {warnings.join(', ')}.
          </div>
        ) : null}

        <div className="space-y-6">
          <section className="brand-grid-surface px-6 py-6 sm:px-7">
            <div className="grid gap-6 xl:grid-cols-[1.22fr_0.78fr]">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="brand-chip">{brandName || 'Trust Education CRM'}</span>
                  <span className="inline-flex items-center rounded-full border border-slate-200 bg-white/90 px-3 py-1 text-[0.68rem] font-semibold uppercase tracking-[0.18em] text-slate-600">
                    {selectedBranchId ? 'Branch scope active' : 'Tenant-wide command'}
                  </span>
                  <span className="inline-flex items-center rounded-full bg-slate-950 px-3 py-1 text-[0.68rem] font-semibold uppercase tracking-[0.18em] text-white">
                    Premium workflow OS
                  </span>
                </div>

                <h1 className="mt-4 text-[clamp(2rem,1.5rem+1.35vw,3.35rem)] font-semibold tracking-[-0.055em] text-slate-950">
                  {getGreeting()}, {user?.name || 'team'}.
                </h1>
                <p className="mt-3 max-w-4xl text-sm leading-7 text-slate-600 sm:text-[0.96rem]">
                  Run intake, follow-ups, applications, documents, billing, and team execution from one
                  workflow-first operating layer that stays clear on both branch and tenant scopes.
                </p>

                <div className="mt-5 flex flex-wrap gap-3">
                  <Link
                    href="/tenant/leads/create"
                    className="inline-flex items-center gap-2 rounded-2xl bg-slate-950 px-4 py-3 text-sm font-semibold text-white transition hover:bg-slate-800"
                  >
                    Add lead
                  </Link>
                  <Link
                    href="/tenant/follow-ups"
                    className="inline-flex items-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
                  >
                    Clear follow-ups
                  </Link>
                  <Link
                    href="/tenant/cash-received"
                    className="inline-flex items-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
                  >
                    Open collections
                  </Link>
                </div>

                <div className="mt-6 grid gap-3 md:grid-cols-3">
                  <div className="brand-metric-glow rounded-[1.45rem] border border-white/80 px-4 py-4 shadow-sm">
                    <p className="text-[0.68rem] font-semibold uppercase tracking-[0.22em] text-slate-500">
                      Operator role
                    </p>
                    <p className="mt-2 text-xl font-semibold tracking-[-0.04em] text-slate-950">
                      {formatRoleLabel(user?.primaryRoleKey || user?.role || '')}
                    </p>
                    <p className="mt-2 text-xs leading-5 text-slate-500">
                      Tenant-safe permissions keep every action inside the correct workspace boundary.
                    </p>
                  </div>
                  <div className="brand-metric-glow rounded-[1.45rem] border border-white/80 px-4 py-4 shadow-sm">
                    <p className="text-[0.68rem] font-semibold uppercase tracking-[0.22em] text-slate-500">
                      Scope
                    </p>
                    <p className="mt-2 text-xl font-semibold tracking-[-0.04em] text-slate-950">
                      {selectedBranchId ? 'Branch focused' : 'Tenant overview'}
                    </p>
                    <p className="mt-2 text-xs leading-5 text-slate-500">
                      {selectedBranchId || 'All accessible branches and operational queues are visible.'}
                    </p>
                  </div>
                  <div className="brand-metric-glow rounded-[1.45rem] border border-white/80 px-4 py-4 shadow-sm">
                    <p className="text-[0.68rem] font-semibold uppercase tracking-[0.22em] text-slate-500">
                      Response pressure
                    </p>
                    <p className="mt-2 text-xl font-semibold tracking-[-0.04em] text-slate-950">
                      {remindersDue} live reminders
                    </p>
                    <p className="mt-2 text-xs leading-5 text-slate-500">
                      Keep warm leads active and stop overdue follow-ups from leaking conversion.
                    </p>
                  </div>
                </div>
              </div>

              <div className="space-y-4">
                <div className="rounded-[1.65rem] bg-slate-950 px-5 py-5 text-white shadow-[0_26px_80px_rgba(15,23,42,0.22)]">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="text-[0.68rem] font-semibold uppercase tracking-[0.24em] text-slate-300">
                        Today&apos;s operating pulse
                      </p>
                      <h2 className="mt-2 text-2xl font-semibold tracking-[-0.04em]">
                        Tenant execution brief
                      </h2>
                    </div>
                    <Sparkles className="h-5 w-5 text-amber-300" />
                  </div>
                  <div className="mt-5 grid grid-cols-3 gap-3">
                    <div className="rounded-2xl bg-white/10 px-4 py-4">
                      <p className="text-[0.68rem] font-semibold uppercase tracking-[0.18em] text-slate-300">
                        Leads today
                      </p>
                      <p className="mt-2 text-2xl font-semibold">{leadsToday}</p>
                    </div>
                    <div className="rounded-2xl bg-white/10 px-4 py-4">
                      <p className="text-[0.68rem] font-semibold uppercase tracking-[0.18em] text-slate-300">
                        Reminders
                      </p>
                      <p className="mt-2 text-2xl font-semibold">{remindersDue}</p>
                    </div>
                    <div className="rounded-2xl bg-white/10 px-4 py-4">
                      <p className="text-[0.68rem] font-semibold uppercase tracking-[0.18em] text-slate-300">
                        Pending invoices
                      </p>
                      <p className="mt-2 text-2xl font-semibold">{pendingInvoices}</p>
                    </div>
                  </div>
                </div>

                <div className="rounded-[1.65rem] border border-slate-200 bg-white/95 px-5 py-5 shadow-sm">
                  <div className="flex items-center gap-2">
                    <Sparkles className="h-4 w-4 text-amber-600" />
                    <p className="text-[0.68rem] font-semibold uppercase tracking-[0.24em] text-slate-500">
                      Watchlist
                    </p>
                  </div>
                  <div className="mt-4 space-y-3">
                    {warningItems.length ? (
                      warningItems.slice(0, 4).map((item) => (
                        <div
                          key={item}
                          className="rounded-2xl border border-amber-100 bg-amber-50/80 px-4 py-3 text-sm text-amber-900"
                        >
                          {item}
                        </div>
                      ))
                    ) : (
                      <div className="rounded-2xl border border-emerald-100 bg-emerald-50/80 px-4 py-3 text-sm text-emerald-900">
                        No critical blockers are visible. The workspace is clear for outbound follow-through.
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </section>

          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6">
            <DashboardKpiCard
              tone="sky"
              icon={Users}
              label="Leads today"
              value={leadsToday.toLocaleString()}
              helper={`${toNumber(data.stats.totalLeads).toLocaleString()} active leads in the visible workspace`}
              href="/tenant/leads"
            />
            <DashboardKpiCard
              tone="amber"
              icon={BellRing}
              label="Pending follow-ups"
              value={pendingFollowUps.toLocaleString()}
              helper="Needs outbound action, callbacks, or next-step confirmation"
              href="/tenant/follow-ups"
            />
            <DashboardKpiCard
              tone="rose"
              icon={Clock3}
              label="Overdue tasks"
              value={overdueTasks.toLocaleString()}
              helper={`${tasksDueToday.toLocaleString()} tasks are due today`}
              href="/tenant/tasks"
            />
            <DashboardKpiCard
              tone="indigo"
              icon={Workflow}
              label="Applications in motion"
              value={toNumber(data.stats.totalApplications).toLocaleString()}
              helper="Records currently active inside admissions execution"
              href="/tenant/applications"
            />
            <DashboardKpiCard
              tone="teal"
              icon={CreditCard}
              label="Cash collected"
              value={canViewAccounting ? formatCurrency(toNumber(data.stats.revenue)) : '--'}
              helper={
                canViewAccounting
                  ? `${pendingInvoices} invoices still waiting for action`
                  : 'Finance access required'
              }
              href="/tenant/cash-received"
            />
            <DashboardKpiCard
              tone="slate"
              icon={TrendingUp}
              label="Team available"
              value={canViewAttendance ? presentToday.toLocaleString() : '--'}
              helper={
                canViewAttendance
                  ? `${leaveToday.toLocaleString()} team members unavailable today`
                  : 'Attendance access required'
              }
              href="/tenant/attendance"
            />
          </div>

          <div className="grid gap-6 xl:grid-cols-[0.9fr_1.15fr_0.95fr]">
            <DashboardPanel
              eyebrow="Urgent operational items"
              title="Act before conversion slows"
              description="These queues need intervention first so the tenant stays responsive."
            >
              {prioritySignals.length ? (
                <div className="space-y-3">
                  {prioritySignals.map((signal) => (
                    <Link
                      key={`${signal.label}-${signal.href}`}
                      href={signal.href}
                      className="flex items-start justify-between gap-4 rounded-2xl border border-slate-100 bg-[linear-gradient(180deg,#ffffff_0%,#f8fbff_100%)] p-4 transition hover:-translate-y-0.5 hover:shadow-sm"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-950">{signal.label}</p>
                        <p className="mt-1 text-sm leading-6 text-slate-500">{signal.detail}</p>
                      </div>
                      <div className="flex flex-col items-end gap-2">
                        <StatusPill tone={signal.tone}>{signal.tone.replace(/_/g, ' ')}</StatusPill>
                        <p className="text-xl font-semibold tracking-[-0.04em] text-slate-950">
                          {signal.value}
                        </p>
                      </div>
                    </Link>
                  ))}
                </div>
              ) : (
                <EmptyState
                  title="No urgent operational items"
                  description="Immediate queues are under control for the current tenant scope."
                />
              )}
            </DashboardPanel>

            <DashboardPanel
              eyebrow="Workflow quick actions"
              title="Move the day forward"
              description="Shortcuts tuned to the real education operations workflow."
            >
              {commandActions.length ? (
                <div className="grid gap-3 sm:grid-cols-2">
                  {commandActions.map((action) => (
                    <Link
                      key={`${action.label}-${action.href}`}
                      href={action.href}
                      className="group rounded-[1.35rem] border border-slate-200 bg-white p-4 transition hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-sm"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-slate-950 text-white">
                          <action.icon className="h-5 w-5" />
                        </div>
                        <Sparkles className="h-4 w-4 text-slate-400 transition group-hover:text-slate-900" />
                      </div>
                      <p className="mt-4 text-sm font-semibold text-slate-950">{action.label}</p>
                      <p className="mt-2 text-sm leading-6 text-slate-500">{action.detail}</p>
                    </Link>
                  ))}
                </div>
              ) : (
                <EmptyState
                  title="No quick actions available"
                  description="Additional workflow shortcuts appear here as role permissions expand."
                />
              )}
            </DashboardPanel>

            <TenantCalendarPanel
              title="Today's operating agenda"
              description="Calendar pressure across reminders, tasks, and due execution moments."
              eventCounts={eventCounts}
              agendaItems={agendaItems}
            />
          </div>

          <div className="grid gap-6 xl:grid-cols-[0.9fr_1fr_1fr]">
            <DashboardPanel
              eyebrow="Lead Queues"
              title="Operational pressure"
              description="See which live lead queues are building up fastest."
            >
              <DashboardBarList
                items={pipelineRows.map((item) => ({ ...item, tone: 'indigo' as const }))}
                emptyTitle="No pipeline records"
                emptyDescription="Lead stages will appear once visible records enter the workflow."
              />
            </DashboardPanel>

            <DashboardPanel
              eyebrow="Follow-up queue"
              title="Priority outreach"
              description="Calls, reminders, and pending conversations that need attention."
            >
              {followUpRows.length ? (
                <div className="space-y-3">
                  {followUpRows.map((row) => (
                    <Link
                      key={row.id}
                      href={row.href}
                      className="flex items-start justify-between gap-4 rounded-2xl border border-slate-100 bg-white p-4 transition hover:bg-slate-50/80"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-950">{row.title}</p>
                        <p className="mt-1 text-sm text-slate-500">{row.detail}</p>
                        <p className="mt-3 text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-400">
                          Assigned to {row.assignedTo}
                        </p>
                      </div>
                      <StatusPill tone={row.tone}>{row.tone.replace(/_/g, ' ')}</StatusPill>
                    </Link>
                  ))}
                </div>
              ) : (
                <EmptyState
                  title="No urgent follow-ups"
                  description="The outreach queue is clear in the active tenant scope."
                />
              )}
            </DashboardPanel>

            <DashboardPanel
              eyebrow="Task execution"
              title="Delivery stack"
              description="Tasks that keep applications, documents, and finance handoffs moving."
            >
              {tasks.length ? (
                <div className="space-y-3">
                  {tasks.map((task) => (
                    <Link
                      key={String(task._id || task.id)}
                      href="/tenant/tasks"
                      className="flex items-start justify-between gap-4 rounded-2xl border border-slate-100 bg-white p-4 transition hover:bg-slate-50/80"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-950">{task.title || 'Task'}</p>
                        <p className="mt-1 text-sm text-slate-500">
                          {task.assignedTo?.name || 'Assigned team member'} - {formatDateOnly(task.dueDate)}
                        </p>
                      </div>
                      <StatusPill tone={resolveTone(task.derivedStatus || task.status || 'pending')}>
                        {String(task.derivedStatus || task.status || 'pending').replace(/_/g, ' ')}
                      </StatusPill>
                    </Link>
                  ))}
                </div>
              ) : (
                <EmptyState
                  title="No open tasks"
                  description="The execution stack will populate when tasks are assigned to the team."
                />
              )}
            </DashboardPanel>
          </div>

          <div className="grid gap-6 xl:grid-cols-[0.95fr_0.95fr_1.1fr]">
            <DashboardPanel
              eyebrow="Performance board"
              title="Branch and counsellor momentum"
              description="Measure where volume and ownership are converting best."
            >
              <div className="space-y-6">
                <div>
                  <div className="mb-4 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">
                    <Target className="h-4 w-4" />
                    Branch performance
                  </div>
                  <DashboardBarList
                    items={branchPerformance.map((branch) => ({
                      label: branch.branchName || 'Unassigned',
                      value: toNumber(branch.leads),
                      helper: `${toNumber(branch.converted)} converted - ${toNumber(branch.overdueFollowUps)} overdue follow-ups`,
                      tone: 'sky' as const,
                    }))}
                    emptyTitle="No branch insight yet"
                    emptyDescription="Branch performance will appear once lead volume is grouped."
                  />
                </div>

                <div className="border-t border-slate-100 pt-6">
                  <div className="mb-4 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">
                    <UserCog className="h-4 w-4" />
                    Counsellor performance
                  </div>
                  <DashboardBarList
                    items={counsellorPerformance.map((item) => ({
                      ...item,
                      tone: 'teal' as const,
                    }))}
                    emptyTitle="No counsellor data yet"
                    emptyDescription="Counsellor performance appears when visible leads have ownership assigned."
                  />
                </div>
              </div>
            </DashboardPanel>

            <DashboardPanel
              eyebrow="Application stages"
              title="Admissions readiness"
              description="Stage counts plus the most recent applications now in motion."
            >
              <DashboardBarList
                items={stageBreakdown.map((item) => ({ ...item, tone: 'violet' as const }))}
                emptyTitle="No status data yet"
                emptyDescription="Application status distribution will appear here."
              />

              <div className="mt-6 border-t border-slate-100 pt-6">
                <div className="mb-4 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">
                  <Workflow className="h-4 w-4" />
                  Recent applications
                </div>
                {applications.length ? (
                  <div className="space-y-3">
                    {applications.slice(0, 4).map((item) => (
                      <Link
                        key={String(item._id || item.id)}
                        href="/tenant/applications"
                        className="flex items-start justify-between gap-3 rounded-2xl border border-slate-100 bg-white p-4 transition hover:bg-slate-50/80"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-slate-950">
                            {item.studentId?.fullName || item.studentId?.name || item.leadId?.fullName || 'Applicant'}
                          </p>
                          <p className="mt-1 text-sm text-slate-500">
                            {formatDateTime(item.updatedAt || item.createdAt)}
                          </p>
                        </div>
                        <StatusPill tone={resolveTone(item.status || 'pending')}>
                          {String(item.status || 'pending').replace(/_/g, ' ')}
                        </StatusPill>
                      </Link>
                    ))}
                  </div>
                ) : (
                  <EmptyState
                    title="No recent applications"
                    description="Applications will appear here once leads enter the admissions workflow."
                  />
                )}
              </div>
            </DashboardPanel>

            <div className="space-y-6">
              <DashboardPanel
                eyebrow="Intelligence"
                title="Demand and channel signals"
                description="Where demand is coming from, where it wants to go, and what it wants to study."
              >
                <div className="space-y-6">
                  <div>
                    <div className="mb-4 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">
                      <Activity className="h-4 w-4" />
                      Lead sources
                    </div>
                    <DashboardBarList
                      items={leadSources.map((item) => ({ ...item, tone: 'teal' as const }))}
                      emptyTitle="No source signal yet"
                      emptyDescription="Lead source insights appear once visible leads carry source metadata."
                    />
                  </div>

                  <div className="grid gap-6 lg:grid-cols-2">
                    <div>
                      <div className="mb-4 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">
                        <Globe2 className="h-4 w-4" />
                        Destination countries
                      </div>
                      <DashboardBarList
                        items={topCountries.map((item) => ({ ...item, tone: 'sky' as const }))}
                        emptyTitle="No country trend yet"
                        emptyDescription="Destination demand appears here once records include geography."
                      />
                    </div>
                    <div>
                      <div className="mb-4 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">
                        <BookOpen className="h-4 w-4" />
                        Course interests
                      </div>
                      <DashboardBarList
                        items={topCourses.map((item) => ({ ...item, tone: 'amber' as const }))}
                        emptyTitle="No course trend yet"
                        emptyDescription="Program demand appears when visible records include academic intent."
                      />
                    </div>
                  </div>
                </div>
              </DashboardPanel>

              <DashboardPanel
                eyebrow="Recent activity"
                title="Alerts and movement"
                description="Notifications, workflow activity, and tenant-side changes."
              >
                <DashboardTimeline
                  items={activityItems}
                  emptyTitle="No recent activity"
                  emptyDescription="Recent notifications and workflow changes will appear here."
                />
              </DashboardPanel>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
