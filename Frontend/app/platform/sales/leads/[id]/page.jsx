'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { CalendarPlus, CheckCircle2, FileText, MessageSquarePlus, MoveRight } from 'lucide-react';
import {
  DataTableSurface,
  InlineStats,
  SectionCard,
  SectionHeader,
} from '@/components/app/design-system';
import {
  ErrorState,
  LoadingState,
  StatusPill,
  formatCurrency,
  formatDateTime,
} from '@/components/app/shared';
import {
  LeadMetaPills,
  MiniTimeline,
  SalesWorkspaceNav,
  dateInputValue,
  inputClassName,
  stageTone,
  taskTone,
  textareaClassName,
} from '@/components/platform/sales/shared';
import { salesAPI, superAdminAPI } from '@/services/api';

const emptyStageForm = {
  stage: '',
  notes: '',
  lostReason: '',
  accountManagerId: '',
  onboardingManagerId: '',
  createInitialInvoice: true,
};

const emptyDemoForm = {
  scheduledDate: '',
  scheduledTime: '10:00',
  duration: 45,
  meetingLink: '',
  assignedRep: '',
  notes: '',
};

const emptyProposalForm = {
  planKey: 'starter',
  subtotal: 0,
  discountValue: 0,
  onboardingFee: 0,
  setupFee: 0,
  modules: 'crm, onboarding, billing',
  currency: 'USD',
  status: 'draft',
  notes: '',
};

const emptyActivityForm = {
  type: 'note',
  title: '',
  description: '',
  outcome: '',
};

const buildCompletionFormMap = (tasks = []) =>
  tasks.reduce((accumulator, task) => {
    accumulator[String(task._id)] = {
      completionNote: '',
      outcome: task.type === 'followup' ? 'completed' : 'done',
      nextFollowupDate: task.type === 'followup' ? dateInputValue(new Date(Date.now() + 24 * 60 * 60 * 1000)) : '',
      nextFollowupTime: task.type === 'followup' ? '10:00' : '',
      lostReason: '',
      accountManagerId: '',
      onboardingManagerId: '',
      createInitialInvoice: true,
    };
    return accumulator;
  }, {});

export default function PlatformSalesLeadDetailPage() {
  const params = useParams();
  const leadId = String(params?.id || '');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [savingState, setSavingState] = useState('');
  const [detail, setDetail] = useState(null);
  const [teamUsers, setTeamUsers] = useState([]);
  const [stageForm, setStageForm] = useState(emptyStageForm);
  const [demoForm, setDemoForm] = useState(emptyDemoForm);
  const [proposalForm, setProposalForm] = useState(emptyProposalForm);
  const [activityForm, setActivityForm] = useState(emptyActivityForm);
  const [completionForms, setCompletionForms] = useState({});

  const loadDetail = useCallback(async () => {
    if (!leadId) {
      return;
    }

    setLoading(true);
    setError('');
    try {
      const [leadResponse, teamResponse] = await Promise.all([
        salesAPI.getLead(leadId),
        superAdminAPI.getPlatformTeam(),
      ]);
      const nextDetail = leadResponse.data?.data || null;
      const users = Array.isArray(teamResponse.data?.data?.users) ? teamResponse.data.data.users : [];
      setDetail(nextDetail);
      setTeamUsers(users);
      setStageForm((current) => ({ ...current, stage: nextDetail?.lead?.pipelineStage || '' }));
      setDemoForm((current) => ({ ...current, assignedRep: nextDetail?.lead?.assignedTo?.id || current.assignedRep }));
      setProposalForm((current) => ({
        ...current,
        planKey: nextDetail?.lead?.desiredPlan || current.planKey,
        subtotal: Number(nextDetail?.lead?.estimatedDealValue || 0) || current.subtotal,
      }));
      setCompletionForms(buildCompletionFormMap(nextDetail?.tasks || []));
    } catch (requestError) {
      setError(
        requestError?.response?.data?.message ||
          requestError?.message ||
          'Failed to load the sales lead.'
      );
    } finally {
      setLoading(false);
    }
  }, [leadId]);

  useEffect(() => {
    loadDetail();
  }, [loadDetail]);

  const executeAction = async (key, action) => {
    setSavingState(key);
    setError('');
    try {
      await action();
      await loadDetail();
    } catch (requestError) {
      setError(
        requestError?.response?.data?.message ||
          requestError?.message ||
          'The sales action failed.'
      );
    } finally {
      setSavingState('');
    }
  };

  if (loading || !detail) {
    return <LoadingState label="Loading sales lead workspace..." />;
  }

  const lead = detail.lead;
  const opportunity = detail.opportunity || {};
  const account = detail.account || null;
  const stages = Array.isArray(detail.config?.stages) ? detail.config.stages : [];
  const salesUsers = teamUsers.filter((user) =>
    ['sales_manager', 'sales_rep', 'account_manager', 'onboarding_manager', 'super_admin', 'super_admin_manager'].includes(
      String(user.primaryRoleKey || user.role || '').toLowerCase()
    )
  );
  const accountManagers = salesUsers.filter((user) =>
    ['account_manager', 'sales_manager', 'super_admin'].includes(
      String(user.primaryRoleKey || user.role || '').toLowerCase()
    )
  );
  const onboardingManagers = salesUsers.filter((user) =>
    ['onboarding_manager', 'sales_manager', 'super_admin'].includes(
      String(user.primaryRoleKey || user.role || '').toLowerCase()
    )
  );
  const stats = [
    {
      label: 'Deal Value',
      value: formatCurrency(Number(lead?.estimatedDealValue || 0)),
      helper: `${opportunity?.probability || 0}% probability`,
    },
    {
      label: 'Open Tasks',
      value: (detail.tasks || []).filter((task) => task.status !== 'completed').length,
      helper: `${(detail.tasks || []).filter((task) => task.status === 'overdue').length} overdue`,
    },
    {
      label: 'Demos',
      value: detail.demos?.length || 0,
      helper: lead?.latestDemoOutcome || 'no outcome yet',
    },
    {
      label: 'Proposals',
      value: detail.proposals?.length || 0,
      helper: lead?.latestProposalStatus || 'not sent yet',
    },
  ];

  return (
    <div className="space-y-8">
      {error ? <ErrorState message={error} onRetry={loadDetail} /> : null}

      <div>
        <p className="ds-eyebrow">Sales Lead Detail</p>
        <h1 className="ds-title mt-2">{lead?.companyName}</h1>
        <p className="ds-copy mt-2 max-w-4xl">
          Keep the entire SaaS sales cycle for this prospect in one live workspace.
        </p>
      </div>

      <SalesWorkspaceNav />

      <SectionCard className="p-6">
        <div className="flex flex-col gap-6 xl:flex-row xl:items-start xl:justify-between">
          <div className="space-y-4">
            <div>
              <p className="text-sm font-semibold uppercase tracking-[0.2em] text-slate-500">
                {lead?.contactPerson}
              </p>
              <h2 className="mt-2 text-3xl font-semibold text-slate-950">{lead?.companyName}</h2>
              <p className="mt-2 text-sm text-slate-500">
                {lead?.email || 'No email'} / {lead?.phone || 'No phone'} / {lead?.country || 'No country'}
              </p>
            </div>
            <LeadMetaPills lead={lead} />
            <div className="flex flex-wrap gap-3 text-sm text-slate-500">
              <span>Owner: {lead?.owner?.name || 'Unknown'}</span>
              <span>Assigned: {lead?.assignedTo?.name || 'Unassigned'}</span>
              <span>
                Next follow-up:{' '}
                {lead?.nextFollowupAt ? formatDateTime(lead.nextFollowupAt) : 'Not scheduled'}
              </span>
            </div>
            {account ? (
              <div className="flex flex-wrap gap-2">
                <StatusPill tone={stageTone(account.onboardingStatus)}>{account.onboardingStatus}</StatusPill>
                <StatusPill tone={stageTone(account.billingStatus)}>{account.billingStatus}</StatusPill>
                {!account.tenantId ? (
                  <Link
                    href={`/platform/onboarding?salesAccountId=${account._id}`}
                    className="rounded-2xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-800"
                  >
                    Launch onboarding
                  </Link>
                ) : (
                  <Link
                    href={`/platform/tenants/${account.tenantId._id || account.tenantId.id}`}
                    className="rounded-2xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-800"
                  >
                    Open tenant
                  </Link>
                )}
              </div>
            ) : null}
          </div>

          <div className="w-full max-w-lg rounded-[2rem] border border-slate-200 bg-slate-50 p-5">
            <InlineStats className="mt-1" columns={2} items={stats} />
          </div>
        </div>
      </SectionCard>

      <div className="grid gap-6 xl:grid-cols-[0.95fr_1.05fr]">
        <SectionCard className="p-6">
          <SectionHeader
            eyebrow="Stage Control"
            title="Move this deal"
            description="Stage transitions log history, trigger automation, and can generate onboarding handoff."
          />

          <div className="mt-6 grid gap-4">
            <select
              className={inputClassName}
              value={stageForm.stage}
              onChange={(event) => setStageForm((current) => ({ ...current, stage: event.target.value }))}
            >
              {stages.map((stage) => (
                <option key={stage.key} value={stage.key}>
                  {stage.name}
                </option>
              ))}
            </select>
            <textarea
              className={textareaClassName}
              placeholder="What happened at this step?"
              value={stageForm.notes}
              onChange={(event) => setStageForm((current) => ({ ...current, notes: event.target.value }))}
            />
            {stageForm.stage === 'lost' ? (
              <input
                className={inputClassName}
                placeholder="Lost reason"
                value={stageForm.lostReason}
                onChange={(event) => setStageForm((current) => ({ ...current, lostReason: event.target.value }))}
              />
            ) : null}
            {stageForm.stage === 'won' ? (
              <div className="grid gap-4 md:grid-cols-2">
                <select
                  className={inputClassName}
                  value={stageForm.accountManagerId}
                  onChange={(event) =>
                    setStageForm((current) => ({ ...current, accountManagerId: event.target.value }))
                  }
                >
                  <option value="">Account manager</option>
                  {accountManagers.map((user) => (
                    <option key={user.id || user._id} value={user.id || user._id}>
                      {user.name}
                    </option>
                  ))}
                </select>
                <select
                  className={inputClassName}
                  value={stageForm.onboardingManagerId}
                  onChange={(event) =>
                    setStageForm((current) => ({ ...current, onboardingManagerId: event.target.value }))
                  }
                >
                  <option value="">Onboarding manager</option>
                  {onboardingManagers.map((user) => (
                    <option key={user.id || user._id} value={user.id || user._id}>
                      {user.name}
                    </option>
                  ))}
                </select>
                <label className="md:col-span-2 inline-flex items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700">
                  <input
                    checked={stageForm.createInitialInvoice}
                    type="checkbox"
                    onChange={(event) =>
                      setStageForm((current) => ({ ...current, createInitialInvoice: event.target.checked }))
                    }
                  />
                  Create the initial billing handoff invoice when possible
                </label>
              </div>
            ) : null}
            <button
              type="button"
              disabled={savingState === 'move-stage'}
              onClick={() => executeAction('move-stage', () => salesAPI.moveStage(leadId, stageForm))}
              className="inline-flex items-center gap-2 rounded-2xl bg-slate-900 px-5 py-3 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60"
            >
              <MoveRight className="h-4 w-4" />
              {savingState === 'move-stage' ? 'Moving stage...' : 'Apply stage change'}
            </button>
          </div>
        </SectionCard>

        <SectionCard className="p-6">
          <SectionHeader
            eyebrow="Activity Log"
            title="Timeline and notes"
            description="Every note, demo, proposal, and stage update is visible in the same place."
            actions={
              <button
                type="button"
                disabled={savingState === 'add-activity'}
                onClick={() =>
                  executeAction('add-activity', () =>
                    salesAPI.addActivity(leadId, activityForm).then(() => setActivityForm(emptyActivityForm))
                  )
                }
                className="inline-flex items-center gap-2 rounded-2xl bg-slate-900 px-4 py-3 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60"
              >
                <MessageSquarePlus className="h-4 w-4" />
                {savingState === 'add-activity' ? 'Saving...' : 'Log activity'}
              </button>
            }
          />

          <div className="mt-6 grid gap-4">
            <div className="grid gap-4 md:grid-cols-3">
              <select
                className={inputClassName}
                value={activityForm.type}
                onChange={(event) => setActivityForm((current) => ({ ...current, type: event.target.value }))}
              >
                {['note', 'call', 'email', 'meeting', 'demo', 'proposal', 'followup'].map((value) => (
                  <option key={value} value={value}>
                    {value}
                  </option>
                ))}
              </select>
              <input
                className={inputClassName}
                value={activityForm.title}
                onChange={(event) => setActivityForm((current) => ({ ...current, title: event.target.value }))}
                placeholder="Activity title"
              />
              <input
                className={inputClassName}
                value={activityForm.outcome}
                onChange={(event) => setActivityForm((current) => ({ ...current, outcome: event.target.value }))}
                placeholder="Outcome"
              />
            </div>
            <textarea
              className={textareaClassName}
              value={activityForm.description}
              onChange={(event) => setActivityForm((current) => ({ ...current, description: event.target.value }))}
              placeholder="Describe the interaction or decision"
            />
            <MiniTimeline items={detail.activities || []} />
          </div>
        </SectionCard>
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <SectionCard className="p-6">
          <SectionHeader
            eyebrow="Book Demo"
            title="Schedule a product walkthrough"
            description="Demos are fully wired into stage progression and follow-up automation."
          />

          <div className="mt-6 grid gap-4">
            <div className="grid gap-4 md:grid-cols-2">
              <input
                className={inputClassName}
                type="date"
                value={demoForm.scheduledDate}
                onChange={(event) => setDemoForm((current) => ({ ...current, scheduledDate: event.target.value }))}
              />
              <input
                className={inputClassName}
                type="time"
                value={demoForm.scheduledTime}
                onChange={(event) => setDemoForm((current) => ({ ...current, scheduledTime: event.target.value }))}
              />
              <input
                className={inputClassName}
                type="number"
                min="15"
                value={demoForm.duration}
                onChange={(event) => setDemoForm((current) => ({ ...current, duration: event.target.value }))}
                placeholder="Duration minutes"
              />
              <select
                className={inputClassName}
                value={demoForm.assignedRep}
                onChange={(event) => setDemoForm((current) => ({ ...current, assignedRep: event.target.value }))}
              >
                <option value="">Assign rep</option>
                {salesUsers.map((user) => (
                  <option key={user.id || user._id} value={user.id || user._id}>
                    {user.name}
                  </option>
                ))}
              </select>
            </div>
            <input
              className={inputClassName}
              value={demoForm.meetingLink}
              onChange={(event) => setDemoForm((current) => ({ ...current, meetingLink: event.target.value }))}
              placeholder="Meeting link"
            />
            <textarea
              className={textareaClassName}
              value={demoForm.notes}
              onChange={(event) => setDemoForm((current) => ({ ...current, notes: event.target.value }))}
              placeholder="Prep notes, agenda, stakeholders"
            />
            <button
              type="button"
              disabled={savingState === 'schedule-demo'}
              onClick={() =>
                executeAction('schedule-demo', () =>
                  salesAPI.scheduleDemo(leadId, demoForm).then(() => {
                    setDemoForm((current) => ({ ...current, scheduledDate: '', notes: '', meetingLink: '' }));
                  })
                )
              }
              className="inline-flex items-center gap-2 rounded-2xl bg-slate-900 px-5 py-3 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60"
            >
              <CalendarPlus className="h-4 w-4" />
              {savingState === 'schedule-demo' ? 'Scheduling...' : 'Schedule demo'}
            </button>
          </div>
        </SectionCard>

        <SectionCard className="p-6">
          <SectionHeader
            eyebrow="Proposal"
            title="Create a commercial offer"
            description="Package pricing, onboarding fee, and proposal status in one place."
          />

          <div className="mt-6 grid gap-4">
            <div className="grid gap-4 md:grid-cols-2">
              <select
                className={inputClassName}
                value={proposalForm.planKey}
                onChange={(event) => setProposalForm((current) => ({ ...current, planKey: event.target.value }))}
              >
                {['starter', 'growth', 'enterprise'].map((value) => (
                  <option key={value} value={value}>
                    {value}
                  </option>
                ))}
              </select>
              <select
                className={inputClassName}
                value={proposalForm.status}
                onChange={(event) => setProposalForm((current) => ({ ...current, status: event.target.value }))}
              >
                {['draft', 'sent'].map((value) => (
                  <option key={value} value={value}>
                    {value}
                  </option>
                ))}
              </select>
              <input
                className={inputClassName}
                type="number"
                min="0"
                value={proposalForm.subtotal}
                onChange={(event) => setProposalForm((current) => ({ ...current, subtotal: event.target.value }))}
                placeholder="Subtotal"
              />
              <input
                className={inputClassName}
                type="number"
                min="0"
                value={proposalForm.discountValue}
                onChange={(event) => setProposalForm((current) => ({ ...current, discountValue: event.target.value }))}
                placeholder="Discount"
              />
              <input
                className={inputClassName}
                type="number"
                min="0"
                value={proposalForm.onboardingFee}
                onChange={(event) => setProposalForm((current) => ({ ...current, onboardingFee: event.target.value }))}
                placeholder="Onboarding fee"
              />
              <input
                className={inputClassName}
                type="number"
                min="0"
                value={proposalForm.setupFee}
                onChange={(event) => setProposalForm((current) => ({ ...current, setupFee: event.target.value }))}
                placeholder="Setup fee"
              />
            </div>
            <input
              className={inputClassName}
              value={proposalForm.modules}
              onChange={(event) => setProposalForm((current) => ({ ...current, modules: event.target.value }))}
              placeholder="Modules, comma separated"
            />
            <textarea
              className={textareaClassName}
              value={proposalForm.notes}
              onChange={(event) => setProposalForm((current) => ({ ...current, notes: event.target.value }))}
              placeholder="Proposal notes and terms"
            />
            <button
              type="button"
              disabled={savingState === 'create-proposal'}
              onClick={() =>
                executeAction('create-proposal', () =>
                  salesAPI.createProposal(leadId, {
                    ...proposalForm,
                    subtotal: Number(proposalForm.subtotal || 0),
                    discountValue: Number(proposalForm.discountValue || 0),
                    onboardingFee: Number(proposalForm.onboardingFee || 0),
                    setupFee: Number(proposalForm.setupFee || 0),
                    modules: String(proposalForm.modules || '')
                      .split(',')
                      .map((item) => item.trim())
                      .filter(Boolean),
                  }).then(() => setProposalForm((current) => ({ ...current, notes: '' })))
                )
              }
              className="inline-flex items-center gap-2 rounded-2xl bg-slate-900 px-5 py-3 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60"
            >
              <FileText className="h-4 w-4" />
              {savingState === 'create-proposal' ? 'Creating...' : 'Create proposal'}
            </button>
          </div>
        </SectionCard>

        <SectionCard className="p-6">
          <SectionHeader
            eyebrow="Commercial History"
            title="Demos and proposals"
            description="Update outcomes without leaving the lead record."
          />

          <div className="mt-6 space-y-4">
            {(detail.demos || []).map((demo) => (
              <div key={demo._id} className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-semibold text-slate-900">{formatDateTime(demo.scheduledAt)}</p>
                    <p className="mt-1 text-sm text-slate-500">{demo.assignedRep?.name || 'Rep pending'}</p>
                  </div>
                  <StatusPill tone={stageTone(demo.outcome)}>{demo.outcome}</StatusPill>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  {['attended', 'no_show', 'needs_followup', 'ready_for_proposal'].map((outcome) => (
                    <button
                      key={outcome}
                      type="button"
                      disabled={savingState === `demo-${demo._id}-${outcome}`}
                      onClick={() =>
                        executeAction(`demo-${demo._id}-${outcome}`, () =>
                          salesAPI.updateDemo(String(demo._id), { outcome })
                        )
                      }
                      className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-white disabled:opacity-60"
                    >
                      Mark {outcome.replace(/_/g, ' ')}
                    </button>
                  ))}
                </div>
              </div>
            ))}

            {(detail.proposals || []).map((proposal) => (
              <div key={proposal._id} className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-semibold text-slate-900">{proposal.proposalNumber}</p>
                    <p className="mt-1 text-sm text-slate-500">
                      {formatCurrency(Number(proposal.totalValue || 0), proposal.currency || 'USD')}
                    </p>
                  </div>
                  <StatusPill tone={stageTone(proposal.status)}>{proposal.status}</StatusPill>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  {['sent', 'viewed', 'accepted', 'rejected'].map((status) => (
                    <button
                      key={status}
                      type="button"
                      disabled={savingState === `proposal-${proposal._id}-${status}`}
                      onClick={() =>
                        executeAction(`proposal-${proposal._id}-${status}`, () =>
                          salesAPI.updateProposal(String(proposal._id), {
                            status,
                            markLost: status === 'rejected',
                          })
                        )
                      }
                      className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-white disabled:opacity-60"
                    >
                      Mark {status}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </SectionCard>
      </div>

      <DataTableSurface className="p-6">
        <SectionHeader
          eyebrow="Task Queue"
          title="Complete the current work"
          description="Follow-ups require the next action unless the deal is being marked won or lost."
        />

        <div className="mt-6 space-y-4">
          {(detail.tasks || []).map((task) => {
            const form = completionForms[String(task._id)] || {};
            return (
              <div key={task._id} className="rounded-[1.75rem] border border-slate-200 bg-slate-50 p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="font-semibold text-slate-900">{task.title}</p>
                    <p className="mt-1 text-sm text-slate-500">{task.description || 'No description recorded.'}</p>
                    <div className="mt-3 flex flex-wrap gap-3 text-xs text-slate-500">
                      <span>{task.type}</span>
                      <span>Due {task.dueAt ? formatDateTime(task.dueAt) : 'unscheduled'}</span>
                      <span>Assigned to {task.assignedTo?.name || 'unassigned'}</span>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <StatusPill tone={taskTone(task.status)}>{task.status}</StatusPill>
                    <StatusPill tone={stageTone(task.priority)}>{task.priority}</StatusPill>
                  </div>
                </div>

                {task.status !== 'completed' ? (
                  <div className="mt-5 grid gap-4">
                    <textarea
                      className={textareaClassName}
                      value={form.completionNote || ''}
                      onChange={(event) =>
                        setCompletionForms((current) => ({
                          ...current,
                          [String(task._id)]: {
                            ...current[String(task._id)],
                            completionNote: event.target.value,
                          },
                        }))
                      }
                      placeholder="Completion note"
                    />
                    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
                      <select
                        className={inputClassName}
                        value={form.outcome || 'completed'}
                        onChange={(event) =>
                          setCompletionForms((current) => ({
                            ...current,
                            [String(task._id)]: {
                              ...current[String(task._id)],
                              outcome: event.target.value,
                            },
                          }))
                        }
                      >
                        {(task.type === 'followup' ? ['completed', 'won', 'lost'] : ['done', 'completed']).map((value) => (
                          <option key={value} value={value}>
                            {value}
                          </option>
                        ))}
                      </select>
                      {task.type === 'followup' ? (
                        <>
                          <input
                            className={inputClassName}
                            type="date"
                            value={form.nextFollowupDate || ''}
                            onChange={(event) =>
                              setCompletionForms((current) => ({
                                ...current,
                                [String(task._id)]: {
                                  ...current[String(task._id)],
                                  nextFollowupDate: event.target.value,
                                },
                              }))
                            }
                          />
                          <input
                            className={inputClassName}
                            type="time"
                            value={form.nextFollowupTime || ''}
                            onChange={(event) =>
                              setCompletionForms((current) => ({
                                ...current,
                                [String(task._id)]: {
                                  ...current[String(task._id)],
                                  nextFollowupTime: event.target.value,
                                },
                              }))
                            }
                          />
                          <input
                            className={inputClassName}
                            placeholder="Lost reason if applicable"
                            value={form.lostReason || ''}
                            onChange={(event) =>
                              setCompletionForms((current) => ({
                                ...current,
                                [String(task._id)]: {
                                  ...current[String(task._id)],
                                  lostReason: event.target.value,
                                },
                              }))
                            }
                          />
                        </>
                      ) : null}
                    </div>

                    {task.type === 'followup' && form.outcome === 'won' ? (
                      <div className="grid gap-4 md:grid-cols-2">
                        <select
                          className={inputClassName}
                          value={form.accountManagerId || ''}
                          onChange={(event) =>
                            setCompletionForms((current) => ({
                              ...current,
                              [String(task._id)]: {
                                ...current[String(task._id)],
                                accountManagerId: event.target.value,
                              },
                            }))
                          }
                        >
                          <option value="">Account manager</option>
                          {accountManagers.map((user) => (
                            <option key={user.id || user._id} value={user.id || user._id}>
                              {user.name}
                            </option>
                          ))}
                        </select>
                        <select
                          className={inputClassName}
                          value={form.onboardingManagerId || ''}
                          onChange={(event) =>
                            setCompletionForms((current) => ({
                              ...current,
                              [String(task._id)]: {
                                ...current[String(task._id)],
                                onboardingManagerId: event.target.value,
                              },
                            }))
                          }
                        >
                          <option value="">Onboarding manager</option>
                          {onboardingManagers.map((user) => (
                            <option key={user.id || user._id} value={user.id || user._id}>
                              {user.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    ) : null}

                    <button
                      type="button"
                      disabled={savingState === `complete-${task._id}`}
                      onClick={() =>
                        executeAction(`complete-${task._id}`, () =>
                          salesAPI.completeTask(String(task._id), completionForms[String(task._id)] || {})
                        )
                      }
                      className="inline-flex items-center gap-2 rounded-2xl bg-slate-900 px-5 py-3 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60"
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      {savingState === `complete-${task._id}` ? 'Completing...' : 'Complete task'}
                    </button>
                  </div>
                ) : (
                  <p className="mt-4 text-sm text-emerald-700">
                    Completed {task.completedAt ? formatDateTime(task.completedAt) : ''} by {task.completedBy?.name || 'system'}
                  </p>
                )}
              </div>
            );
          })}

          {!detail.tasks?.length ? (
            <p className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-6 text-sm text-slate-500">
              No tasks are attached to this lead yet.
            </p>
          ) : null}
        </div>
      </DataTableSurface>
    </div>
  );
}
