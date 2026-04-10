'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import {
  AlertTriangle,
  Clock3,
  Flame,
  RefreshCcw,
  Users2,
} from 'lucide-react';
import AppShell from '@/components/app/app-shell';
import LeadQuickViewDrawer from '@/components/leads/LeadQuickViewDrawer';
import DataTable from '@/components/DataTable';
import {
  EmptyState,
  ErrorState,
  LoadingState,
  MetricCard,
  StatusPill,
  formatDateTime,
  getLeadStageLabel,
} from '@/components/app/shared';
import { leadAPI } from '@/services/api';
import {
  WORKSPACE_BRANCH_EVENT,
  getSelectedBranchId,
} from '@/services/workspace';

type LeadRecord = Record<string, any>;

type LeadQueueFilters = {
  queue: string;
  priority: string;
  assignedToMe: boolean;
  hotOnly: boolean;
  dueTodayOnly: boolean;
  overdueOnly: boolean;
};

type LeadRow = LeadRecord & {
  leadName: string;
  stageKey: string;
  ownerName: string;
  collaboratorCount: number;
  nextFollowUp: LeadRecord | null;
  latestCompletedFollowUp: LeadRecord | null;
  nextAction: string;
  remarks: string;
  isHotLead: boolean;
  isLostLead: boolean;
  isConvertedLead: boolean;
  branchLabel: string;
};

type QueueSummary = {
  key: string;
  label: string;
  description: string;
  tone?: string;
  count: number;
};

const REQUIRED_QUEUES: QueueSummary[] = [
  {
    key: 'new_leads',
    label: 'New Leads',
    description: 'Fresh intake waiting for the first operational move.',
    tone: 'new',
    count: 0,
  },
  {
    key: 'unassigned_leads',
    label: 'Unassigned Leads',
    description: 'Leads without an active owner.',
    tone: 'pending',
    count: 0,
  },
  {
    key: 'assigned_leads',
    label: 'Assigned Leads',
    description: 'Owned leads currently in motion.',
    tone: 'contacted',
    count: 0,
  },
  {
    key: 'follow_ups_today',
    label: 'Follow-Ups Today',
    description: 'Leads whose next follow-up lands today.',
    tone: 'due_today',
    count: 0,
  },
  {
    key: 'overdue_follow_ups',
    label: 'Overdue Follow-Ups',
    description: 'Leads whose next follow-up is overdue.',
    tone: 'overdue',
    count: 0,
  },
  {
    key: 'interested_leads',
    label: 'Interested Leads',
    description: 'Qualified or high-intent leads moving toward application.',
    tone: 'qualified',
    count: 0,
  },
  {
    key: 'documents_pending',
    label: 'Documents Pending',
    description: 'Leads blocked on document collection.',
    tone: 'documents_pending',
    count: 0,
  },
  {
    key: 'student_converted',
    label: 'Student Converted',
    description: 'Leads already converted into student records.',
    tone: 'converted',
    count: 0,
  },
  {
    key: 'cold_leads',
    label: 'Cold Leads',
    description: 'Leads intentionally parked for later reactivation.',
    tone: 'cold',
    count: 0,
  },
  {
    key: 'lost_leads',
    label: 'Lost Leads',
    description: 'Leads closed out as lost.',
    tone: 'lost',
    count: 0,
  },
];

const resolveLeadName = (lead: LeadRecord) =>
  lead?.fullName ||
  lead?.name ||
  `${lead?.firstName || ''} ${lead?.lastName || ''}`.trim() ||
  'Unnamed lead';

const getPendingFollowUp = (lead: LeadRecord) =>
  [...(lead?.followUps || [])]
    .filter((item) => ['pending', 'overdue'].includes(String(item?.status || '').toLowerCase()))
    .sort(
      (left, right) =>
        new Date(left?.scheduledAt || 0).getTime() - new Date(right?.scheduledAt || 0).getTime()
    )[0] || null;

const getLatestCompletedFollowUp = (lead: LeadRecord) =>
  [...(lead?.followUps || [])]
    .filter((item) => String(item?.status || '').toLowerCase() === 'completed')
    .sort(
      (left, right) =>
        new Date(right?.completedAt || right?.updatedAt || 0).getTime() -
        new Date(left?.completedAt || left?.updatedAt || 0).getTime()
    )[0] || null;

const buildLeadRow = (lead: LeadRecord): LeadRow => {
  const nextFollowUp = getPendingFollowUp(lead);
  const latestCompletedFollowUp = getLatestCompletedFollowUp(lead);
  const notes = Array.isArray(lead?.notes) ? lead.notes : [];
  const latestNote = notes.length ? notes[notes.length - 1] : null;
  const nextStage = lead?.stage || lead?.status || lead?.pipelineStage || 'new';
  const collaboratorIds = Array.from(
    new Set(
      (lead?.assigneeIds || [])
        .map((assignee: any) => String(assignee?._id || assignee?.id || assignee || ''))
        .filter(Boolean)
    )
  );
  const primaryOwnerId = String(
    lead?.primaryAssigneeId?._id ||
      lead?.assignedCounsellor?._id ||
      lead?.assignedTo?._id ||
      lead?.assignedTo ||
      lead?.ownerUserId?._id ||
      ''
  );

  return {
    ...lead,
    leadName: resolveLeadName(lead),
    stageKey: nextStage,
    ownerName:
      lead?.primaryAssigneeId?.name ||
      lead?.assignedCounsellor?.name ||
      lead?.assignedTo?.name ||
      lead?.ownerUserId?.name ||
      'Unassigned',
    collaboratorCount: collaboratorIds.filter((id) => id !== primaryOwnerId).length,
    nextFollowUp,
    latestCompletedFollowUp,
    nextAction:
      nextFollowUp?.notes ||
      latestCompletedFollowUp?.completionNotes ||
      latestNote?.content ||
      'No next action recorded',
    remarks:
      latestNote?.content ||
      latestCompletedFollowUp?.completionNotes ||
      'No recent remarks',
    isHotLead: Boolean(lead?.isHot),
    isLostLead: Boolean(lead?.isLost),
    isConvertedLead: Boolean(lead?.isConverted || lead?.convertedToStudent),
    branchLabel: lead?.branchName || lead?.branchId?.name || 'No branch',
  };
};

const getFiltersFromParams = (searchParams: { get(key: string): string | null }): LeadQueueFilters => ({
  queue: searchParams.get('queue') || '',
  priority: searchParams.get('priority') || '',
  assignedToMe: searchParams.get('assignedToMe') === '1',
  hotOnly: searchParams.get('hotOnly') === '1',
  dueTodayOnly: searchParams.get('dueToday') === '1',
  overdueOnly: searchParams.get('overdue') === '1',
});

const serializeFilters = (filters: LeadQueueFilters) => {
  const params = new URLSearchParams();

  if (filters.queue) params.set('queue', filters.queue);
  if (filters.priority) params.set('priority', filters.priority);
  if (filters.assignedToMe) params.set('assignedToMe', '1');
  if (filters.hotOnly) params.set('hotOnly', '1');
  if (filters.dueTodayOnly) params.set('dueToday', '1');
  if (filters.overdueOnly) params.set('overdue', '1');

  return params;
};

const mergeQueueSummary = (rows: QueueSummary[]) => {
  const rowMap = new Map(rows.map((row) => [row.key, row]));
  return REQUIRED_QUEUES.map((queue) => ({
    ...queue,
    ...(rowMap.get(queue.key) || {}),
  }));
};

function QueueCard({
  queue,
  active,
  onClick,
}: {
  queue: QueueSummary;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-[1.5rem] border p-4 text-left shadow-sm transition ${
        active
          ? 'border-slate-900 bg-slate-900 text-white'
          : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className={`text-xs font-semibold uppercase tracking-[0.18em] ${active ? 'text-white/70' : 'text-slate-500'}`}>
            Queue
          </p>
          <p className="mt-2 text-lg font-semibold">{queue.label}</p>
        </div>
        <StatusPill tone={queue.tone || 'pending'} className={active ? 'ring-white/20' : ''}>
          {queue.count}
        </StatusPill>
      </div>
      <p className={`mt-3 text-sm leading-6 ${active ? 'text-white/80' : 'text-slate-500'}`}>
        {queue.description}
      </p>
    </button>
  );
}

export default function LeadsRoute() {
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();

  const [selectedBranchId, setSelectedBranchId] = useState('');
  const [branchScopeReady, setBranchScopeReady] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [leads, setLeads] = useState<LeadRecord[]>([]);
  const [queues, setQueues] = useState<QueueSummary[]>(REQUIRED_QUEUES);
  const [draftFilters, setDraftFilters] = useState<LeadQueueFilters>(getFiltersFromParams(searchParams));
  const [quickViewLeadId, setQuickViewLeadId] = useState('');
  const latestRequestRef = useRef(0);

  const activeFilters = useMemo(
    () => getFiltersFromParams(searchParams),
    [searchParams]
  );

  useEffect(() => {
    setDraftFilters(activeFilters);
  }, [activeFilters]);

  useEffect(() => {
    setSelectedBranchId(getSelectedBranchId());
    setBranchScopeReady(true);

    const handleBranchChange = (event: Event) => {
      const nextEvent = event as CustomEvent<{ branchId?: string }>;
      setSelectedBranchId(nextEvent?.detail?.branchId || getSelectedBranchId());
    };

    window.addEventListener(WORKSPACE_BRANCH_EVENT, handleBranchChange);
    return () => window.removeEventListener(WORKSPACE_BRANCH_EVENT, handleBranchChange);
  }, []);

  const pushFilters = useCallback(
    (nextFilters: LeadQueueFilters) => {
      const params = serializeFilters(nextFilters);
      const nextUrl = params.toString() ? `${pathname}?${params.toString()}` : pathname;
      router.replace(nextUrl);
    },
    [pathname, router]
  );

  const loadLeadWorkspace = useCallback(async () => {
    const requestId = Date.now();
    latestRequestRef.current = requestId;
    setLoading(true);
    setError('');

    const params: Record<string, string | number> = { limit: 200 };
    if (selectedBranchId) params.branchId = selectedBranchId;
    if (activeFilters.queue) params.queue = activeFilters.queue;
    if (activeFilters.priority) params.priority = activeFilters.priority;
    if (activeFilters.assignedToMe) params.assignedToMe = '1';
    if (activeFilters.hotOnly) params.hotOnly = '1';
    if (activeFilters.dueTodayOnly) params.dueToday = '1';
    if (activeFilters.overdueOnly) params.overdue = '1';

    try {
      const [leadResponse, queueResponse] = await Promise.all([
        leadAPI.getLeads(params),
        leadAPI.getQueues(params),
      ]);

      if (latestRequestRef.current !== requestId) {
        return;
      }

      setLeads(leadResponse.data?.data?.leads || []);
      setQueues(
        mergeQueueSummary(
          Array.isArray(queueResponse.data?.data?.queues) ? queueResponse.data.data.queues : []
        )
      );
    } catch (requestError: any) {
      setError(
          requestError?.response?.data?.message ||
          requestError?.message ||
          'Failed to load the lead queues.'
      );

      if (latestRequestRef.current !== requestId) {
        return;
      }

      setLeads([]);
      setQueues(REQUIRED_QUEUES);
    } finally {
      if (latestRequestRef.current !== requestId) {
        return;
      }

      setLoading(false);
    }
  }, [activeFilters, selectedBranchId]);

  useEffect(() => {
    if (!branchScopeReady) {
      return;
    }

    void loadLeadWorkspace();
  }, [branchScopeReady, loadLeadWorkspace]);

  const leadRows = useMemo<LeadRow[]>(() => leads.map(buildLeadRow), [leads]);

  const stats = useMemo(
    () => ({
      total: leadRows.length,
      pendingFollowUp: leadRows.filter((lead) => Boolean(lead.nextFollowUp)).length,
      overdueFollowUp: leadRows.filter((lead) => {
        const nextFollowUpAt = lead.nextFollowUp?.scheduledAt
          ? new Date(lead.nextFollowUp.scheduledAt).getTime()
          : 0;
        return Boolean(nextFollowUpAt && nextFollowUpAt < Date.now());
      }).length,
      hot: leadRows.filter((lead) => lead.isHotLead).length,
    }),
    [leadRows]
  );

  const activeQueue = queues.find((queue) => queue.key === activeFilters.queue) || null;

  return (
    <AppShell
      title="Lead Queues"
      description="Centralized lead operations workspace. Every lead stays in one system, and consultants work from live queues and filters instead of separate pipeline screens."
      actions={
        <>
          <button
            className="inline-flex items-center gap-2 rounded-2xl border border-slate-200/60 bg-white/80 px-5 py-3 text-sm font-semibold text-slate-700 shadow-sm transition hover:border-slate-300 hover:bg-white"
            onClick={() => void loadLeadWorkspace()}
            type="button"
          >
            <RefreshCcw className="h-4 w-4" />
            Refresh queues
          </button>
          <Link
            className="inline-flex items-center gap-2 rounded-2xl bg-slate-900 px-5 py-3 text-sm font-semibold text-white shadow-lg transition hover:bg-slate-800"
            href="/tenant/leads/create"
          >
            Create Lead
          </Link>
        </>
      }
    >
      <div className="space-y-8">
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          <MetricCard
            label="Visible Leads"
            value={stats.total}
            helper={selectedBranchId ? 'Filtered to the active branch scope' : 'Across the visible tenant scope'}
            icon={Users2}
            accent="bg-slate-900"
          />
          <MetricCard
            label="Follow-Up Queue"
            value={stats.pendingFollowUp}
            helper="Leads with a pending next step"
            icon={Clock3}
            accent="bg-sky-600"
          />
          <MetricCard
            label="Overdue"
            value={stats.overdueFollowUp}
            helper="Need immediate attention"
            icon={AlertTriangle}
            accent="bg-rose-600"
          />
          <MetricCard
            label="Hot Leads"
            value={stats.hot}
            helper="High-intent records in the visible scope"
            icon={Flame}
            accent="bg-amber-600"
          />
        </div>

        <section className="rounded-[1.9rem] border border-slate-200/90 bg-white/95 p-6 shadow-[0_24px_80px_rgba(15,23,42,0.08)]">
          <div className="flex flex-col gap-3 xl:flex-row xl:items-end xl:justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">
                Operational Queues
              </p>
              <h2 className="mt-2 text-2xl font-semibold tracking-[-0.04em] text-slate-950">
                Work the lead system from queues, not pipeline cards
              </h2>
              <p className="mt-2 text-sm leading-6 text-slate-500">
                Pick a queue, add operational filters, and manage the live lead list without opening separate per-lead funnels.
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-medium text-slate-700">
              {selectedBranchId ? `Branch scope: ${selectedBranchId}` : 'Tenant-wide scope'}
            </div>
          </div>

          <div className="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-5">
            {queues.map((queue) => (
              <QueueCard
                key={queue.key}
                queue={queue}
                active={activeFilters.queue === queue.key}
                onClick={() =>
                  pushFilters({
                    ...draftFilters,
                    queue: activeFilters.queue === queue.key ? '' : queue.key,
                  })
                }
              />
            ))}
          </div>

          <div className="mt-6 grid gap-3 lg:grid-cols-[240px_220px_repeat(4,minmax(0,1fr))]">
            <label className="space-y-2">
              <span className="text-sm font-semibold text-slate-700">Queue</span>
              <select
                className="ds-field"
                value={draftFilters.queue}
                onChange={(event) =>
                  setDraftFilters((current) => ({ ...current, queue: event.target.value }))
                }
              >
                <option value="">All open queues</option>
                {queues.map((queue) => (
                  <option key={queue.key} value={queue.key}>
                    {queue.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-2">
              <span className="text-sm font-semibold text-slate-700">Priority</span>
              <select
                className="ds-field"
                value={draftFilters.priority}
                onChange={(event) =>
                  setDraftFilters((current) => ({ ...current, priority: event.target.value }))
                }
              >
                <option value="">All priorities</option>
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="urgent">Urgent</option>
                <option value="stale">Stale</option>
                <option value="reactivation_candidate">Reactivation candidate</option>
              </select>
            </label>

            {[
              ['assignedToMe', 'Assigned to me'],
              ['hotOnly', 'Hot only'],
              ['dueTodayOnly', 'Due today'],
              ['overdueOnly', 'Overdue'],
            ].map(([field, label]) => (
              <label
                key={field}
                className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-semibold text-slate-700"
              >
                <input
                  type="checkbox"
                  checked={Boolean(draftFilters[field as keyof typeof draftFilters])}
                  onChange={(event) =>
                    setDraftFilters((current) => ({
                      ...current,
                      [field]: event.target.checked,
                    }))
                  }
                />
                {label}
              </label>
            ))}
          </div>

          <div className="mt-4 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => pushFilters(draftFilters)}
              className="ds-button-primary"
            >
              Apply filters
            </button>
            <button
              type="button"
              onClick={() => {
                const cleared = {
                  queue: '',
                  priority: '',
                  assignedToMe: false,
                  hotOnly: false,
                  dueTodayOnly: false,
                  overdueOnly: false,
                };
                setDraftFilters(cleared);
                pushFilters(cleared);
              }}
              className="ds-button-secondary"
            >
              Clear filters
            </button>
          </div>
        </section>

        {loading ? <LoadingState label="Loading lead queues..." /> : null}
        {!loading && error ? <ErrorState message={error} onRetry={() => void loadLeadWorkspace()} /> : null}

        {!loading && !error ? (
          leadRows.length ? (
            <DataTable
              title={activeQueue?.label || 'Operational Lead Queue'}
              description={
                activeQueue?.description ||
                'Manage the visible lead system with ownership, stage, and next-action clarity.'
              }
              data={leadRows}
              rowKey={(row) => row._id}
              searchPlaceholder="Search by lead name, contact, branch, source, or next action"
              searchKeys={[
                (row) => row.leadName,
                (row) => row.email,
                (row) => row.phone,
                (row) => row.ownerName,
                (row) => row.branchLabel,
                (row) => row.nextAction,
              ]}
              exportFileName="lead-queues"
              columns={[
                {
                  id: 'lead',
                  header: 'Lead',
                  sortValue: (row) => row.leadName,
                  cell: (row) => (
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-900">{row.leadName}</p>
                      <div className="mt-1 flex flex-wrap gap-2 text-xs text-slate-500">
                        <span>{row.email || 'No email'}</span>
                        <span>{row.phone || row.mobile || 'No phone'}</span>
                        <span>{row.branchLabel}</span>
                      </div>
                    </div>
                  ),
                },
                {
                  id: 'stage',
                  header: 'Stage',
                  sortValue: (row) => row.stageKey,
                  cell: (row) => (
                    <div className="space-y-2">
                      <StatusPill tone={row.stageKey}>{getLeadStageLabel(row.stageKey)}</StatusPill>
                      <div className="flex flex-wrap gap-2">
                        {row.isHotLead ? <StatusPill tone="hot">Hot</StatusPill> : null}
                        {row.isConvertedLead ? <StatusPill tone="converted">Converted</StatusPill> : null}
                        {row.isLostLead ? <StatusPill tone="lost">Lost</StatusPill> : null}
                      </div>
                    </div>
                  ),
                },
                {
                  id: 'ownership',
                  header: 'Ownership',
                  sortValue: (row) => row.ownerName,
                  cell: (row) => (
                    <div className="space-y-1 text-sm text-slate-600">
                      <div>{row.ownerName}</div>
                      <div>{row.collaboratorCount} collaborators</div>
                      <div>{row.priority || 'medium'} priority</div>
                    </div>
                  ),
                },
                {
                  id: 'followup',
                  header: 'Next Follow-up',
                  sortValue: (row) => row.nextFollowUp?.scheduledAt || row.updatedAt,
                  cell: (row) => (
                    <div className="space-y-2">
                      <StatusPill tone={row.nextFollowUp ? 'pending' : 'completed'}>
                        {row.nextFollowUp ? 'Scheduled' : 'No follow-up'}
                      </StatusPill>
                      <div className="text-sm text-slate-600">
                        {row.nextFollowUp ? formatDateTime(row.nextFollowUp.scheduledAt) : 'Not scheduled'}
                      </div>
                    </div>
                  ),
                },
                {
                  id: 'nextAction',
                  header: 'Next Action',
                  sortValue: (row) => row.nextAction,
                  cell: (row) => (
                    <div className="max-w-xs">
                      <p className="text-sm leading-6 text-slate-600">{row.nextAction}</p>
                      <p className="mt-2 text-xs leading-5 text-slate-500">{row.remarks}</p>
                    </div>
                  ),
                },
                {
                  id: 'updatedAt',
                  header: 'Last Activity',
                  sortValue: (row) => row.lastActivityAt || row.updatedAt || '',
                  exportValue: (row) => formatDateTime(row.lastActivityAt || row.updatedAt),
                  cell: (row) => (
                    <span className="text-sm text-slate-500">
                      {formatDateTime(row.lastActivityAt || row.updatedAt)}
                    </span>
                  ),
                },
                {
                  id: 'actions',
                  header: 'Actions',
                  sortable: false,
                  cell: (row) => (
                    <div className="flex flex-wrap gap-2">
                      <Link
                        className="rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
                        href={`/tenant/leads/${row._id}`}
                      >
                        View
                      </Link>
                      <button
                        type="button"
                        onClick={() => setQuickViewLeadId(String(row._id))}
                        className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
                      >
                        Quick view
                      </button>
                      <Link
                        className="rounded-xl bg-slate-900 px-3 py-2 text-sm font-semibold text-white transition hover:bg-slate-800"
                        href={`/tenant/leads/${row._id}/edit`}
                      >
                        Edit
                      </Link>
                    </div>
                  ),
                },
              ]}
              pageSize={12}
              actions={
                <button
                  className="inline-flex items-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
                  onClick={() => void loadLeadWorkspace()}
                  type="button"
                >
                  <RefreshCcw className="h-4 w-4" />
                  Refresh
                </button>
              }
            />
          ) : (
            <EmptyState
              title="No leads matched the selected queue"
              description="Adjust the queue filters or clear the current branch scope to bring more leads back into view."
            />
          )
        ) : null}
      </div>
      <LeadQuickViewDrawer
        leadId={quickViewLeadId}
        open={Boolean(quickViewLeadId)}
        onClose={() => setQuickViewLeadId('')}
      />
    </AppShell>
  );
}
