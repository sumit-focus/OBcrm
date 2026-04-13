'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  Clock3,
  FilePlus2,
  GraduationCap,
  RefreshCw,
  ShieldAlert,
  UserCog,
  Users,
  Wallet,
  Workflow,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  DataTableSurface,
  InlineStats,
  SectionCard,
  SectionHeader,
} from '@/components/app/design-system';
import {
  EmptyState,
  ErrorState,
  LoadingState,
  MetricCard,
  StatusPill,
  formatCurrency,
  formatDateTime,
  formatRoleLabel,
  getLeadStageLabel,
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
  studentAPI,
} from '@/services/api';
import { getApiErrorMessage } from '@/services/apiUtils';
import {
  canCreateStudents,
  hasPermission,
  isLeadershipUser,
  normalizeRoleKey,
} from '@/services/access';
import {
  getSelectedBranchId,
  WORKSPACE_BRANCH_EVENT,
} from '@/services/workspace';
import FollowupTable from './FollowupTable';
import StudentTable from './StudentTable';

const FALLBACK_WORKSPACE = {
  stats: {},
  pipeline: { stages: [], pipeline: {} },
  followUpSummary: { counts: {} },
  dueFollowUps: { overdue: [], dueToday: [], upcoming: [], pending: [] },
  completedFollowUps: [],
  recentLeads: [],
  students: [],
  applications: [],
  users: [],
  notifications: [],
  unreadCount: 0,
};

const toNumber = (value) => {
  const numericValue = Number(value ?? 0);
  return Number.isFinite(numericValue) ? numericValue : 0;
};

const toArray = (value) => (Array.isArray(value) ? value : []);

const getLeadName = (lead) =>
  lead?.fullName ||
  lead?.name ||
  `${lead?.firstName || ''} ${lead?.lastName || ''}`.trim() ||
  'Unnamed lead';

const getStudentName = (student) =>
  student?.fullName ||
  `${student?.firstName || ''} ${student?.lastName || ''}`.trim() ||
  'Unnamed student';

const getApplicationStudentName = (application) =>
  application?.studentId?.fullName ||
  application?.studentId?.name ||
  'Unknown student';

const getSafeTimestamp = (value) => {
  const timestamp = new Date(value || '').getTime();
  return Number.isNaN(timestamp) ? 0 : timestamp;
};

const dedupeRows = (items = []) => {
  const seen = new Set();
  return items.filter((item) => {
    const key = item?._id || `${item?.leadId || 'lead'}-${item?.scheduledAt || item?.createdAt || ''}`;
    if (seen.has(key)) {
      return false;
    }
    seen.add(key);
    return true;
  });
};

const buildDueRows = (payload = {}) => ({
  overdue: dedupeRows(payload.overdue || []).sort(
    (left, right) => getSafeTimestamp(left?.scheduledAt) - getSafeTimestamp(right?.scheduledAt)
  ),
  dueToday: dedupeRows(payload.dueToday || []).sort(
    (left, right) => getSafeTimestamp(left?.scheduledAt) - getSafeTimestamp(right?.scheduledAt)
  ),
  upcoming: dedupeRows(payload.upcoming || []).sort(
    (left, right) => getSafeTimestamp(left?.scheduledAt) - getSafeTimestamp(right?.scheduledAt)
  ),
  pending: dedupeRows(payload.pending || []).sort(
    (left, right) => getSafeTimestamp(left?.scheduledAt) - getSafeTimestamp(right?.scheduledAt)
  ),
});

const buildQuickActions = ({
  user,
  canManageUsers,
  canViewSettings,
  canCreateLead,
  canAssignLead,
  canCreateFollowUps,
  canCreateApplication,
  canViewApplications,
  canViewAccounting,
}) => {
  const actions = [];

  if (canCreateLead) {
    actions.push({
      label: 'Add Lead',
      href: '/tenant/leads/create',
      description: 'Start a new intake record and move it into the workflow.',
    });
  }

  if (canAssignLead) {
    actions.push({
      label: 'Assign Lead',
      href: '/tenant/leads',
      description: 'Open the lead queue and distribute ownership.',
    });
  }

  if (canCreateFollowUps) {
    actions.push({
      label: 'Create Follow-up',
      href: '/tenant/follow-ups',
      description: 'Schedule or complete touchpoints from the live queue.',
    });
  }

  if (canCreateStudents(user)) {
    actions.push({
      label: 'Create Student',
      href: '/tenant/students',
      description: 'Capture a student record once a lead is qualified or converted.',
    });
  }

  if (canCreateApplication || canViewApplications) {
    actions.push({
      label: 'Create Application',
      href: '/tenant/applications',
      description: 'Move approved students into the applicant pipeline.',
    });
  }

  if (canManageUsers) {
    actions.push({
      label: 'Manage Users',
      href: '/tenant/users',
      description: 'Adjust staff access, branches, and operational roles.',
    });
  }

  if (canViewSettings) {
    actions.push({
      label: 'Workflow Settings',
      href: '/tenant/settings',
      description: 'Review tenant-wide workspace and workflow configuration.',
    });
  }

  if (canViewAccounting) {
    actions.push({
      label: 'Billing Queue',
      href: '/tenant/cash-received',
      description: 'Open invoices and financial follow-through in this tenant.',
    });
  }

  return actions.slice(0, 8);
};

const QueueList = ({ items, emptyText, renderItem }) => {
  if (!items.length) {
    return <p className="text-sm text-slate-500">{emptyText}</p>;
  }

  return <div className="space-y-3">{items.map(renderItem)}</div>;
};

const FeedList = ({ items }) => {
  if (!items.length) {
    return (
      <EmptyState
        title="No recent activity"
        description="Recent workflow changes will appear here once leads, follow-ups, students, or applications move."
      />
    );
  }

  return (
    <div className="space-y-3">
      {items.map((item) => {
        const content = (
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition hover:border-slate-300">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-slate-900">{item.title}</p>
                <p className="mt-1 text-sm text-slate-600">{item.detail}</p>
              </div>
              <StatusPill tone={item.tone || 'new'}>{item.category}</StatusPill>
            </div>
            <p className="mt-3 text-xs text-slate-500">{formatDateTime(item.timestamp)}</p>
          </div>
        );

        return item.href ? (
          <Link href={item.href} key={item.id}>
            {content}
          </Link>
        ) : (
          <div key={item.id}>{content}</div>
        );
      })}
    </div>
  );
};

const useSelectedBranchId = () => {
  const [selectedBranchId, setSelectedBranchId] = useState('');

  useEffect(() => {
    setSelectedBranchId(getSelectedBranchId());

    const handleBranchChange = (event) => {
      setSelectedBranchId(event?.detail?.branchId || getSelectedBranchId());
    };

    window.addEventListener(WORKSPACE_BRANCH_EVENT, handleBranchChange);

    return () => {
      window.removeEventListener(WORKSPACE_BRANCH_EVENT, handleBranchChange);
    };
  }, []);

  return selectedBranchId;
};

export default function WorkflowWorkspace() {
  const {
    user,
    hasTenantWorkspace,
    isLoading: workspaceAccessLoading,
  } = useTenantWorkspaceAccess();
  const selectedBranchId = useSelectedBranchId();
  const [workspace, setWorkspace] = useState(FALLBACK_WORKSPACE);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [partialWarnings, setPartialWarnings] = useState([]);

  const roleKey = normalizeRoleKey(user);
  const leadershipView = isLeadershipUser(user);
  const financeView = roleKey === 'accountant' && !leadershipView;
  const applicationView = roleKey === 'application_officer' && !leadershipView;
  const canViewLeads = hasPermission(user, 'leads', 'view');
  const canCreateLead = hasPermission(user, 'leads', 'create');
  const canAssignLead = hasPermission(user, 'leads', 'assign');
  const canViewFollowUps = hasPermission(user, 'followups', 'view');
  const canCreateFollowUps = hasPermission(user, 'followups', 'create');
  const canViewApplications = hasPermission(user, 'applications', 'view');
  const canCreateApplication = hasPermission(user, 'applications', 'create');
  const canViewUsers = hasPermission(user, 'users', 'view');
  const canViewNotifications = hasPermission(user, 'notifications', 'view');
  const canViewSettings = hasPermission(user, 'settings', 'view');
  const canViewAccounting = hasPermission(user, 'accounting', 'view');
  const canViewStudents = canCreateStudents(user);

  const loadWorkspace = useCallback(async () => {
    if (!hasTenantWorkspace) {
      setWorkspace(FALLBACK_WORKSPACE);
      setError('');
      setPartialWarnings([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError('');

    const branchParams = selectedBranchId ? { branchId: selectedBranchId } : {};
    const requestDescriptors = [
      {
        key: 'stats',
        label: 'dashboard metrics',
        request: dashboardAPI.getDashboardStats(branchParams),
      },
      {
        key: 'pipeline',
        label: 'lead pipeline',
        request: canViewLeads ? leadAPI.getPipeline(branchParams) : Promise.resolve(null),
      },
      {
        key: 'followUpSummary',
        label: 'follow-up summary',
        request: canViewFollowUps
          ? leadAPI.getFollowUpSummary(branchParams)
          : Promise.resolve(null),
      },
      {
        key: 'dueFollowUps',
        label: 'due follow-ups',
        request: canViewFollowUps
          ? leadAPI.getDueFollowUps(branchParams)
          : Promise.resolve(null),
      },
      {
        key: 'completedFollowUps',
        label: 'completed follow-ups',
        request: canViewFollowUps
          ? leadAPI.getFollowUps({ ...branchParams, status: 'completed', limit: 6 })
          : Promise.resolve(null),
      },
      {
        key: 'recentLeads',
        label: 'recent leads',
        request: canViewLeads
          ? leadAPI.getLeads({ ...branchParams, limit: 6 })
          : Promise.resolve(null),
      },
      {
        key: 'students',
        label: 'student queue',
        request: canViewStudents
          ? studentAPI.getStudents({ ...branchParams, compact: 'dashboard', limit: 6 })
          : Promise.resolve(null),
      },
      {
        key: 'applications',
        label: 'applications',
        request: canViewApplications
          ? applicationAPI.list(branchParams)
          : Promise.resolve(null),
      },
      {
        key: 'users',
        label: 'team members',
        request: canViewUsers
          ? authAPI.getUsers({ ...branchParams, compact: 'dashboard' })
          : Promise.resolve(null),
      },
      {
        key: 'notifications',
        label: 'notifications',
        request: canViewNotifications
          ? notificationAPI.getNotifications({ limit: 6 })
          : Promise.resolve(null),
      },
    ];

    try {
      const results = await Promise.allSettled(
        requestDescriptors.map((descriptor) => descriptor.request)
      );

      const responseMap = requestDescriptors.reduce((accumulator, descriptor, index) => {
        const result = results[index];
        accumulator[descriptor.key] = result.status === 'fulfilled' ? result.value : null;
        return accumulator;
      }, {});

      const warnings = results
        .map((result, index) =>
          result.status === 'rejected' ? requestDescriptors[index].label : null
        )
        .filter(Boolean);

      const stats = responseMap.stats?.data?.data || {};
      const pipeline = responseMap.pipeline?.data?.data || { stages: [], pipeline: {} };
      const followUpSummary =
        responseMap.followUpSummary?.data?.data || { counts: {} };
      const dueFollowUps = buildDueRows(responseMap.dueFollowUps?.data?.data || {});
      const completedFollowUps =
        responseMap.completedFollowUps?.data?.data?.followUps || [];
      const recentLeads = responseMap.recentLeads?.data?.data?.leads || [];
      const students = responseMap.students?.data?.data?.students || [];
      const applications = Array.isArray(responseMap.applications?.data?.data)
        ? responseMap.applications.data.data
        : [];
      const users = responseMap.users?.data?.data?.users || [];
      const notificationsPayload = responseMap.notifications?.data?.data || {};

      if (
        !Object.keys(stats).length &&
        !recentLeads.length &&
        !students.length &&
        !applications.length &&
        !notificationsPayload.notifications?.length
      ) {
        setError(
          warnings.length
            ? `The dashboard could not load: ${warnings.join(', ')}.`
            : 'The dashboard is unavailable right now.'
        );
      }

      setWorkspace({
        stats,
        pipeline,
        followUpSummary,
        dueFollowUps,
        completedFollowUps,
        recentLeads,
        students,
        applications,
        users,
        notifications: notificationsPayload.notifications || [],
        unreadCount: toNumber(notificationsPayload.unreadCount),
      });
      setPartialWarnings(warnings);
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, 'Failed to load dashboard workspace.'));
      setWorkspace(FALLBACK_WORKSPACE);
      setPartialWarnings([]);
    } finally {
      setLoading(false);
    }
  }, [
    canViewApplications,
    canViewFollowUps,
    canViewLeads,
    canViewNotifications,
    canViewStudents,
    canViewUsers,
    hasTenantWorkspace,
    selectedBranchId,
  ]);

  useEffect(() => {
    if (!workspaceAccessLoading) {
      loadWorkspace();
    }
  }, [loadWorkspace, workspaceAccessLoading]);

  const stageRows = useMemo(() => {
    const stages = toArray(workspace.pipeline?.stages);
    const pipeline = workspace.pipeline?.pipeline || {};
    const totalLeads = Math.max(toNumber(workspace.stats?.totalLeads), 1);

    return stages.map((stage) => {
      const count = toNumber(pipeline?.[stage.key]?.count);
      return {
        key: stage.key,
        label: stage.label || getLeadStageLabel(stage.key),
        count,
        ratio: Math.round((count / totalLeads) * 100),
        leads: pipeline?.[stage.key]?.leads || [],
      };
    });
  }, [workspace.pipeline, workspace.stats?.totalLeads]);

  const bottlenecks = useMemo(
    () =>
      [...stageRows]
        .sort((left, right) => right.count - left.count)
        .filter((row) => row.count > 0)
        .slice(0, 3),
    [stageRows]
  );

  const followUpCounts = workspace.followUpSummary?.counts || {};
  const activeFollowUps =
    toNumber(followUpCounts.pending) + toNumber(followUpCounts.overdue);
  const newLeadsCount = toNumber(
    workspace.pipeline?.pipeline?.new?.count || workspace.pipeline?.pipeline?.enquiry?.count
  );
  const convertedCount = toArray(workspace.stats?.branchPerformance).reduce(
    (sum, item) => sum + toNumber(item?.converted),
    0
  );
  const totalLeads = toNumber(workspace.stats?.totalLeads);
  const conversionRate = totalLeads
    ? `${Math.round((convertedCount / totalLeads) * 100)}%`
    : '0%';
  const totalStudents = toNumber(workspace.stats?.totalStudents);
  const totalApplications = toNumber(workspace.stats?.totalApplications);
  const applicationCoverage = totalStudents
    ? `${Math.round((totalApplications / totalStudents) * 100)}%`
    : '0%';

  const flattenedLeads = useMemo(
    () => stageRows.flatMap((row) => row.leads || []),
    [stageRows]
  );

  const teamWorkload = useMemo(() => {
    const aggregates = new Map();

    const ensureRow = (id, name, role = '') => {
      if (!aggregates.has(id)) {
        aggregates.set(id, {
          id,
          name,
          role,
          leads: 0,
          pending: 0,
          overdue: 0,
          completed: 0,
        });
      }

      return aggregates.get(id);
    };

    toArray(workspace.users).forEach((member) => {
      const memberId = String(member?._id || member?.id || '');
      if (!memberId) {
        return;
      }

      ensureRow(
        memberId,
        member?.name || 'Unnamed team member',
        member?.primaryRoleKey || member?.role || ''
      );
    });

    flattenedLeads.forEach((lead) => {
      const assignee = lead?.assignedCounsellor;
      const assigneeId = String(assignee?._id || assignee || 'unassigned');
      const row = ensureRow(
        assigneeId,
        assignee?.name || 'Unassigned',
        assignee?.primaryRoleKey || assignee?.role || ''
      );
      row.leads += 1;
    });

    const followUpRows = [
      ...toArray(workspace.dueFollowUps?.overdue),
      ...toArray(workspace.dueFollowUps?.dueToday),
      ...toArray(workspace.dueFollowUps?.upcoming),
      ...toArray(workspace.completedFollowUps),
    ];

    followUpRows.forEach((row) => {
      const assignee = row?.assignedCounsellor;
      const assigneeId = String(assignee?._id || assignee || 'unassigned');
      const aggregateRow = ensureRow(
        assigneeId,
        assignee?.name || 'Unassigned',
        assignee?.primaryRoleKey || assignee?.role || ''
      );

      if (row?.status === 'completed') {
        aggregateRow.completed += 1;
      } else if (row?.status === 'overdue') {
        aggregateRow.overdue += 1;
      } else {
        aggregateRow.pending += 1;
      }
    });

    return Array.from(aggregates.values())
      .filter((row) => row.leads || row.pending || row.overdue || row.completed)
      .sort((left, right) => {
        const rightLoad = right.leads + right.pending + right.overdue;
        const leftLoad = left.leads + left.pending + left.overdue;
        return rightLoad - leftLoad;
      })
      .slice(0, 8);
  }, [flattenedLeads, workspace.completedFollowUps, workspace.dueFollowUps, workspace.users]);

  const heroStats = useMemo(
    () =>
      [
        {
          label: leadershipView ? 'Converted Leads' : 'Converted In Scope',
          value: convertedCount.toLocaleString(),
          helper: `${conversionRate} lead-to-student conversion`,
        },
        {
          label: canViewApplications ? 'Application Coverage' : 'Unread Alerts',
          value: canViewApplications
            ? applicationCoverage
            : workspace.unreadCount.toLocaleString(),
          helper: canViewApplications
            ? 'Student records with applications'
            : 'Unread notifications in this workspace',
        },
        {
          label: canViewFollowUps ? 'Follow-up Pressure' : 'Visible Stage Count',
          value: canViewFollowUps
            ? toNumber(followUpCounts.overdue).toLocaleString()
            : stageRows.filter((row) => row.count > 0).length.toLocaleString(),
          helper: canViewFollowUps
            ? 'Overdue touchpoints blocking flow'
            : 'Workflow stages currently active',
        },
      ].filter(Boolean),
    [
      applicationCoverage,
      canViewApplications,
      canViewFollowUps,
      conversionRate,
      convertedCount,
      followUpCounts.overdue,
      leadershipView,
      stageRows,
      workspace.unreadCount,
    ]
  );

  const metricCards = useMemo(() => {
    const cards = [];

    if (canViewLeads) {
      cards.push({
        label: leadershipView ? 'Total Leads' : 'My Leads',
        value: toNumber(workspace.stats?.totalLeads).toLocaleString(),
        helper: leadershipView
          ? 'Visible across the current workspace scope'
          : 'Assigned or branch-scoped lead records',
        icon: Users,
        accent: 'bg-slate-900',
      });
      cards.push({
        label: leadershipView ? 'New Leads' : 'New In Scope',
        value: newLeadsCount.toLocaleString(),
        helper: 'Still at the first workflow stage',
        icon: FilePlus2,
        accent: 'bg-sky-600',
      });
    }

    if (canViewFollowUps) {
      cards.push({
        label: leadershipView ? 'Active Follow-ups' : 'My Active Follow-ups',
        value: activeFollowUps.toLocaleString(),
        helper: 'Pending and overdue touchpoints',
        icon: CalendarClock,
        accent: 'bg-amber-500',
      });
      cards.push({
        label: 'Overdue Follow-ups',
        value: toNumber(followUpCounts.overdue).toLocaleString(),
        helper: 'Need attention now',
        icon: AlertCircle,
        accent: 'bg-rose-600',
      });
    }

    if (canViewStudents) {
      cards.push({
        label: leadershipView ? 'Students' : 'Students In Scope',
        value: toNumber(workspace.stats?.totalStudents).toLocaleString(),
        helper: 'Converted and managed student records',
        icon: GraduationCap,
        accent: 'bg-emerald-600',
      });
    }

    if (canViewApplications) {
      cards.push({
        label: applicationView ? 'Applications' : 'Applicants / Applications',
        value: toNumber(workspace.stats?.totalApplications).toLocaleString(),
        helper: 'Records in the admissions workflow',
        icon: ClipboardList,
        accent: 'bg-indigo-600',
      });
    }

    if (canViewUsers) {
      cards.push({
        label: 'Team Members',
        value: toArray(workspace.users).length.toLocaleString(),
        helper: 'Users visible in the current workspace scope',
        icon: UserCog,
        accent: 'bg-violet-600',
      });
    }

    if (canViewAccounting) {
      cards.push({
        label: financeView ? 'Collected Revenue' : 'Revenue',
        value: formatCurrency(workspace.stats?.revenue || 0),
        helper: 'Paid invoice value in scope',
        icon: Wallet,
        accent: 'bg-teal-600',
      });
    }

    return cards.slice(0, leadershipView ? 7 : 6);
  }, [
    activeFollowUps,
    applicationView,
    canViewAccounting,
    canViewApplications,
    canViewFollowUps,
    canViewLeads,
    canViewStudents,
    canViewUsers,
    financeView,
    followUpCounts.overdue,
    leadershipView,
    newLeadsCount,
    workspace.stats,
    workspace.users,
  ]);

  const quickActions = useMemo(
    () =>
      buildQuickActions({
        user,
        canManageUsers: canViewUsers,
        canViewSettings,
        canCreateLead,
        canAssignLead,
        canCreateFollowUps,
        canCreateApplication,
        canViewApplications,
        canViewAccounting,
      }),
    [
      canAssignLead,
      canCreateApplication,
      canCreateFollowUps,
      canCreateLead,
      canViewAccounting,
      canViewApplications,
      canViewSettings,
      canViewUsers,
      user,
    ]
  );

  const alerts = useMemo(() => {
    const items = [];

    if (workspace.unreadCount) {
      items.push({
        id: 'alerts-unread',
        title: `${workspace.unreadCount} unread notifications`,
        description: 'Open reminders and tenant alerts are waiting for review.',
      });
    }

    if (toNumber(followUpCounts.overdue) > 0) {
      items.push({
        id: 'alerts-overdue',
        title: `${toNumber(followUpCounts.overdue)} overdue follow-ups`,
        description: 'These contacts are outside the expected schedule.',
      });
    }

    if (toArray(workspace.followUpSummary?.leadsWithoutFutureFollowUp).length > 0) {
      items.push({
        id: 'alerts-uncovered',
        title: `${toArray(workspace.followUpSummary?.leadsWithoutFutureFollowUp).length} leads without a next step`,
        description: 'These records need another scheduled follow-up.',
      });
    }

    if (!items.length) {
      items.push({
        id: 'alerts-clear',
        title: 'Workflow is stable',
        description: 'No urgent dashboard alerts are blocking today’s operations.',
      });
    }

    return items;
  }, [followUpCounts.overdue, workspace.followUpSummary, workspace.unreadCount]);

  const recentActivity = useMemo(() => {
    const items = [];

    toArray(workspace.recentLeads).forEach((lead) => {
      items.push({
        id: `lead-${lead._id}`,
        category: 'lead',
        title: getLeadName(lead),
        detail: `New lead in ${lead.branchName || 'unassigned branch'} • ${getLeadStageLabel(
          lead.status
        )}`,
        timestamp: lead.createdAt,
        tone: lead.status || 'new',
        href: `/tenant/leads/${lead._id}`,
      });
    });

    toArray(workspace.completedFollowUps).forEach((followUp) => {
      items.push({
        id: `followup-${followUp._id}`,
        category: 'follow-up',
        title: `Follow-up completed for ${followUp.leadName}`,
        detail:
          followUp.completionNotes ||
          followUp.outcomeType?.replace(/_/g, ' ') ||
          'Follow-up marked completed',
        timestamp:
          followUp.followUp?.completedAt || followUp.completedAt || followUp.scheduledAt,
        tone: 'completed',
        href: `/tenant/leads/${followUp.leadId}`,
      });
    });

    toArray(workspace.students).forEach((student) => {
      items.push({
        id: `student-${student._id}`,
        category: 'student',
        title: getStudentName(student),
        detail: `${student.status || 'prospect'} • ${student.branchName || 'Unassigned branch'}`,
        timestamp: student.createdAt,
        tone: student.status || 'converted',
        href: `/tenant/students/${student._id}`,
      });
    });

    toArray(workspace.applications).forEach((application) => {
      items.push({
        id: `application-${application._id}`,
        category: 'application',
        title: `${getApplicationStudentName(application)} -> ${application.universityName}`,
        detail: `${application.courseName || 'Course not set'} • ${String(
          application.status || 'draft'
        ).replace(/_/g, ' ')}`,
        timestamp: application.updatedAt || application.createdAt,
        tone: application.status || 'draft',
        href: '/tenant/applications',
      });
    });

    toArray(workspace.notifications).forEach((notification) => {
      items.push({
        id: `notification-${notification._id}`,
        category: 'notification',
        title: notification.title || notification.message || 'Tenant alert',
        detail:
          notification.message ||
          notification.description ||
          'Operational update from the workspace notification feed.',
        timestamp: notification.createdAt || notification.updatedAt,
        tone: notification.type || 'system',
        href: '/tenant/follow-ups',
      });
    });

    return items
      .sort((left, right) => getSafeTimestamp(right.timestamp) - getSafeTimestamp(left.timestamp))
      .slice(0, 10);
  }, [
    workspace.applications,
    workspace.completedFollowUps,
    workspace.notifications,
    workspace.recentLeads,
    workspace.students,
  ]);

  const workspaceTitle = leadershipView
    ? 'Tenant Operations Pulse'
    : financeView
      ? 'Finance Workbench'
      : applicationView
        ? 'Admissions Workbench'
        : 'Daily Workbench';

  const workspaceDescription = leadershipView
    ? 'Track the full tenant journey from lead intake through follow-up execution, student conversion, and application progress.'
    : financeView
      ? 'Focus on the financial side of the tenant workflow while keeping an eye on operational alerts that affect collections and commissions.'
      : applicationView
        ? 'Keep student-to-application movement visible, spot stuck cases, and work the admissions queue without tenant-wide noise.'
        : 'Stay on top of your assigned leads, scheduled follow-ups, and the next actions that move clients through the workflow.';
  const showTenantWorkspaceFallback =
    !workspaceAccessLoading && !hasTenantWorkspace;

  if (showTenantWorkspaceFallback) {
    return <TenantWorkspaceFallback />;
  }

  if (loading) {
    return <LoadingState label="Loading workflow dashboard..." />;
  }

  if (error && !metricCards.length && !recentActivity.length) {
    return <ErrorState message={error} onRetry={loadWorkspace} />;
  }

  return (
    <div className="space-y-6">
      {error ? <ErrorState message={error} onRetry={loadWorkspace} /> : null}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.55fr)_minmax(320px,0.95fr)]">
        <SectionCard tone="accent">
          <SectionHeader
            eyebrow={formatRoleLabel(user?.canonicalRole || user?.primaryRoleKey || user?.role)}
            title={workspaceTitle}
            description={workspaceDescription}
            actions={
              <Button onClick={loadWorkspace} type="button" variant="outline">
                <RefreshCw className="mr-2 h-4 w-4" />
                Refresh
              </Button>
            }
          />
          <InlineStats className="mt-6" columns={3} items={heroStats} />
          {selectedBranchId ? (
            <div className="mt-6 inline-flex items-center rounded-full border border-slate-200 bg-white/70 px-3 py-1 text-xs font-semibold text-slate-700">
              Branch filter active
            </div>
          ) : null}
          {partialWarnings.length ? (
            <div className="mt-6 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
              Some widgets are using safe fallbacks because {partialWarnings.join(', ')} could not be loaded.
            </div>
          ) : null}
        </SectionCard>

        <SectionCard>
          <SectionHeader
            eyebrow="Quick Actions"
            title="Move the workflow forward"
            description="Only actions that match the current role and permission scope are shown here."
          />
          {quickActions.length ? (
            <div className="mt-6 grid gap-3">
              {quickActions.map((action) => (
                <Link
                  href={action.href}
                  key={action.label}
                  className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition hover:border-slate-300 hover:bg-slate-50"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold text-slate-900">{action.label}</p>
                      <p className="mt-1 text-sm text-slate-500">{action.description}</p>
                    </div>
                    <ArrowRight className="mt-0.5 h-4 w-4 text-slate-400" />
                  </div>
                </Link>
              ))}
            </div>
          ) : (
            <div className="mt-6">
              <EmptyState
                title="No quick actions available"
                description="The current role does not expose workflow actions on the dashboard."
              />
            </div>
          )}
        </SectionCard>
      </div>

      {metricCards.length ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4 2xl:grid-cols-6">
          {metricCards.map((card) => (
            <MetricCard
              key={card.label}
              accent={card.accent}
              helper={card.helper}
              icon={card.icon}
              label={card.label}
              value={card.value}
            />
          ))}
        </div>
      ) : null}

      {(canViewLeads || canViewApplications) ? (
        <div className="grid gap-6 xl:grid-cols-[minmax(0,1.45fr)_minmax(320px,0.95fr)]">
          <DataTableSurface>
            <SectionHeader
              eyebrow={leadershipView ? 'Lead Queues' : 'My Lead Queues'}
              title={leadershipView ? 'Workflow stage distribution' : 'Assigned workflow distribution'}
              description="Every stage count is coming from the live lead endpoint so queue movement shows up here as soon as the backend updates."
            />
            {stageRows.length ? (
              <div className="mt-6 space-y-4">
                {stageRows.map((stage) => (
                  <div key={stage.key} className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <p className="text-sm font-semibold text-slate-900">{stage.label}</p>
                        <p className="text-xs text-slate-500">{stage.count} records in this stage</p>
                      </div>
                      <StatusPill tone={stage.key}>{stage.ratio}%</StatusPill>
                    </div>
                    <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-200">
                      <div
                        className="h-full rounded-full bg-slate-900"
                        style={{ width: `${Math.max(stage.ratio, stage.count ? 8 : 0)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="mt-6">
                <EmptyState
                  title="No workflow distribution yet"
                  description="Lead stage distribution will appear here once visible records enter the workflow."
                />
              </div>
            )}
          </DataTableSurface>

          <SectionCard>
            <SectionHeader
              eyebrow="Workflow Health"
              title="Bottlenecks and conversion"
              description="Use this panel to spot where movement slows down and whether the lead system is converting into students and applications."
            />
            <div className="mt-6 space-y-4">
              <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-1">
                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                  <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
                    Lead to Student
                  </p>
                  <p className="mt-3 text-3xl font-semibold text-slate-950">{conversionRate}</p>
                  <p className="mt-2 text-sm text-slate-500">{convertedCount} converted leads in scope.</p>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                  <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
                    Application Coverage
                  </p>
                  <p className="mt-3 text-3xl font-semibold text-slate-950">{applicationCoverage}</p>
                  <p className="mt-2 text-sm text-slate-500">
                    Student records with application movement.
                  </p>
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-4">
                <p className="text-sm font-semibold text-slate-900">Current bottlenecks</p>
                <QueueList
                  emptyText="No bottlenecks detected from the current scope."
                  items={bottlenecks}
                  renderItem={(item) => (
                    <div key={item.key} className="mt-3 flex items-center justify-between gap-3 rounded-xl bg-slate-50 px-3 py-3">
                      <div>
                        <p className="text-sm font-medium text-slate-900">{item.label}</p>
                        <p className="text-xs text-slate-500">{item.count} visible records</p>
                      </div>
                      <StatusPill tone={item.key}>{item.ratio}%</StatusPill>
                    </div>
                  )}
                />
              </div>

              {canViewApplications ? (
                <div className="rounded-2xl border border-slate-200 bg-white p-4">
                  <p className="text-sm font-semibold text-slate-900">Application stage summary</p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {Object.entries(workspace.stats?.applicationsByStatus || {}).length ? (
                      Object.entries(workspace.stats?.applicationsByStatus || {}).map(([stage, count]) => (
                        <StatusPill key={stage} tone={stage}>
                          {String(stage).replace(/_/g, ' ')}: {count}
                        </StatusPill>
                      ))
                    ) : (
                      <p className="text-sm text-slate-500">No application stage activity yet.</p>
                    )}
                  </div>
                </div>
              ) : null}
            </div>
          </SectionCard>
        </div>
      ) : null}

      {canViewFollowUps ? (
        <SectionCard>
          <SectionHeader
            eyebrow="Follow-up Control"
            title={leadershipView ? 'Daily follow-up command center' : 'My follow-up control'}
            description="Today’s queue, overdue work, recently completed touchpoints, and the next scheduled wave stay together so the workflow never breaks."
          />
          <div className="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            {[
              {
                key: 'today',
                tone: 'due_today',
                title: 'Today',
                items: toArray(workspace.dueFollowUps?.dueToday).slice(0, 4),
                emptyText: 'Nothing is due today.',
              },
              {
                key: 'overdue',
                tone: 'overdue',
                title: 'Overdue',
                items: toArray(workspace.dueFollowUps?.overdue).slice(0, 4),
                emptyText: 'No overdue follow-ups.',
              },
              {
                key: 'completed',
                tone: 'completed',
                title: 'Recently Completed',
                items: toArray(workspace.completedFollowUps).slice(0, 4),
                emptyText: 'No follow-ups completed yet.',
              },
              {
                key: 'upcoming',
                tone: 'pending',
                title: 'Next Queue',
                items: toArray(workspace.dueFollowUps?.upcoming).slice(0, 4),
                emptyText: 'No future follow-ups scheduled.',
              },
            ].map((column) => (
              <div key={column.key} className="rounded-[1.5rem] border border-slate-200 bg-white p-4 shadow-sm">
                <div className="flex items-center justify-between gap-3">
                  <p className="text-sm font-semibold text-slate-900">{column.title}</p>
                  <StatusPill tone={column.tone}>{column.items.length}</StatusPill>
                </div>
                <div className="mt-4">
                  <QueueList
                    emptyText={column.emptyText}
                    items={column.items}
                    renderItem={(item) => (
                      <Link
                        className="block rounded-xl bg-slate-50 px-3 py-3 transition hover:bg-slate-100"
                        href={`/tenant/leads/${item.leadId}`}
                        key={item._id}
                      >
                        <p className="text-sm font-medium text-slate-900">{item.leadName}</p>
                        <p className="mt-1 text-xs text-slate-500">
                          {formatDateTime(
                            item.followUp?.completedAt || item.completedAt || item.scheduledAt
                          )}
                        </p>
                        {item.outcomeType ? (
                          <p className="mt-2 text-xs text-slate-600">
                            {String(item.outcomeType).replace(/_/g, ' ')}
                          </p>
                        ) : null}
                      </Link>
                    )}
                  />
                </div>
              </div>
            ))}
          </div>
        </SectionCard>
      ) : null}

      {leadershipView ? (
        <DataTableSurface>
          <SectionHeader
            eyebrow="Team Operations"
            title="Workload by counsellor / staff"
            description="Lead ownership, open follow-up load, and completed touchpoints are grouped by visible team member so operational distribution stays clear."
          />
          {teamWorkload.length ? (
            <div className="mt-6 overflow-x-auto">
              <table className="w-full min-w-[880px] text-left">
                <thead className="border-b border-slate-200 text-xs uppercase tracking-[0.2em] text-slate-500">
                  <tr>
                    <th className="pb-3">Team Member</th>
                    <th className="pb-3">Role</th>
                    <th className="pb-3">Leads</th>
                    <th className="pb-3">Pending</th>
                    <th className="pb-3">Overdue</th>
                    <th className="pb-3">Completed</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {teamWorkload.map((row) => (
                    <tr key={row.id}>
                      <td className="py-4 font-semibold text-slate-900">{row.name}</td>
                      <td className="py-4 text-sm text-slate-600">
                        {formatRoleLabel(row.role || 'team_member')}
                      </td>
                      <td className="py-4 text-sm text-slate-600">{row.leads}</td>
                      <td className="py-4 text-sm text-slate-600">{row.pending}</td>
                      <td className="py-4 text-sm text-slate-600">{row.overdue}</td>
                      <td className="py-4 text-sm text-slate-600">{row.completed}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="mt-6">
              <EmptyState
                title="No team workload available"
                description="Team operations will appear here once visible leads or follow-ups are assigned."
              />
            </div>
          )}
        </DataTableSurface>
      ) : (
        <SectionCard>
          <SectionHeader
            eyebrow="Assigned Focus"
            title="What needs movement next"
            description="This section is intentionally personal and scoped. It keeps the current role focused on visible work instead of tenant-wide analytics."
          />
          <div className="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            {[
              ['My visible leads', toNumber(workspace.stats?.totalLeads), Users],
              ['Due today', toNumber(followUpCounts.dueToday), Clock3],
              ['Overdue items', toNumber(followUpCounts.overdue), AlertCircle],
              ['Completed follow-ups', toNumber(followUpCounts.completed), CheckCircle2],
            ].map(([label, value, Icon]) => (
              <div key={label} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                <div className="flex items-center gap-3">
                  <Icon className="h-5 w-5 text-slate-500" />
                  <div>
                    <p className="text-sm font-semibold text-slate-900">{label}</p>
                    <p className="text-2xl font-semibold text-slate-950">{value.toLocaleString()}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </SectionCard>
      )}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.35fr)_minmax(0,0.95fr)]">
        {canViewFollowUps ? (
          <FollowupTable
            branchId={selectedBranchId}
            title={leadershipView ? 'Operational follow-up queue' : 'My working queue'}
            description="Use the detailed queue below for hands-on follow-up execution without leaving the dashboard."
          />
        ) : null}
        {canViewStudents ? (
          <StudentTable
            branchId={selectedBranchId}
            title="Student queue"
            description="Recent student records connected to the current workflow scope."
          />
        ) : null}
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.35fr)_minmax(320px,0.95fr)]">
        <DataTableSurface>
          <SectionHeader
            eyebrow="Recent Activity"
            title="Latest workflow updates"
            description="Leads, follow-ups, students, applications, and notifications are merged here into one operational feed."
          />
          <div className="mt-6">
            <FeedList items={recentActivity} />
          </div>
        </DataTableSurface>

        <div className="space-y-6">
          <SectionCard>
            <SectionHeader
              eyebrow="Alerts"
              title="What needs attention"
              description="Unread notifications, overdue actions, and workflow coverage gaps are surfaced here."
            />
            <div className="mt-6 space-y-3">
              {alerts.map((alert) => (
                <div
                  className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
                  key={alert.id}
                >
                  <div className="flex items-start gap-3">
                    <ShieldAlert className="mt-0.5 h-5 w-5 text-rose-500" />
                    <div>
                      <p className="text-sm font-semibold text-slate-900">{alert.title}</p>
                      <p className="mt-1 text-sm text-slate-500">{alert.description}</p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </SectionCard>

          <SectionCard>
            <SectionHeader
              eyebrow="Module Connections"
              title="Workflow map"
              description="The dashboard mirrors the actual CRM/ERP journey, not a generic analytics board."
            />
            <div className="mt-6 space-y-3">
              {[
                ['Lead intake and assignment', 'Lead counts and stage distribution are sourced from the active lead queue APIs.'],
                ['Follow-up execution', 'Due, overdue, and completed follow-ups feed both the control section and queue widgets.'],
                ['Student and application movement', 'Student totals and applicant/application records update from their live backend modules.'],
                ['Tenant controls', 'Quick actions and team operations only surface when the role has the matching permissions.'],
              ].map(([title, detail]) => (
                <div key={title} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                  <div className="flex items-start gap-3">
                    <Workflow className="mt-0.5 h-5 w-5 text-slate-500" />
                    <div>
                      <p className="text-sm font-semibold text-slate-900">{title}</p>
                      <p className="mt-1 text-sm text-slate-500">{detail}</p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </SectionCard>
        </div>
      </div>
    </div>
  );
}
