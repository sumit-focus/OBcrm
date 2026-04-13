'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BadgeCheck,
  Clock3,
  FileStack,
  Mail,
  NotebookText,
  Phone,
  Sparkles,
  UserRound,
} from 'lucide-react';
import ActionDrawer from '@/components/workspace/ActionDrawer';
import {
  EmptyState,
  ErrorState,
  LoadingState,
  StatusPill,
  formatCurrency,
  formatDateTime,
  getLeadStageLabel,
} from '@/components/app/shared';
import { leadAPI } from '@/services/api';

type LeadQuickViewDrawerProps = {
  leadId: string;
  open: boolean;
  onClose: () => void;
};

type LeadRecord = Record<string, any>;

const toArray = <T,>(value: T[] | undefined | null): T[] => (Array.isArray(value) ? value : []);

const toneFromStatus = (value?: string) => {
  const normalized = String(value || '').trim().toLowerCase();
  if (['completed', 'paid', 'converted', 'enrolled'].includes(normalized)) {
    return 'completed';
  }
  if (['overdue', 'lost', 'rejected', 'failed'].includes(normalized)) {
    return 'overdue';
  }
  if (['hot', 'pending', 'due_today', 'qualified', 'warning'].includes(normalized)) {
    return 'due_today';
  }
  return 'pending';
};

const resolveLeadName = (lead: LeadRecord | null) =>
  lead?.fullName ||
  lead?.name ||
  `${lead?.firstName || ''} ${lead?.lastName || ''}`.trim() ||
  'Lead workspace';

const pendingFollowUps = (lead: LeadRecord | null) =>
  toArray<any>(lead?.followUps)
    .filter((followUp) =>
      ['pending', 'overdue'].includes(String(followUp?.status || '').toLowerCase())
    )
    .sort(
      (left, right) =>
        new Date(left?.scheduledAt || 0).getTime() - new Date(right?.scheduledAt || 0).getTime()
    );

function DetailStack({
  title,
  icon: Icon,
  children,
}: {
  title: string;
  icon: any;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-[1.6rem] border border-slate-200 bg-white p-4 shadow-[var(--ds-shadow-soft)]">
      <div className="flex items-center gap-2">
        <div className="flex h-9 w-9 items-center justify-center rounded-2xl border border-slate-200 bg-slate-50 text-slate-700">
          <Icon className="h-4 w-4" />
        </div>
        <div>
          <p className="text-[0.68rem] font-semibold uppercase tracking-[0.2em] text-slate-500">
            {title}
          </p>
        </div>
      </div>
      <div className="mt-4">{children}</div>
    </section>
  );
}

export default function LeadQuickViewDrawer({
  leadId,
  open,
  onClose,
}: LeadQuickViewDrawerProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [lead, setLead] = useState<LeadRecord | null>(null);
  const [assignments, setAssignments] = useState<any[]>([]);
  const [followUps, setFollowUps] = useState<any[]>([]);

  const loadLead = useCallback(async () => {
    if (!leadId || !open) {
      return;
    }

    setLoading(true);
    setError('');

    try {
      const [leadResponse, followUpResponse] = await Promise.all([
        leadAPI.getLead(leadId),
        leadAPI.getLeadFollowUps(leadId),
      ]);

      const leadPayload = leadResponse?.data?.data || {};
      setLead(leadPayload.lead || null);
      setAssignments(leadPayload.assignments || []);
      setFollowUps(followUpResponse?.data?.data?.followUps || []);
    } catch (requestError: any) {
      setError(
        requestError?.response?.data?.message ||
          requestError?.message ||
          'Failed to load the lead quick view.'
      );
    } finally {
      setLoading(false);
    }
  }, [leadId, open]);

  useEffect(() => {
    if (!open) {
      return;
    }

    void loadLead();
  }, [loadLead, open]);

  const leadName = resolveLeadName(lead);
  const nextPending = useMemo(() => pendingFollowUps(lead), [lead]);
  const notes = useMemo<any[]>(() => toArray<any>(lead?.notes).slice().reverse(), [lead]);
  const activities = useMemo<any[]>(() => toArray<any>(lead?.activities).slice().reverse(), [lead]);
  const visibleFollowUps = useMemo(
    () =>
      (followUps.length ? followUps : toArray<any>(lead?.followUps))
        .slice()
        .sort(
          (left, right) =>
            new Date(left?.scheduledAt || 0).getTime() - new Date(right?.scheduledAt || 0).getTime()
        ),
    [followUps, lead]
  );

  return (
    <ActionDrawer
      open={open}
      onClose={onClose}
      title={leadName}
      description="Review the lead's live status, next action, recent notes, and workflow movement without leaving the queue."
      widthClassName="w-full max-w-[760px]"
    >
      {loading ? <LoadingState label="Loading lead quick view..." /> : null}
      {!loading && error ? <ErrorState message={error} onRetry={() => void loadLead()} /> : null}

      {!loading && !error && lead ? (
        <div className="space-y-4">
          <section className="overflow-hidden rounded-[1.8rem] border border-slate-200 bg-white p-5 shadow-[var(--ds-shadow-soft)]">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
              <div className="min-w-0">
                <div className="flex flex-wrap gap-2">
                  <StatusPill tone={toneFromStatus(lead.stage || lead.status)}>
                    {getLeadStageLabel(lead.stage || lead.status)}
                  </StatusPill>
                  {lead.isHot ? <StatusPill tone="hot">Hot</StatusPill> : null}
                  {lead.isLost ? <StatusPill tone="lost">Lost</StatusPill> : null}
                  {lead.isConverted || lead.convertedToStudent ? (
                    <StatusPill tone="converted">Converted</StatusPill>
                  ) : null}
                </div>

                <h2 className="mt-4 text-2xl font-semibold tracking-[-0.04em] text-slate-950">
                  {leadName}
                </h2>
                <div className="mt-3 flex flex-wrap gap-3 text-sm text-slate-600">
                  <span className="inline-flex items-center gap-2">
                    <Mail className="h-4 w-4 text-slate-400" />
                    {lead.email || 'No email'}
                  </span>
                  <span className="inline-flex items-center gap-2">
                    <Phone className="h-4 w-4 text-slate-400" />
                    {lead.mobile || lead.phone || 'No phone'}
                  </span>
                  <span className="inline-flex items-center gap-2">
                    <UserRound className="h-4 w-4 text-slate-400" />
                    {lead.assignedCounsellor?.name || 'Unassigned'}
                  </span>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-4">
                  <p className="text-[0.68rem] font-semibold uppercase tracking-[0.18em] text-slate-500">
                    Score
                  </p>
                  <p className="mt-2 text-2xl font-semibold text-slate-950">
                    {lead.leadScore || 0}
                  </p>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-4">
                  <p className="text-[0.68rem] font-semibold uppercase tracking-[0.18em] text-slate-500">
                    Pending
                  </p>
                  <p className="mt-2 text-2xl font-semibold text-slate-950">
                    {nextPending.length}
                  </p>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-4">
                  <p className="text-[0.68rem] font-semibold uppercase tracking-[0.18em] text-slate-500">
                    Last Activity
                  </p>
                  <p className="mt-2 text-sm font-semibold text-slate-950">
                    {formatDateTime(lead.lastActivityAt || lead.updatedAt)}
                  </p>
                </div>
              </div>
            </div>

            <div className="mt-5 flex flex-wrap gap-3">
              <Link href={`/tenant/leads/${lead._id}`} className="ds-button-primary">
                Open full profile
              </Link>
              <Link href={`/tenant/leads/${lead._id}/edit`} className="ds-button-secondary">
                Edit lead
              </Link>
              {(lead.studentId || lead.convertedToStudent) && (
                <Link href="/tenant/students" className="ds-button-secondary">
                  Open student records
                </Link>
              )}
            </div>
          </section>

          <div className="grid gap-4 xl:grid-cols-2">
            <DetailStack title="Operational Snapshot" icon={Sparkles}>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-2xl bg-slate-50 px-4 py-3">
                  <p className="text-[0.68rem] font-semibold uppercase tracking-[0.18em] text-slate-500">
                    Branch
                  </p>
                  <p className="mt-2 text-sm font-semibold text-slate-900">
                    {lead.branchName || lead.branchId?.name || 'No branch'}
                  </p>
                </div>
                <div className="rounded-2xl bg-slate-50 px-4 py-3">
                  <p className="text-[0.68rem] font-semibold uppercase tracking-[0.18em] text-slate-500">
                    Priority
                  </p>
                  <p className="mt-2 text-sm font-semibold text-slate-900">
                    {String(lead.priority || 'medium').replace(/_/g, ' ')}
                  </p>
                </div>
                <div className="rounded-2xl bg-slate-50 px-4 py-3">
                  <p className="text-[0.68rem] font-semibold uppercase tracking-[0.18em] text-slate-500">
                    Source
                  </p>
                  <p className="mt-2 text-sm font-semibold text-slate-900">
                    {String(lead.source || 'manual').replace(/_/g, ' ')}
                  </p>
                </div>
                <div className="rounded-2xl bg-slate-50 px-4 py-3">
                  <p className="text-[0.68rem] font-semibold uppercase tracking-[0.18em] text-slate-500">
                    Budget
                  </p>
                  <p className="mt-2 text-sm font-semibold text-slate-900">
                    {lead.budget ? formatCurrency(lead.budget) : 'Not recorded'}
                  </p>
                </div>
              </div>
            </DetailStack>

            <DetailStack title="Ownership & Queue" icon={BadgeCheck}>
              <div className="space-y-3">
                <div className="rounded-2xl bg-slate-50 px-4 py-3">
                  <p className="text-[0.68rem] font-semibold uppercase tracking-[0.18em] text-slate-500">
                    Primary owner
                  </p>
                  <p className="mt-2 text-sm font-semibold text-slate-900">
                    {lead.assignedCounsellor?.name || 'Unassigned'}
                  </p>
                </div>
                <div className="rounded-2xl bg-slate-50 px-4 py-3">
                  <p className="text-[0.68rem] font-semibold uppercase tracking-[0.18em] text-slate-500">
                    Assignments
                  </p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {assignments.length ? (
                      assignments.map((assignment) => (
                        <StatusPill key={assignment.assignmentId || assignment.userId} tone="pending">
                          {assignment.userName}
                          {assignment.isPrimary ? ' - Primary' : ''}
                        </StatusPill>
                      ))
                    ) : (
                      <p className="text-sm text-slate-500">No active assignments.</p>
                    )}
                  </div>
                </div>
                <div className="rounded-2xl bg-slate-50 px-4 py-3">
                  <p className="text-[0.68rem] font-semibold uppercase tracking-[0.18em] text-slate-500">
                    Next action
                  </p>
                  <p className="mt-2 text-sm font-semibold text-slate-900">
                    {nextPending[0]?.notes || 'No pending follow-up scheduled'}
                  </p>
                </div>
              </div>
            </DetailStack>
          </div>

          <div className="grid gap-4 xl:grid-cols-[1.05fr_0.95fr]">
            <DetailStack title="Follow-up Timeline" icon={Clock3}>
              {visibleFollowUps.length ? (
                <div className="space-y-3">
                  {visibleFollowUps.slice(0, 6).map((followUp) => (
                    <div
                      key={String(followUp._id)}
                      className="rounded-2xl border border-slate-200 bg-slate-50/80 px-4 py-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <p className="text-sm font-semibold text-slate-950">
                            {String(followUp.type || 'call').replace(/_/g, ' ')}
                          </p>
                          <p className="mt-1 text-sm text-slate-500">
                            {formatDateTime(followUp.scheduledAt)}
                          </p>
                        </div>
                        <StatusPill tone={toneFromStatus(followUp.status || followUp.urgency)}>
                          {String(followUp.status || followUp.urgency || 'pending').replace(/_/g, ' ')}
                        </StatusPill>
                      </div>
                      <p className="mt-3 text-sm leading-6 text-slate-600">
                        {followUp.notes ||
                          followUp.completionNotes ||
                          'No follow-up notes recorded.'}
                      </p>
                    </div>
                  ))}
                </div>
              ) : (
                <EmptyState
                  title="No follow-ups yet"
                  description="The lead has not entered the follow-up cadence yet."
                />
              )}
            </DetailStack>

            <DetailStack title="Notes & Timeline" icon={NotebookText}>
              <div className="space-y-4">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">
                    Recent notes
                  </p>
                  <div className="mt-3 space-y-3">
                    {notes.length ? (
                      notes.slice(0, 3).map((note) => (
                        <div
                          key={String(note._id || note.createdAt)}
                          className="rounded-2xl bg-slate-50 px-4 py-3"
                        >
                          <p className="text-sm leading-6 text-slate-700">{note.content}</p>
                          <p className="mt-2 text-xs text-slate-400">
                            {formatDateTime(note.createdAt)}
                          </p>
                        </div>
                      ))
                    ) : (
                      <p className="text-sm text-slate-500">No notes recorded yet.</p>
                    )}
                  </div>
                </div>

                <div className="border-t border-slate-100 pt-4">
                  <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">
                    Recent activity
                  </p>
                  <div className="mt-3 space-y-3">
                    {activities.length ? (
                      activities.slice(0, 4).map((activity) => (
                        <div
                          key={String(activity._id || activity.createdAt || activity.description)}
                          className="rounded-2xl bg-slate-50 px-4 py-3"
                        >
                          <p className="text-sm font-semibold text-slate-900">
                            {String(activity.type || 'activity').replace(/_/g, ' ')}
                          </p>
                          <p className="mt-1 text-sm text-slate-600">{activity.description}</p>
                          <p className="mt-2 text-xs text-slate-400">
                            {formatDateTime(activity.createdAt)}
                          </p>
                        </div>
                      ))
                    ) : (
                      <p className="text-sm text-slate-500">No activity has been logged yet.</p>
                    )}
                  </div>
                </div>
              </div>
            </DetailStack>
          </div>

          <DetailStack title="Documents & Application Context" icon={FileStack}>
            <div className="grid gap-3 md:grid-cols-2">
              <div className="rounded-2xl bg-slate-50 px-4 py-4">
                <p className="text-[0.68rem] font-semibold uppercase tracking-[0.18em] text-slate-500">
                  Application posture
                </p>
                <p className="mt-2 text-sm font-semibold text-slate-900">
                  {String(lead.stage || lead.status || 'new').replace(/_/g, ' ')}
                </p>
                <p className="mt-2 text-sm text-slate-500">
                  Documents move into the admissions workspace once the lead reaches application
                  stages.
                </p>
              </div>
              <div className="rounded-2xl bg-slate-50 px-4 py-4">
                <p className="text-[0.68rem] font-semibold uppercase tracking-[0.18em] text-slate-500">
                  Next workspace
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Link href="/tenant/applications" className="ds-button-secondary">
                    Applications
                  </Link>
                  <Link href="/tenant/documents" className="ds-button-secondary">
                    Documents
                  </Link>
                  <Link href="/tenant/follow-ups" className="ds-button-secondary">
                    Follow-ups
                  </Link>
                </div>
              </div>
            </div>
          </DetailStack>
        </div>
      ) : null}
    </ActionDrawer>
  );
}
