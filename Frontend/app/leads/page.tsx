'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Clock3, RefreshCcw, Users2 } from 'lucide-react';
import AppShell from '@/components/app/app-shell';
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

const resolveLeadName = (lead: any) =>
  lead?.fullName ||
  lead?.name ||
  `${lead?.firstName || ''} ${lead?.lastName || ''}`.trim() ||
  'Unnamed lead';

const getPendingFollowUp = (lead: any) =>
  [...(lead?.followUps || [])]
    .filter((item) => ['pending', 'overdue'].includes(String(item?.status || '').toLowerCase()))
    .sort(
      (left, right) =>
        new Date(left?.scheduledAt || 0).getTime() - new Date(right?.scheduledAt || 0).getTime()
    )[0] || null;

const getLatestCompletedFollowUp = (lead: any) =>
  [...(lead?.followUps || [])]
    .filter((item) => String(item?.status || '').toLowerCase() === 'completed')
    .sort(
      (left, right) =>
        new Date(right?.completedAt || right?.updatedAt || 0).getTime() -
        new Date(left?.completedAt || left?.updatedAt || 0).getTime()
    )[0] || null;

const buildLeadRow = (lead: any) => {
  const nextFollowUp = getPendingFollowUp(lead);
  const latestCompletedFollowUp = getLatestCompletedFollowUp(lead);
  const notes = Array.isArray(lead?.notes) ? lead.notes : [];
  const latestNote = notes.length ? notes[notes.length - 1] : null;
  const now = Date.now();
  const nextFollowUpAt = nextFollowUp?.scheduledAt ? new Date(nextFollowUp.scheduledAt).getTime() : 0;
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
      lead?.ownerUserId?._id ||
      ''
  );
  const collaboratorCount = collaboratorIds.filter((id) => id !== primaryOwnerId).length;

  return {
    ...lead,
    leadName: resolveLeadName(lead),
    createdByName: lead?.createdByUser?.name || 'System',
    ownerName:
      lead?.primaryAssigneeId?.name ||
      lead?.assignedCounsellor?.name ||
      lead?.ownerUserId?.name ||
      'Unassigned',
    collaboratorCount,
    nextFollowUp,
    latestCompletedFollowUp,
    followUpTone: nextFollowUp
      ? nextFollowUpAt && nextFollowUpAt < now
        ? 'overdue'
        : 'pending'
      : 'completed',
    nextAction:
      nextFollowUp?.notes ||
      latestCompletedFollowUp?.completionNotes ||
      latestNote?.content ||
      'No next action recorded',
    remarks:
      latestNote?.content ||
      latestCompletedFollowUp?.completionNotes ||
      'No recent remarks',
  };
};

export default function LeadsRoute() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [leads, setLeads] = useState<any[]>([]);
  const [search, setSearch] = useState('');

  const loadLeads = useCallback(async (nextSearch = '') => {
    setLoading(true);
    setError('');

    try {
      const response = await leadAPI.getLeads({
        ...(nextSearch ? { search: nextSearch } : {}),
        limit: 100,
      });
      setLeads(response.data?.data?.leads || []);
    } catch (requestError: any) {
      setError(
        requestError?.response?.data?.message ||
          requestError?.message ||
          'Failed to load leads.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadLeads('');
  }, [loadLeads]);

  const leadRows = useMemo(() => leads.map(buildLeadRow), [leads]);

  const stats = useMemo(
    () => ({
      total: leadRows.length,
      pendingFollowUp: leadRows.filter((lead) => Boolean(lead.nextFollowUp)).length,
      overdueFollowUp: leadRows.filter((lead) => lead.followUpTone === 'overdue').length,
      converted: leadRows.filter(
        (lead) =>
          Boolean(lead.convertedToStudent) || String(lead.status || '').toLowerCase() === 'enrolled'
      ).length,
    }),
    [leadRows]
  );

  return (
    <AppShell
      title="Leads"
      description="Operational intake tracker with ownership, next action, follow-up pressure, and workflow stage visibility."
      actions={
        <>
          <button
            className="inline-flex items-center gap-2 rounded-2xl border border-slate-200/60 bg-white/80 backdrop-blur-sm px-5 py-3 text-sm font-semibold text-slate-700 shadow-sm transition-all duration-200 hover:border-slate-300 hover:bg-white hover:shadow-md"
            onClick={() => loadLeads(search)}
            type="button"
          >
            <RefreshCcw className="h-4 w-4" />
            Refresh Data
          </button>
          <Link
            className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-slate-900 to-slate-800 px-5 py-3 text-sm font-semibold text-white shadow-lg transition-all duration-200 hover:from-slate-800 hover:to-slate-700 hover:shadow-xl"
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
            label="Total Leads"
            value={stats.total}
            helper="Visible in your workspace scope"
            icon={Users2}
            accent="bg-slate-900"
          />
          <MetricCard
            label="Follow-up Queue"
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
            label="Converted"
            value={stats.converted}
            helper="Moved into student flow"
            icon={RefreshCcw}
            accent="bg-emerald-600"
          />
        </div>

        <section className="rounded-3xl border border-slate-200/60 bg-white/90 backdrop-blur-sm p-6 shadow-lg">
          <div className="mb-4">
            <h3 className="text-lg font-semibold text-slate-900">Operational Lead Tracker</h3>
            <p className="mt-1 text-sm text-slate-600">
              Search intake records, verify ownership, and see the next action before switching tools.
            </p>
          </div>
          <div className="flex flex-col gap-4 md:flex-row">
            <input
              className="flex-1 rounded-2xl border border-slate-200/60 bg-slate-50/50 px-5 py-4 text-base text-slate-900 outline-none transition-all duration-200 focus:border-teal-500 focus:bg-white focus:ring-4 focus:ring-teal-500/10 placeholder:text-slate-400"
              onChange={(event) => setSearch(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  loadLeads(search);
                }
              }}
              placeholder="Search by lead name, contact, branch, source, or workflow details..."
              value={search}
            />
            <button
              className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-slate-900 to-slate-800 px-6 py-4 text-base font-semibold text-white shadow-lg transition-all duration-200 hover:from-slate-800 hover:to-slate-700 hover:shadow-xl"
              onClick={() => loadLeads(search)}
              type="button"
            >
              Search Leads
            </button>
          </div>
        </section>

        {loading ? <LoadingState label="Loading lead tracker..." /> : null}
        {!loading && error ? <ErrorState message={error} onRetry={() => loadLeads(search)} /> : null}

        {!loading && !error ? (
          <section className="rounded-3xl border border-slate-200/60 bg-white/90 backdrop-blur-sm p-8 shadow-lg">
            {leadRows.length === 0 ? (
              <EmptyState
                description="Leads created from intake channels will appear here with their operational next steps."
                title="No leads found"
              />
            ) : (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h4 className="text-lg font-semibold text-slate-900">Workflow Tracker</h4>
                    <p className="mt-1 text-sm text-slate-500">
                      {leadRows.length} lead records with ownership and next-action context.
                    </p>
                  </div>
                </div>
                <div className="overflow-hidden rounded-2xl border border-slate-200/60">
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[1280px]">
                      <thead className="bg-slate-50/50">
                        <tr>
                          <th className="px-6 py-4 text-left text-xs font-semibold uppercase tracking-wider text-slate-700">Lead</th>
                          <th className="px-6 py-4 text-left text-xs font-semibold uppercase tracking-wider text-slate-700">Stage</th>
                          <th className="px-6 py-4 text-left text-xs font-semibold uppercase tracking-wider text-slate-700">Ownership</th>
                          <th className="px-6 py-4 text-left text-xs font-semibold uppercase tracking-wider text-slate-700">Follow-up</th>
                          <th className="px-6 py-4 text-left text-xs font-semibold uppercase tracking-wider text-slate-700">Next Action</th>
                          <th className="px-6 py-4 text-left text-xs font-semibold uppercase tracking-wider text-slate-700">Remarks</th>
                          <th className="px-6 py-4 text-left text-xs font-semibold uppercase tracking-wider text-slate-700">Updated</th>
                          <th className="px-6 py-4 text-left text-xs font-semibold uppercase tracking-wider text-slate-700">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200/60">
                        {leadRows.map((lead) => (
                          <tr key={lead._id} className="align-top hover:bg-slate-50/50 transition-colors">
                            <td className="px-6 py-4">
                              <div>
                                <p className="font-medium text-slate-900">{lead.leadName}</p>
                                <p className="mt-1 text-sm text-slate-600">
                                  {lead.mobile || lead.phone || lead.email || 'No contact info'}
                                </p>
                                <p className="mt-1 text-xs text-slate-500">
                                  {lead.source || 'Manual'} / {lead.branchName || lead.branchId?.name || 'No branch'}
                                </p>
                              </div>
                            </td>
                            <td className="px-6 py-4">
                              <div className="space-y-2">
                                <StatusPill tone={lead.status || 'new'}>
                                  {getLeadStageLabel(lead.status || 'new')}
                                </StatusPill>
                                {lead.convertedToStudent ? (
                                  <div>
                                    <StatusPill tone="converted">Converted</StatusPill>
                                  </div>
                                ) : null}
                              </div>
                            </td>
                            <td className="px-6 py-4">
                              <div className="space-y-1 text-sm">
                                <p className="font-semibold text-slate-900">{lead.ownerName}</p>
                                <p className="text-slate-500">Created by {lead.createdByName}</p>
                                <p className="text-slate-500">
                                  {lead.collaboratorCount} collaborator{lead.collaboratorCount === 1 ? '' : 's'}
                                </p>
                              </div>
                            </td>
                            <td className="px-6 py-4">
                              {lead.nextFollowUp ? (
                                <div className="space-y-2">
                                  <StatusPill tone={lead.followUpTone}>
                                    {lead.followUpTone.replace(/_/g, ' ')}
                                  </StatusPill>
                                  <p className="text-sm text-slate-900">
                                    {formatDateTime(lead.nextFollowUp.scheduledAt)}
                                  </p>
                                  <p className="text-xs text-slate-500">
                                    {lead.nextFollowUp.type || 'call'}
                                  </p>
                                </div>
                              ) : (
                                <div className="space-y-2">
                                  <StatusPill tone="completed">No pending follow-up</StatusPill>
                                  <p className="text-xs text-slate-500">
                                    Last outcome {lead.latestCompletedFollowUp?.outcomeType?.replace(/_/g, ' ') || 'not recorded'}
                                  </p>
                                </div>
                              )}
                            </td>
                            <td className="px-6 py-4">
                              <p className="max-w-xs text-sm text-slate-700">{lead.nextAction}</p>
                            </td>
                            <td className="px-6 py-4">
                              <p className="max-w-xs text-sm text-slate-600">{lead.remarks}</p>
                            </td>
                            <td className="px-6 py-4 text-sm text-slate-600">
                              {formatDateTime(lead.updatedAt || lead.createdAt)}
                            </td>
                            <td className="px-6 py-4">
                              <div className="flex items-center gap-2">
                                <Link
                                  className="inline-flex items-center gap-1 rounded-xl bg-slate-100 px-3 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-200"
                                  href={`/tenant/leads/${lead._id}`}
                                >
                                  View
                                </Link>
                                <Link
                                  className="inline-flex items-center gap-1 rounded-xl bg-slate-900 px-3 py-2 text-xs font-medium text-white transition hover:bg-slate-800"
                                  href={`/tenant/leads/${lead._id}/edit`}
                                >
                                  Edit
                                </Link>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}
          </section>
        ) : null}
      </div>
    </AppShell>
  );
}
