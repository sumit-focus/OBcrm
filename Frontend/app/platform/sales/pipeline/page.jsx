'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowRightLeft, GripVertical } from 'lucide-react';
import {
  ErrorState,
  LoadingState,
  StatusPill,
  formatCurrency,
  formatDateTime,
} from '@/components/app/shared';
import { SectionCard, SectionHeader } from '@/components/app/design-system';
import {
  SalesWorkspaceNav,
  inputClassName,
  stageTone,
} from '@/components/platform/sales/shared';
import { salesAPI, superAdminAPI } from '@/services/api';

const emptyMoveForm = {
  notes: '',
  lostReason: '',
  accountManagerId: '',
  onboardingManagerId: '',
  createInitialInvoice: true,
};

export default function PlatformSalesPipelinePage() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [stages, setStages] = useState([]);
  const [teamUsers, setTeamUsers] = useState([]);
  const [dragging, setDragging] = useState(null);
  const [dragOver, setDragOver] = useState('');
  const [pendingMove, setPendingMove] = useState(null);
  const [moveForm, setMoveForm] = useState(emptyMoveForm);
  const [movingLeadId, setMovingLeadId] = useState('');

  const loadPipeline = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [pipelineResponse, teamResponse] = await Promise.all([
        salesAPI.getPipeline(),
        superAdminAPI.getPlatformTeam(),
      ]);
      setStages(Array.isArray(pipelineResponse.data?.data?.stages) ? pipelineResponse.data.data.stages : []);
      setTeamUsers(Array.isArray(teamResponse.data?.data?.users) ? teamResponse.data.data.users : []);
    } catch (requestError) {
      setError(
        requestError?.response?.data?.message ||
          requestError?.message ||
          'Failed to load the sales pipeline.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPipeline();
  }, [loadPipeline]);

  const totals = useMemo(
    () => ({
      leads: stages.reduce((sum, stage) => sum + Number(stage.count || 0), 0),
      value: stages.reduce((sum, stage) => sum + Number(stage.value || 0), 0),
    }),
    [stages]
  );

  const managerOptions = teamUsers.filter((user) =>
    ['sales_manager', 'account_manager', 'onboarding_manager', 'super_admin'].includes(
      String(user.primaryRoleKey || user.role || '').toLowerCase()
    )
  );

  const accountManagers = managerOptions.filter((user) =>
    ['account_manager', 'sales_manager', 'super_admin'].includes(
      String(user.primaryRoleKey || user.role || '').toLowerCase()
    )
  );
  const onboardingManagers = managerOptions.filter((user) =>
    ['onboarding_manager', 'sales_manager', 'super_admin'].includes(
      String(user.primaryRoleKey || user.role || '').toLowerCase()
    )
  );

  const openMoveDialog = (lead, targetStage) => {
    setPendingMove({
      lead,
      targetStage,
      stageConfig: stages.find((item) => item.key === targetStage) || null,
    });
    setMoveForm(emptyMoveForm);
  };

  const confirmMove = async () => {
    if (!pendingMove?.lead?.id || !pendingMove?.targetStage) {
      return;
    }

    setMovingLeadId(String(pendingMove.lead.id));
    setError('');
    try {
      await salesAPI.moveStage(String(pendingMove.lead.id), {
        stage: pendingMove.targetStage,
        notes: moveForm.notes,
        lostReason: moveForm.lostReason,
        accountManagerId: moveForm.accountManagerId || undefined,
        onboardingManagerId: moveForm.onboardingManagerId || undefined,
        createInitialInvoice: moveForm.createInitialInvoice,
      });
      setPendingMove(null);
      setMoveForm(emptyMoveForm);
      await loadPipeline();
    } catch (requestError) {
      setError(
        requestError?.response?.data?.message ||
          requestError?.message ||
          'Failed to move the sales lead.'
      );
    } finally {
      setMovingLeadId('');
    }
  };

  const handleDrop = async (targetStage) => {
    if (!dragging || dragging.fromStage === targetStage) {
      setDragging(null);
      setDragOver('');
      return;
    }

    openMoveDialog(dragging.lead, targetStage);
    setDragging(null);
    setDragOver('');
  };

  if (loading) {
    return <LoadingState label="Loading sales pipeline..." />;
  }

  return (
    <div className="space-y-8">
      {error ? <ErrorState message={error} onRetry={loadPipeline} /> : null}

      <div>
        <p className="ds-eyebrow">Sales Pipeline</p>
        <h1 className="ds-title mt-2">Stage-driven revenue board</h1>
        <p className="ds-copy mt-2 max-w-4xl">
          Move SaaS prospects through qualification, demos, proposals, negotiation, and onboarding
          without losing task history or follow-up responsibility.
        </p>
      </div>

      <SalesWorkspaceNav />

      <SectionCard className="p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
              Pipeline totals
            </p>
            <h2 className="mt-2 text-2xl font-semibold text-slate-900">
              {totals.leads} live opportunities
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              {formatCurrency(Number(totals.value || 0))} total projected value
            </p>
          </div>
          <button
            type="button"
            onClick={loadPipeline}
            className="rounded-2xl border border-slate-200 px-4 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
          >
            Refresh board
          </button>
        </div>
      </SectionCard>

      <div className="overflow-x-auto pb-3">
        <div className="flex gap-4" style={{ minWidth: `${Math.max(stages.length, 1) * 300}px` }}>
          {stages.map((stage) => {
            const isDragTarget = dragOver === stage.key;

            return (
              <section
                key={stage.key}
                className={`w-[280px] flex-shrink-0 rounded-[2rem] border p-4 shadow-sm transition ${
                  isDragTarget ? 'border-teal-400 bg-teal-50' : 'border-slate-200 bg-white'
                }`}
                onDragLeave={() => setDragOver('')}
                onDragOver={(event) => {
                  event.preventDefault();
                  setDragOver(stage.key);
                }}
                onDrop={(event) => {
                  event.preventDefault();
                  handleDrop(stage.key);
                }}
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
                      {stage.name}
                    </p>
                    <p className="mt-2 text-2xl font-semibold text-slate-900">{stage.count || 0}</p>
                  </div>
                  <StatusPill tone={stageTone(stage.key)}>{stage.key}</StatusPill>
                </div>
                <p className="mt-2 text-sm text-slate-500">
                  {formatCurrency(Number(stage.value || 0))}
                </p>

                <div className="mt-4 space-y-3">
                  {(stage.leads || []).map((lead) => (
                    <article
                      key={lead.id}
                      draggable
                      onDragStart={() => setDragging({ lead, fromStage: stage.key })}
                      className={`rounded-3xl border border-slate-200 bg-slate-50 p-4 transition ${
                        movingLeadId === String(lead.id) ? 'opacity-50' : 'cursor-grab hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="font-semibold text-slate-900">{lead.companyName}</p>
                          <p className="mt-1 text-sm text-slate-500">
                            {lead.contactPerson} / {lead.assignedTo?.name || 'Unassigned'}
                          </p>
                        </div>
                        <GripVertical className="h-4 w-4 text-slate-400" />
                      </div>

                      <div className="mt-4 flex flex-wrap gap-2">
                        <StatusPill tone={stageTone(lead.priority)}>{lead.priority}</StatusPill>
                        <StatusPill tone="draft">{lead.desiredPlan || 'plan pending'}</StatusPill>
                      </div>

                      <div className="mt-4 space-y-2 text-sm text-slate-500">
                        <p>{formatCurrency(Number(lead.estimatedDealValue || 0))}</p>
                        <p>
                          Next follow-up:{' '}
                          {lead.nextFollowupAt ? formatDateTime(lead.nextFollowupAt) : 'Not scheduled'}
                        </p>
                        <p>Open tasks: {lead.openTasks || 0}</p>
                        <p>Probability: {lead.probability || 0}%</p>
                      </div>

                      <div className="mt-4 flex flex-wrap gap-2">
                        <Link
                          href={`/platform/sales/leads/${lead.id}`}
                          className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-white"
                        >
                          Open lead
                        </Link>
                        {stages
                          .filter((item) => item.key !== stage.key)
                          .slice(0, 2)
                          .map((item) => (
                            <button
                              key={item.key}
                              type="button"
                              onClick={() => openMoveDialog(lead, item.key)}
                              className="rounded-xl bg-slate-900 px-3 py-2 text-xs font-semibold text-white transition hover:bg-slate-800"
                            >
                              Move to {item.name}
                            </button>
                          ))}
                      </div>
                    </article>
                  ))}

                  {!stage.leads?.length ? (
                    <div className="rounded-3xl border border-dashed border-slate-300 bg-slate-50 px-4 py-10 text-center text-sm text-slate-400">
                      Drop a lead into {stage.name}
                    </div>
                  ) : null}
                </div>
              </section>
            );
          })}
        </div>
      </div>

      {pendingMove ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 p-4">
          <div className="w-full max-w-2xl rounded-[2rem] bg-white p-6 shadow-2xl">
            <SectionHeader
              eyebrow="Stage Transition"
              title={`Move ${pendingMove.lead.companyName} to ${pendingMove.stageConfig?.name || pendingMove.targetStage}`}
              description="Stage history, follow-up automation, and onboarding handoff will update automatically."
              actions={
                <button
                  type="button"
                  onClick={() => setPendingMove(null)}
                  className="rounded-2xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
                >
                  Close
                </button>
              }
            />

            <div className="mt-6 grid gap-4">
              <textarea
                className={`${inputClassName} min-h-[120px]`}
                placeholder="Why is this stage moving now?"
                value={moveForm.notes}
                onChange={(event) => setMoveForm((current) => ({ ...current, notes: event.target.value }))}
              />

              {pendingMove.targetStage === 'lost' ? (
                <input
                  className={inputClassName}
                  placeholder="Lost reason"
                  value={moveForm.lostReason}
                  onChange={(event) => setMoveForm((current) => ({ ...current, lostReason: event.target.value }))}
                />
              ) : null}

              {pendingMove.targetStage === 'won' ? (
                <div className="grid gap-4 md:grid-cols-2">
                  <select
                    className={inputClassName}
                    value={moveForm.accountManagerId}
                    onChange={(event) =>
                      setMoveForm((current) => ({ ...current, accountManagerId: event.target.value }))
                    }
                  >
                    <option value="">Select account manager</option>
                    {accountManagers.map((user) => (
                      <option key={user.id || user._id} value={user.id || user._id}>
                        {user.name} ({user.primaryRoleKey || user.role})
                      </option>
                    ))}
                  </select>
                  <select
                    className={inputClassName}
                    value={moveForm.onboardingManagerId}
                    onChange={(event) =>
                      setMoveForm((current) => ({ ...current, onboardingManagerId: event.target.value }))
                    }
                  >
                    <option value="">Select onboarding manager</option>
                    {onboardingManagers.map((user) => (
                      <option key={user.id || user._id} value={user.id || user._id}>
                        {user.name} ({user.primaryRoleKey || user.role})
                      </option>
                    ))}
                  </select>
                  <label className="md:col-span-2 inline-flex items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700">
                    <input
                      checked={moveForm.createInitialInvoice}
                      onChange={(event) =>
                        setMoveForm((current) => ({ ...current, createInitialInvoice: event.target.checked }))
                      }
                      type="checkbox"
                    />
                    Generate the initial billing handoff invoice when possible
                  </label>
                </div>
              ) : null}

              <div className="flex flex-wrap justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setPendingMove(null)}
                  className="rounded-2xl border border-slate-200 px-4 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={confirmMove}
                  disabled={movingLeadId === String(pendingMove.lead.id)}
                  className="inline-flex items-center gap-2 rounded-2xl bg-slate-900 px-5 py-3 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60"
                >
                  <ArrowRightLeft className="h-4 w-4" />
                  {movingLeadId === String(pendingMove.lead.id) ? 'Moving...' : 'Confirm move'}
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
