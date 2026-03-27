'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useParams } from 'next/navigation';
import { RefreshCw } from 'lucide-react';
import AppShell from '@/components/app/app-shell';
import { DataTableSurface, InlineStats, SectionCard, SectionHeader } from '@/components/app/design-system';
import {
  ErrorState,
  LoadingState,
  StatusPill,
  formatDateTime,
} from '@/components/app/shared';
import { CompleteFollowUpModal, ScheduleFollowUpModal } from '@/components/leads/follow-up-modals';
import { funnelAPI, leadAPI } from '@/services/api';
import { getEntityLabel } from '@/services/access';

const sortFollowUps = (items: any[] = []) =>
  items
    .slice()
    .sort(
      (left, right) =>
        new Date(left.scheduledAt || left.dueAt || 0).getTime() -
        new Date(right.scheduledAt || right.dueAt || 0).getTime()
    );

const stageTone = (status: string) => {
  if (status === 'completed') {
    return 'completed';
  }
  if (status === 'active') {
    return 'pending';
  }
  if (status === 'skipped') {
    return 'draft';
  }
  return 'due_today';
};

export default function LeadDetailPage() {
  const params = useParams();
  const leadId = params?.id as string;

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [lead, setLead] = useState<any>(null);
  const [assignments, setAssignments] = useState<any[]>([]);
  const [stageJourney, setStageJourney] = useState<any>(null);
  const [followUpPolicy, setFollowUpPolicy] = useState<any>(null);
  const [scheduleModalOpen, setScheduleModalOpen] = useState(false);
  const [completeItem, setCompleteItem] = useState<any>(null);
  const [submitting, setSubmitting] = useState(false);
  const [stageTarget, setStageTarget] = useState('');
  const [stageNotes, setStageNotes] = useState('');

  const loadLead = useCallback(async () => {
    if (!leadId) {
      return;
    }

    setLoading(true);
    setError('');
    try {
      const response = await leadAPI.getLead(leadId);
      const data = response.data?.data || {};
      setLead(data.lead || null);
      setAssignments(Array.isArray(data.assignments) ? data.assignments : []);
      setStageJourney(data.stageJourney || null);
      setFollowUpPolicy(data.followUpPolicy || null);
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
    loadLead();
  }, [loadLead]);

  const followUps = useMemo(() => sortFollowUps(lead?.followUps || []), [lead?.followUps]);
  const activeStage = stageJourney?.currentStage || null;
  const nextStage = useMemo(
    () =>
      (stageJourney?.timeline || []).find(
        (item: any) => item.status === 'pending' || item.status === 'active'
      ) || null,
    [stageJourney?.timeline]
  );

  useEffect(() => {
    if (nextStage?.key) {
      setStageTarget(nextStage.key);
    }
  }, [nextStage?.key]);

  const stats = useMemo(
    () => [
      {
        label: 'Cycle',
        value: lead?.followupCycleActive ? 'Active' : 'Closed',
        helper: lead?.leadStatus || lead?.status || 'active',
      },
      {
        label: 'Next Follow-up',
        value: lead?.nextFollowUp ? formatDateTime(lead.nextFollowUp) : 'Not scheduled',
        helper: followUpPolicy?.mandatoryNextFollowUp !== false
          ? 'Mandatory while cycle is active'
          : 'Optional by tenant policy',
      },
      {
        label: 'Current Stage',
        value: activeStage?.name || lead?.currentStage || lead?.status || 'New',
        helper: activeStage?.responsibleRole || 'Assignment-safe handoff',
      },
      {
        label: 'Working Window',
        value:
          followUpPolicy?.workingHoursStart && followUpPolicy?.workingHoursEnd
            ? `${followUpPolicy.workingHoursStart} - ${followUpPolicy.workingHoursEnd}`
            : 'Unrestricted until configured',
        helper: Array.isArray(followUpPolicy?.workingDays) && followUpPolicy.workingDays.length
          ? `${followUpPolicy.workingDays.length} working days`
          : 'Uses tenant default',
      },
    ],
    [activeStage?.name, activeStage?.responsibleRole, followUpPolicy, lead?.currentStage, lead?.followupCycleActive, lead?.leadStatus, lead?.nextFollowUp, lead?.status]
  );

  const handleScheduleFollowUp = async (form: any) => {
    setSubmitting(true);
    setError('');
    try {
      await leadAPI.scheduleFollowUp(leadId, form);
      setScheduleModalOpen(false);
      await loadLead();
    } catch (requestError: any) {
      setError(
        requestError?.response?.data?.message ||
          requestError?.message ||
          'Failed to schedule the follow-up.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleCompleteFollowUp = async (form: any) => {
    if (!completeItem) {
      return;
    }

    setSubmitting(true);
    setError('');
    try {
      await leadAPI.completeFollowUp(leadId, completeItem._id, form);
      setCompleteItem(null);
      await loadLead();
    } catch (requestError: any) {
      setError(
        requestError?.response?.data?.message ||
          requestError?.message ||
          'Failed to complete the follow-up.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleMoveStage = async () => {
    if (!stageTarget) {
      return;
    }

    setSubmitting(true);
    setError('');
    try {
      await funnelAPI.moveLead(leadId, {
        stageKey: stageTarget,
        notes: stageNotes,
        reason: 'Lead profile workflow update',
      });
      setStageNotes('');
      await loadLead();
    } catch (requestError: any) {
      setError(
        requestError?.response?.data?.message ||
          requestError?.message ||
          'Failed to move the lead stage.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AppShell
      title={lead ? `${getEntityLabel(lead, 'Lead')} Profile` : 'Lead Profile'}
      description="Track stage progression, follow-up loop enforcement, and assignment-safe workflow handoff from one production lead workspace."
      actions={
        <>
          <Link href="/tenant/leads" className="ds-button-secondary">
            Back to leads
          </Link>
          <Link href="/tenant/settings/followup-rules" className="ds-button-secondary">
            Follow-up rules
          </Link>
          <button type="button" onClick={() => setScheduleModalOpen(true)} className="ds-button-primary">
            Schedule follow-up
          </button>
          <button type="button" onClick={loadLead} className="ds-button-secondary">
            <RefreshCw className="h-4 w-4" />
            Refresh
          </button>
        </>
      }
    >
      {loading ? <LoadingState label="Loading lead profile..." /> : null}
      {!loading && error ? <ErrorState message={error} onRetry={loadLead} /> : null}

      {!loading && !error && lead ? (
        <div className="space-y-6">
          <SectionCard tone="muted">
            <SectionHeader
              eyebrow="Lead Journey"
              title={`${lead.name || `${lead.firstName || ''} ${lead.lastName || ''}`.trim() || 'Lead'} workflow`}
              description="Stage handoffs, follow-up continuity, and operational visibility stay in sync with the backend automation engine."
            />
            <InlineStats className="mt-6" items={stats} />
          </SectionCard>

          <div className="grid gap-6 xl:grid-cols-[minmax(0,1.3fr)_360px]">
            <SectionCard>
              <SectionHeader
                eyebrow="Stage Timeline"
                title="Full lead journey"
                description="Completed stages are preserved, the active stage is highlighted, and pending stages show the next responsible role or user."
              />
              <div className="mt-6 grid gap-4 lg:grid-cols-2">
                {(stageJourney?.timeline || []).map((stage: any) => (
                  <article key={stage.key} className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
                          {stage.key}
                        </p>
                        <h3 className="mt-2 text-lg font-semibold text-slate-950">{stage.name}</h3>
                      </div>
                      <StatusPill tone={stageTone(stage.status)}>{stage.status}</StatusPill>
                    </div>
                    <div className="mt-4 space-y-2 text-sm text-slate-600">
                      <p>
                        Responsible: {stage.responsibleUser?.name || stage.responsibleRole || 'Auto-resolved'}
                      </p>
                      <p>
                        Completed: {stage.changedAt ? formatDateTime(stage.changedAt) : 'Not yet'}
                      </p>
                      <p>
                        Requirements:{' '}
                        {stage.completionRequirements?.length
                          ? stage.completionRequirements.join(', ')
                          : 'No mandatory checklist'}
                      </p>
                      <p>
                        Notes: {stage.notes || stage.description || 'No stage notes yet'}
                      </p>
                    </div>
                  </article>
                ))}
              </div>
            </SectionCard>

            <div className="space-y-6">
              <SectionCard>
                <SectionHeader
                  eyebrow="Assignments"
                  title="Current owners"
                  description="The active assignees remain aligned with stage responsibility and tenant scope."
                />
                <div className="mt-6 flex flex-wrap gap-2">
                  {assignments.length ? (
                    assignments.map((assignment) => (
                      <span
                        key={assignment.userId}
                        className="rounded-full border border-slate-200 bg-slate-50 px-4 py-2 text-sm font-semibold text-slate-700"
                      >
                        {assignment.userName}
                        {assignment.isPrimary ? ' (Primary)' : ''}
                      </span>
                    ))
                  ) : (
                    <span className="text-sm text-slate-500">No assignee mapped yet.</span>
                  )}
                </div>
              </SectionCard>

              <SectionCard>
                <SectionHeader
                  eyebrow="Stage Action"
                  title="Move the lead"
                  description="Stage changes log history, update the current stage, and notify the next responsible teammate."
                />
                <div className="mt-6 space-y-4">
                  <select
                    className="ds-field"
                    value={stageTarget}
                    onChange={(event) => setStageTarget(event.target.value)}
                  >
                    <option value="">Select the next stage</option>
                    {(stageJourney?.availableStages || []).map((stage: any) => (
                      <option key={stage._id} value={stage.key}>
                        {stage.name}
                      </option>
                    ))}
                  </select>
                  <textarea
                    rows={4}
                    className="ds-field"
                    placeholder="Add context for the handoff or stage completion..."
                    value={stageNotes}
                    onChange={(event) => setStageNotes(event.target.value)}
                  />
                  <button
                    type="button"
                    disabled={!stageTarget || submitting}
                    onClick={handleMoveStage}
                    className="ds-button-primary disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {submitting ? 'Saving...' : 'Move stage'}
                  </button>
                </div>
              </SectionCard>
            </div>
          </div>

          <DataTableSurface>
            <SectionHeader
              eyebrow="Follow-up Loop"
              title="Scheduled touchpoints"
              description="Completing a follow-up can only close cleanly when the next action is scheduled or a terminal outcome safely stops the cycle."
            />
            {followUps.length ? (
              <div className="ds-table-wrap mt-6">
                <table className="ds-table min-w-[980px]">
                  <thead>
                    <tr>
                      <th>Scheduled</th>
                      <th>Assigned</th>
                      <th>Method</th>
                      <th>Status</th>
                      <th>Outcome</th>
                      <th>Stage</th>
                      <th>Notes</th>
                      <th className="text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {followUps.map((item: any) => (
                      <tr key={item._id}>
                        <td>{formatDateTime(item.scheduledAt || item.dueAt)}</td>
                        <td>{item.counsellorName || item.assignedTo?.name || 'Auto-assigned'}</td>
                        <td className="capitalize">{String(item.type || 'call').replace(/_/g, ' ')}</td>
                        <td>
                          <StatusPill tone={item.status === 'overdue' ? 'overdue' : item.status}>
                            {item.status}
                          </StatusPill>
                        </td>
                        <td>{item.outcomeType ? item.outcomeType.replace(/_/g, ' ') : 'Pending'}</td>
                        <td>{item.sourceStage || lead.currentStage || lead.status}</td>
                        <td>{item.completionNotes || item.notes || 'No notes yet'}</td>
                        <td className="text-right">
                          {item.status !== 'completed' && item.status !== 'cancelled' ? (
                            <button
                              type="button"
                              onClick={() => setCompleteItem(item)}
                              className="ds-button-primary px-3 py-2"
                            >
                              Complete
                            </button>
                          ) : null}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="mt-6 rounded-3xl border border-dashed border-slate-200 bg-slate-50 p-10 text-center text-sm text-slate-500">
                No follow-ups are scheduled yet. Use the action above to start the cycle.
              </div>
            )}
          </DataTableSurface>
        </div>
      ) : null}

      <ScheduleFollowUpModal
        open={scheduleModalOpen}
        leadName={lead?.name || lead?.firstName}
        onClose={() => setScheduleModalOpen(false)}
        onSubmit={handleScheduleFollowUp}
        submitting={submitting}
        initialValue={undefined}
      />

      <CompleteFollowUpModal
        open={Boolean(completeItem)}
        followUp={completeItem}
        leadName={lead?.name || lead?.firstName}
        counsellorName={assignments[0]?.userName || ''}
        onClose={() => setCompleteItem(null)}
        onSubmit={handleCompleteFollowUp}
        submitting={submitting}
      />
    </AppShell>
  );
}
