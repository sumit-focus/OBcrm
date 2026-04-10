'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BadgeCheck,
  Clock3,
  FileStack,
  Mail,
  NotebookPen,
  RefreshCw,
  Sparkles,
  Target,
  TrendingUp,
  UserRound,
  Workflow,
} from 'lucide-react';
import AppShell from '@/components/app/app-shell';
import { ScheduleFollowUpModal } from '@/components/leads/follow-up-modals';
import {
  EmptyState,
  ErrorState,
  LoadingState,
  MetricCard,
  StatusPill,
  formatCurrency,
  formatDateTime,
  getLeadStageLabel,
} from '@/components/app/shared';
import { useAuth } from '@/context/AuthContext';
import { leadAPI as api } from '@/services/api';
import { getEntityLabel, hasPermission } from '@/services/access';

type LeadRecord = Record<string, any>;

const toArray = <T,>(value: T[] | undefined | null): T[] => (Array.isArray(value) ? value : []);

const normalizeId = (value: any): string => String(value?._id || value?.id || value || '');

const resolveLeadName = (lead: LeadRecord | null) =>
  lead?.fullName ||
  lead?.name ||
  `${lead?.firstName || ''} ${lead?.lastName || ''}`.trim() ||
  'Lead workspace';

const toneFromStatus = (value?: string) => {
  const normalized = String(value || '').trim().toLowerCase();
  if (['completed', 'paid', 'converted', 'enrolled'].includes(normalized)) {
    return 'completed';
  }
  if (['overdue', 'lost', 'rejected'].includes(normalized)) {
    return 'overdue';
  }
  if (['hot', 'pending', 'due_today', 'qualified'].includes(normalized)) {
    return 'due_today';
  }
  return 'pending';
};

function DetailSection({
  icon: Icon,
  eyebrow,
  title,
  description,
  children,
  actions = null,
}: {
  icon: any;
  eyebrow: string;
  title: string;
  description: string;
  children: React.ReactNode;
  actions?: React.ReactNode;
}) {
  return (
    <section className="rounded-[1.9rem] border border-slate-200/90 bg-white/95 p-6 shadow-[0_24px_80px_rgba(15,23,42,0.08)]">
      <div className="flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-slate-100 text-slate-700">
              <Icon className="h-4 w-4" />
            </div>
            <p className="text-[0.68rem] font-semibold uppercase tracking-[0.22em] text-slate-500">
              {eyebrow}
            </p>
          </div>
          <h2 className="mt-3 text-xl font-semibold tracking-[-0.03em] text-slate-950">{title}</h2>
          <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-500">{description}</p>
        </div>
        {actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}
      </div>
      <div className="mt-6">{children}</div>
    </section>
  );
}

export default function LeadDetailPage() {
  const params = useParams();
  const { user } = useAuth();
  const leadId = params?.id as string;

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [lead, setLead] = useState<LeadRecord | null>(null);
  const [assignments, setAssignments] = useState<any[]>([]);
  const [followUps, setFollowUps] = useState<any[]>([]);
  const [noteDraft, setNoteDraft] = useState('');
  const [noteSaving, setNoteSaving] = useState(false);
  const [scoreLoading, setScoreLoading] = useState(false);
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [scheduleSaving, setScheduleSaving] = useState(false);

  const entityLabel = getEntityLabel(lead, 'Client');
  const canEditLead = hasPermission(user, 'leads', 'edit');
  const canScheduleFollowUp = hasPermission(user, 'followups', 'create');
  const canAddNotes = hasPermission(user, 'leads', 'edit');

  const loadLead = useCallback(async () => {
    if (!leadId) {
      return;
    }

    setLoading(true);
    setError('');

    try {
      const [leadResponse, followUpResponse] = await Promise.all([
        api.getLead(leadId),
        api.getLeadFollowUps(leadId),
      ]);

      const data = leadResponse?.data?.data || {};
      setLead(data.lead || null);
      setAssignments(data.assignments || []);
      setFollowUps(followUpResponse?.data?.data?.followUps || []);
    } catch (requestError: any) {
      setError(
        requestError?.response?.data?.message ||
          requestError?.message ||
          'Failed to load the lead profile.'
      );
    } finally {
      setLoading(false);
    }
  }, [leadId]);

  useEffect(() => {
    void loadLead();
  }, [loadLead]);

  const leadName = resolveLeadName(lead);
  const visibleNotes = useMemo<any[]>(() => toArray<any>(lead?.notes).slice().reverse(), [lead]);
  const visibleActivities = useMemo<any[]>(() => toArray<any>(lead?.activities).slice().reverse(), [lead]);
  const visibleFollowUps = useMemo(
    () =>
      toArray<any>(followUps.length ? followUps : lead?.followUps)
        .slice()
        .sort(
          (left, right) =>
            new Date(left?.scheduledAt || 0).getTime() - new Date(right?.scheduledAt || 0).getTime()
        ),
    [followUps, lead]
  );

  const pendingFollowUps = useMemo(
    () =>
      visibleFollowUps.filter((followUp: any) =>
        ['pending', 'overdue'].includes(String(followUp?.status || '').toLowerCase())
      ),
    [visibleFollowUps]
  );

  const latestCompletedFollowUp = useMemo(
    () =>
      visibleFollowUps
        .filter((followUp: any) => String(followUp?.status || '').toLowerCase() === 'completed')
        .sort(
          (left: any, right: any) =>
            new Date(right?.completedAt || right?.updatedAt || 0).getTime() -
            new Date(left?.completedAt || left?.updatedAt || 0).getTime()
        )[0] || null,
    [visibleFollowUps]
  );

  const handleAddNote = async () => {
    const content = noteDraft.trim();
    if (!content || !leadId) {
      return;
    }

    setNoteSaving(true);
    setError('');

    try {
      await api.addNote(leadId, content);
      setNoteDraft('');
      await loadLead();
    } catch (requestError: any) {
      setError(
        requestError?.response?.data?.message ||
          requestError?.message ||
          'Failed to save the note.'
      );
    } finally {
      setNoteSaving(false);
    }
  };

  const handleScheduleFollowUp = async (form: Record<string, any>) => {
    if (!leadId) {
      return;
    }

    setScheduleSaving(true);
    setError('');

    try {
      await api.scheduleFollowUp(leadId, form);
      setScheduleOpen(false);
      await loadLead();
    } catch (requestError: any) {
      setError(
        requestError?.response?.data?.message ||
          requestError?.message ||
          'Failed to schedule the follow-up.'
      );
    } finally {
      setScheduleSaving(false);
    }
  };

  const handleRecalculateScore = async () => {
    if (!leadId) {
      return;
    }

    setScoreLoading(true);
    setError('');

    try {
      await api.recalculateScore(leadId);
      await loadLead();
    } catch (requestError: any) {
      setError(
        requestError?.response?.data?.message ||
          requestError?.message ||
          'Failed to recalculate the lead score.'
      );
    } finally {
      setScoreLoading(false);
    }
  };

  if (loading) {
    return <LoadingState label="Loading lead profile..." />;
  }

  if (error && !lead) {
    return <ErrorState message={error} onRetry={() => void loadLead()} />;
  }

  if (!lead) {
    return (
      <AppShell title="Lead Profile" description="The requested lead record could not be found.">
        <EmptyState
          title="Lead not found"
          description="The record may have been removed, moved out of scope, or is no longer available in your tenant context."
        />
      </AppShell>
    );
  }

  return (
    <AppShell
      title={`${entityLabel} Profile`}
      description="Operational lead dossier with status clarity, follow-up control, note capture, and activity evidence."
      actions={
        <>
          <Link href="/tenant/leads" className="ds-button-secondary">
            Back to leads
          </Link>
          <button
            type="button"
            onClick={() => void loadLead()}
            className="ds-button-secondary"
          >
            <RefreshCw className="h-4 w-4" />
            Refresh
          </button>
          {canEditLead ? (
            <Link href={`/tenant/leads/${lead._id}/edit`} className="ds-button-secondary">
              Edit lead
            </Link>
          ) : null}
          {canScheduleFollowUp ? (
            <button
              type="button"
              onClick={() => setScheduleOpen(true)}
              className="ds-button-primary"
            >
              Schedule follow-up
            </button>
          ) : null}
        </>
      }
    >
      <div className="space-y-6">
        {error ? <ErrorState message={error} onRetry={() => void loadLead()} /> : null}

        <section className="overflow-hidden rounded-[2rem] border border-slate-200 bg-[linear-gradient(145deg,rgba(17,58,99,0.07)_0%,rgba(255,255,255,0.96)_34%,rgba(196,155,42,0.08)_100%)] p-6 shadow-[0_28px_90px_rgba(15,23,42,0.1)]">
          <div className="flex flex-col gap-6 xl:flex-row xl:items-end xl:justify-between">
            <div className="min-w-0">
              <div className="flex flex-wrap gap-2">
                <StatusPill tone={toneFromStatus(lead.stage || lead.status)}>
                  {getLeadStageLabel(lead.stage || lead.status)}
                </StatusPill>
                {lead.isHot ? <StatusPill tone="hot">Hot lead</StatusPill> : null}
                {lead.isLost ? <StatusPill tone="lost">Lost</StatusPill> : null}
                {lead.isConverted || lead.convertedToStudent ? (
                  <StatusPill tone="converted">Converted to student</StatusPill>
                ) : null}
              </div>
              <h1 className="mt-4 text-[clamp(1.8rem,1.3rem+1vw,2.8rem)] font-semibold tracking-[-0.05em] text-slate-950">
                {leadName}
              </h1>
              <div className="mt-4 flex flex-wrap gap-4 text-sm text-slate-600">
                <span className="inline-flex items-center gap-2">
                  <Mail className="h-4 w-4 text-slate-400" />
                  {lead.email || 'No email'}
                </span>
                <span className="inline-flex items-center gap-2">
                  <UserRound className="h-4 w-4 text-slate-400" />
                  {lead.assignedCounsellor?.name || 'Unassigned owner'}
                </span>
                <span className="inline-flex items-center gap-2">
                  <Clock3 className="h-4 w-4 text-slate-400" />
                  Last activity {formatDateTime(lead.lastActivityAt || lead.updatedAt)}
                </span>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div className="rounded-2xl bg-white/92 px-4 py-4 ring-1 ring-slate-200">
                <p className="text-[0.68rem] font-semibold uppercase tracking-[0.18em] text-slate-500">
                  Pending follow-ups
                </p>
                <p className="mt-2 text-3xl font-semibold text-slate-950">{pendingFollowUps.length}</p>
              </div>
              <div className="rounded-2xl bg-white/92 px-4 py-4 ring-1 ring-slate-200">
                <p className="text-[0.68rem] font-semibold uppercase tracking-[0.18em] text-slate-500">
                  Notes
                </p>
                <p className="mt-2 text-3xl font-semibold text-slate-950">{visibleNotes.length}</p>
              </div>
              <div className="rounded-2xl bg-white/92 px-4 py-4 ring-1 ring-slate-200">
                <p className="text-[0.68rem] font-semibold uppercase tracking-[0.18em] text-slate-500">
                  Activity entries
                </p>
                <p className="mt-2 text-3xl font-semibold text-slate-950">{visibleActivities.length}</p>
              </div>
            </div>
          </div>
        </section>

        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          <MetricCard
            label="Lead score"
            value={lead.leadScore || 0}
            helper={lead.leadCategory ? `${lead.leadCategory} category` : 'No score category yet'}
            icon={TrendingUp}
            accent="bg-slate-900"
          />
          <MetricCard
            label="Stage"
            value={getLeadStageLabel(lead.stage || lead.status)}
            helper={`${String(lead.priority || 'medium').replace(/_/g, ' ')} priority`}
            icon={Target}
            accent="bg-sky-600"
          />
          <MetricCard
            label="Branch"
            value={lead.branchName || lead.branchId?.name || 'No branch'}
            helper={lead.source ? `${lead.source} source` : 'Source not recorded'}
            icon={Workflow}
            accent="bg-violet-600"
          />
          <MetricCard
            label="Latest completion"
            value={latestCompletedFollowUp ? formatDateTime(latestCompletedFollowUp.completedAt) : 'None'}
            helper={latestCompletedFollowUp?.completionNotes || 'No completed follow-up yet'}
            icon={BadgeCheck}
            accent="bg-emerald-600"
          />
        </div>

        <div className="grid gap-6 xl:grid-cols-[1.1fr_0.9fr]">
          <DetailSection
            icon={Sparkles}
            eyebrow="Overview"
            title="Profile and workflow posture"
            description="Keep contact, intake, branch scope, and study intent visible before changing stages or assignments."
            actions={
              <button
                type="button"
                onClick={handleRecalculateScore}
                disabled={scoreLoading}
                className="ds-button-secondary"
              >
                <TrendingUp className="h-4 w-4" />
                {scoreLoading ? 'Recalculating...' : 'Recalculate score'}
              </button>
            }
          >
            <div className="grid gap-4 md:grid-cols-2">
              {[
                ['Email', lead.email || 'Not recorded'],
                ['Phone', lead.mobile || lead.phone || 'Not recorded'],
                ['Source', String(lead.source || 'manual').replace(/_/g, ' ')],
                ['Service type', String(lead.serviceType || 'consultancy').replace(/_/g, ' ')],
                ['Budget', lead.budget ? formatCurrency(lead.budget) : 'Not recorded'],
                ['Study level', lead.courseLevel || lead.preferredStudyLevel || 'Not recorded'],
                ['Interest', lead.interestedCourse || lead.interestedFor || 'Not recorded'],
                [
                  'Preferred countries',
                  toArray(lead.preferredCountries).length
                    ? toArray(lead.preferredCountries).join(', ')
                    : lead.interestedCountry || 'Not recorded',
                ],
              ].map(([label, value]) => (
                <div key={label} className="rounded-2xl bg-slate-50 px-4 py-4">
                  <p className="text-[0.68rem] font-semibold uppercase tracking-[0.18em] text-slate-500">
                    {label}
                  </p>
                  <p className="mt-2 text-sm font-semibold text-slate-900">{value}</p>
                </div>
              ))}
            </div>
          </DetailSection>

          <DetailSection
            icon={BadgeCheck}
            eyebrow="Ownership"
            title="Assignment and next-action clarity"
            description="Keep ownership, branch control, and the next live follow-up visible for the team."
          >
            <div className="space-y-4">
              <div className="rounded-2xl bg-slate-50 px-4 py-4">
                <p className="text-[0.68rem] font-semibold uppercase tracking-[0.18em] text-slate-500">
                  Primary owner
                </p>
                <p className="mt-2 text-sm font-semibold text-slate-900">
                  {lead.assignedCounsellor?.name || 'Unassigned'}
                </p>
              </div>
              <div className="rounded-2xl bg-slate-50 px-4 py-4">
                <p className="text-[0.68rem] font-semibold uppercase tracking-[0.18em] text-slate-500">
                  Assignment roster
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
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
              <div className="rounded-2xl bg-slate-50 px-4 py-4">
                <p className="text-[0.68rem] font-semibold uppercase tracking-[0.18em] text-slate-500">
                  Next live action
                </p>
                <p className="mt-2 text-sm font-semibold text-slate-900">
                  {pendingFollowUps[0]?.notes || 'No pending follow-up scheduled.'}
                </p>
                <p className="mt-2 text-sm text-slate-500">
                  {pendingFollowUps[0]?.scheduledAt
                    ? formatDateTime(pendingFollowUps[0].scheduledAt)
                    : 'Schedule the next conversation to keep the workflow moving.'}
                </p>
              </div>
            </div>
          </DetailSection>
        </div>

        <div className="grid gap-6 xl:grid-cols-[1.02fr_0.98fr]">
          <DetailSection
            icon={Clock3}
            eyebrow="Follow-Ups"
            title="Timeline and completion trail"
            description="Every scheduled touchpoint stays visible with outcome notes, urgency, and timestamp evidence."
          >
            {visibleFollowUps.length ? (
              <div className="space-y-3">
                {visibleFollowUps.map((followUp) => (
                  <div
                    key={normalizeId(followUp._id)}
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
                      <StatusPill tone={toneFromStatus(followUp.status)}>
                        {String(followUp.status || 'pending').replace(/_/g, ' ')}
                      </StatusPill>
                    </div>
                    <p className="mt-3 text-sm leading-6 text-slate-700">
                      {followUp.notes || followUp.completionNotes || 'No follow-up note recorded.'}
                    </p>
                    {followUp.completedAt ? (
                      <p className="mt-2 text-xs text-slate-400">
                        Completed {formatDateTime(followUp.completedAt)}
                      </p>
                    ) : null}
                  </div>
                ))}
              </div>
            ) : (
              <EmptyState
                title="No follow-ups recorded"
                description="Schedule the first follow-up to start the lead engagement cadence."
              />
            )}
          </DetailSection>

          <div className="space-y-6">
            <DetailSection
              icon={NotebookPen}
              eyebrow="Notes"
              title="Team notes and handoff context"
              description="Use notes for operational context that should remain attached to the lead record."
            >
              {canAddNotes ? (
                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                  <label className="block space-y-2">
                    <span className="text-sm font-semibold text-slate-700">Add a new note</span>
                    <textarea
                      rows={4}
                      value={noteDraft}
                      onChange={(event) => setNoteDraft(event.target.value)}
                      className="ds-field w-full"
                      placeholder="Capture the latest call context, branch handoff note, or next-step instruction."
                    />
                  </label>
                  <div className="mt-3 flex justify-end">
                    <button
                      type="button"
                      onClick={handleAddNote}
                      disabled={noteSaving || !noteDraft.trim()}
                      className="ds-button-primary disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {noteSaving ? 'Saving...' : 'Save note'}
                    </button>
                  </div>
                </div>
              ) : null}

              <div className="mt-4 space-y-3">
                {visibleNotes.length ? (
                  visibleNotes.map((note) => (
                    <div key={normalizeId(note._id)} className="rounded-2xl bg-slate-50 px-4 py-4">
                      <p className="text-sm leading-6 text-slate-700">{note.content}</p>
                      <p className="mt-2 text-xs text-slate-400">{formatDateTime(note.createdAt)}</p>
                    </div>
                  ))
                ) : (
                  <p className="text-sm text-slate-500">No notes have been recorded yet.</p>
                )}
              </div>
            </DetailSection>

            <DetailSection
              icon={FileStack}
              eyebrow="Handoff"
              title="Documents and downstream execution"
              description="Lead records hand off cleanly into applications, documents, and student workspaces once the stage advances."
            >
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-2xl bg-slate-50 px-4 py-4">
                  <p className="text-[0.68rem] font-semibold uppercase tracking-[0.18em] text-slate-500">
                    Current handoff stage
                  </p>
                  <p className="mt-2 text-sm font-semibold text-slate-900">
                    {getLeadStageLabel(lead.stage || lead.status)}
                  </p>
                  <p className="mt-2 text-sm text-slate-500">
                    {lead.convertedToStudent
                      ? 'This lead is already converted and should continue inside student and application workflows.'
                      : 'Documents usually become active once the lead enters the application workflow.'}
                  </p>
                </div>
                <div className="rounded-2xl bg-slate-50 px-4 py-4">
                  <p className="text-[0.68rem] font-semibold uppercase tracking-[0.18em] text-slate-500">
                    Workspace shortcuts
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
            </DetailSection>
          </div>
        </div>

        <DetailSection
          icon={Workflow}
          eyebrow="Activity"
          title="Workflow evidence trail"
          description="Activity logs show when the record moved, who touched it, and which operational events were recorded."
        >
          {visibleActivities.length ? (
            <div className="grid gap-3 xl:grid-cols-2">
              {visibleActivities.map((activity) => (
                <div
                  key={normalizeId(activity._id || activity.createdAt || activity.description)}
                  className="rounded-2xl border border-slate-200 bg-slate-50/80 px-4 py-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <p className="text-sm font-semibold text-slate-950">
                      {String(activity.type || 'activity').replace(/_/g, ' ')}
                    </p>
                    <StatusPill tone={toneFromStatus(activity.type)}>
                      {String(activity.type || 'activity').replace(/_/g, ' ')}
                    </StatusPill>
                  </div>
                  <p className="mt-3 text-sm leading-6 text-slate-700">{activity.description}</p>
                  <p className="mt-2 text-xs text-slate-400">{formatDateTime(activity.createdAt)}</p>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState
              title="No activity entries yet"
              description="Workflow events will start to appear here as the lead moves through follow-ups, notes, and stage changes."
            />
          )}
        </DetailSection>
      </div>

      <ScheduleFollowUpModal
        open={scheduleOpen}
        leadName={leadName}
        onClose={() => setScheduleOpen(false)}
        onSubmit={handleScheduleFollowUp}
        submitting={scheduleSaving}
        initialValue={null}
      />
    </AppShell>
  );
}
