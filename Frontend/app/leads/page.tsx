'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Clock3, RefreshCcw, Users2 } from 'lucide-react';
import AppShell from '@/components/app/app-shell';
import DataTable from '@/components/DataTable';
import {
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

  const loadLeads = useCallback(async () => {
    setLoading(true);
    setError('');

    try {
      const response = await leadAPI.getLeads({ limit: 200 });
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
    loadLeads();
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
            className="inline-flex items-center gap-2 rounded-2xl border border-slate-200/60 bg-white/80 px-5 py-3 text-sm font-semibold text-slate-700 shadow-sm transition hover:border-slate-300 hover:bg-white"
            onClick={loadLeads}
            type="button"
          >
            <RefreshCcw className="h-4 w-4" />
            Refresh data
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

        {loading ? <LoadingState label="Loading lead tracker..." /> : null}
        {!loading && error ? <ErrorState message={error} onRetry={loadLeads} /> : null}

        {!loading && !error ? (
          <DataTable
            title="Operational Lead Tracker"
            description="Search intake records, verify ownership, review follow-up pressure, and export the visible lead queue."
            data={leadRows}
            rowKey={(row) => row._id}
            searchPlaceholder="Search by lead name, contact, branch, source, or workflow detail"
            searchKeys={[
              (row) => row.leadName,
              (row) => row.email,
              (row) => row.phone,
              (row) => row.ownerName,
              (row) => row.source,
              (row) => row.branchName || row.branchId?.name,
              (row) => row.nextAction,
            ]}
            exportFileName="tenant-leads"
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
                      <span>{row.phone || 'No phone'}</span>
                      <span>{row.branchName || row.branchId?.name || 'No branch'}</span>
                    </div>
                  </div>
                ),
              },
              {
                id: 'stage',
                header: 'Stage',
                sortValue: (row) => getLeadStageLabel(row.status),
                cell: (row) => (
                  <div className="space-y-2">
                    <StatusPill tone={row.status}>{getLeadStageLabel(row.status)}</StatusPill>
                    <div className="text-xs text-slate-500">{row.source || 'Manual'}</div>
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
                    <div>Created by {row.createdByName}</div>
                  </div>
                ),
              },
              {
                id: 'followup',
                header: 'Follow-up',
                sortValue: (row) => row.nextFollowUp?.scheduledAt || row.updatedAt,
                cell: (row) => (
                  <div className="space-y-2">
                    <StatusPill tone={row.followUpTone}>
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
                header: 'Next action',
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
                header: 'Updated',
                sortValue: (row) => row.updatedAt || '',
                exportValue: (row) => formatDateTime(row.updatedAt),
                cell: (row) => (
                  <span className="text-sm text-slate-500">{formatDateTime(row.updatedAt)}</span>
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
                onClick={loadLeads}
                type="button"
              >
                <RefreshCcw className="h-4 w-4" />
                Refresh
              </button>
            }
          />
        ) : null}
      </div>
    </AppShell>
  );
}
