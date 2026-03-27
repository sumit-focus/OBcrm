'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ArrowRight,
  CalendarClock,
  CircleDollarSign,
  Handshake,
  TrendingUp,
  UserRoundPlus,
} from 'lucide-react';
import {
  DataTableSurface,
  InlineStats,
  SectionCard,
  SectionHeader,
} from '@/components/app/design-system';
import {
  ErrorState,
  LoadingState,
  MetricCard,
  StatusPill,
  formatCurrency,
  formatDateTime,
} from '@/components/app/shared';
import { SalesWorkspaceNav, inputClassName, stageTone } from '@/components/platform/sales/shared';
import { salesAPI, superAdminAPI } from '@/services/api';

const emptyLeadForm = {
  companyName: '',
  contactPerson: '',
  email: '',
  phone: '',
  country: 'Nepal',
  city: '',
  consultancyType: 'education_consultancy',
  teamSize: 5,
  branchCount: 1,
  source: 'manual',
  desiredPlan: 'starter',
  interestLevel: 'medium',
  priority: 'medium',
  estimatedDealValue: 0,
  notes: '',
  assignedTo: '',
};

export default function PlatformSalesDashboardPage() {
  const [loading, setLoading] = useState(true);
  const [refreshingReminders, setRefreshingReminders] = useState(false);
  const [savingLead, setSavingLead] = useState(false);
  const [error, setError] = useState('');
  const [dashboard, setDashboard] = useState(null);
  const [teamUsers, setTeamUsers] = useState([]);
  const [leadForm, setLeadForm] = useState(emptyLeadForm);

  const loadWorkspace = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [dashboardResponse, teamResponse] = await Promise.all([
        salesAPI.getDashboard(),
        superAdminAPI.getPlatformTeam(),
      ]);
      setDashboard(dashboardResponse.data?.data || null);

      const users = Array.isArray(teamResponse.data?.data?.users) ? teamResponse.data.data.users : [];
      setTeamUsers(users);
      setLeadForm((current) => ({
        ...current,
        assignedTo:
          current.assignedTo ||
          String(
            users.find((user) =>
              ['sales_rep', 'sales_manager'].includes(
                String(user.primaryRoleKey || user.role || '').toLowerCase()
              )
            )?.id || ''
          ),
      }));
    } catch (requestError) {
      setError(
        requestError?.response?.data?.message ||
          requestError?.message ||
          'Failed to load the sales workspace.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadWorkspace();
  }, [loadWorkspace]);

  const cards = useMemo(
    () => [
      {
        label: 'Pipeline Value',
        value: formatCurrency(Number(dashboard?.kpis?.pipelineValue || 0)),
        helper: `${dashboard?.kpis?.qualifiedLeads || 0} qualified deals`,
        icon: CircleDollarSign,
        accent: 'bg-slate-900',
      },
      {
        label: 'MRR Forecast',
        value: formatCurrency(Number(dashboard?.kpis?.mrrForecast || 0)),
        helper: `${dashboard?.kpis?.wonDeals || 0} won deals`,
        icon: TrendingUp,
        accent: 'bg-emerald-600',
      },
      {
        label: 'Demos Scheduled',
        value: dashboard?.kpis?.demosScheduled || 0,
        helper: `${dashboard?.upcomingDemos?.length || 0} upcoming`,
        icon: CalendarClock,
        accent: 'bg-sky-600',
      },
      {
        label: 'Onboarding Handoffs',
        value: dashboard?.kpis?.onboardingHandoffPending || 0,
        helper: `${dashboard?.kpis?.overdueTasks || 0} overdue tasks`,
        icon: Handshake,
        accent: 'bg-teal-600',
      },
    ],
    [dashboard]
  );

  const repOptions = teamUsers.filter((user) =>
    ['sales_manager', 'sales_rep', 'super_admin', 'super_admin_manager'].includes(
      String(user.primaryRoleKey || user.role || '').toLowerCase()
    )
  );

  const handleCreateLead = async (event) => {
    event.preventDefault();
    setSavingLead(true);
    setError('');
    try {
      await salesAPI.createLead({
        ...leadForm,
        teamSize: Number(leadForm.teamSize || 0),
        branchCount: Number(leadForm.branchCount || 0),
        estimatedDealValue: Number(leadForm.estimatedDealValue || 0),
      });
      setLeadForm((current) => ({
        ...emptyLeadForm,
        assignedTo: current.assignedTo,
      }));
      await loadWorkspace();
    } catch (requestError) {
      setError(
        requestError?.response?.data?.message ||
          requestError?.message ||
          'Failed to create the sales lead.'
      );
    } finally {
      setSavingLead(false);
    }
  };

  const runReminders = async () => {
    setRefreshingReminders(true);
    setError('');
    try {
      await salesAPI.runReminderSweep();
      await loadWorkspace();
    } catch (requestError) {
      setError(
        requestError?.response?.data?.message ||
          requestError?.message ||
          'Failed to run the reminder sweep.'
      );
    } finally {
      setRefreshingReminders(false);
    }
  };

  if (loading) {
    return <LoadingState label="Loading revenue workspace..." />;
  }

  return (
    <div className="space-y-8">
      {error ? <ErrorState message={error} onRetry={loadWorkspace} /> : null}

      <div>
        <p className="ds-eyebrow">Platform Sales</p>
        <h1 className="ds-title mt-2">Revenue workspace for the SaaS business</h1>
        <p className="ds-copy mt-2 max-w-4xl">
          Capture consultancy prospects, keep follow-ups moving, manage demos and proposals,
          forecast revenue, and hand won deals into onboarding without leaving the owner control plane.
        </p>
      </div>

      <SalesWorkspaceNav />

      <div className="ds-kpi-grid xl:grid-cols-4">
        {cards.map((card) => (
          <MetricCard key={card.label} {...card} />
        ))}
      </div>

      <div className="grid gap-6 xl:grid-cols-[1.05fr_0.95fr]">
        <SectionCard className="p-6">
          <SectionHeader
            eyebrow="Quick Capture"
            title="Create a SaaS sales lead"
            description="Manual entry is live now for inbound consultancies, referrals, or sales outreach."
          />

          <form className="mt-6 grid gap-4 md:grid-cols-2" onSubmit={handleCreateLead}>
            <input
              className={inputClassName}
              placeholder="Company name"
              value={leadForm.companyName}
              onChange={(event) => setLeadForm((current) => ({ ...current, companyName: event.target.value }))}
            />
            <input
              className={inputClassName}
              placeholder="Contact person"
              value={leadForm.contactPerson}
              onChange={(event) => setLeadForm((current) => ({ ...current, contactPerson: event.target.value }))}
            />
            <input
              className={inputClassName}
              placeholder="Email"
              type="email"
              value={leadForm.email}
              onChange={(event) => setLeadForm((current) => ({ ...current, email: event.target.value }))}
            />
            <input
              className={inputClassName}
              placeholder="Phone"
              value={leadForm.phone}
              onChange={(event) => setLeadForm((current) => ({ ...current, phone: event.target.value }))}
            />
            <input
              className={inputClassName}
              placeholder="Country"
              value={leadForm.country}
              onChange={(event) => setLeadForm((current) => ({ ...current, country: event.target.value }))}
            />
            <input
              className={inputClassName}
              placeholder="City"
              value={leadForm.city}
              onChange={(event) => setLeadForm((current) => ({ ...current, city: event.target.value }))}
            />
            <select
              className={inputClassName}
              value={leadForm.source}
              onChange={(event) => setLeadForm((current) => ({ ...current, source: event.target.value }))}
            >
              {['manual', 'website', 'referral', 'campaign', 'import'].map((value) => (
                <option key={value} value={value}>
                  {value.replace(/_/g, ' ')}
                </option>
              ))}
            </select>
            <select
              className={inputClassName}
              value={leadForm.desiredPlan}
              onChange={(event) => setLeadForm((current) => ({ ...current, desiredPlan: event.target.value }))}
            >
              {['starter', 'growth', 'enterprise'].map((value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ))}
            </select>
            <input
              className={inputClassName}
              placeholder="Team size"
              type="number"
              min="0"
              value={leadForm.teamSize}
              onChange={(event) => setLeadForm((current) => ({ ...current, teamSize: event.target.value }))}
            />
            <input
              className={inputClassName}
              placeholder="Estimated deal value"
              type="number"
              min="0"
              value={leadForm.estimatedDealValue}
              onChange={(event) => setLeadForm((current) => ({ ...current, estimatedDealValue: event.target.value }))}
            />
            <select
              className={inputClassName}
              value={leadForm.assignedTo}
              onChange={(event) => setLeadForm((current) => ({ ...current, assignedTo: event.target.value }))}
            >
              <option value="">Assign later</option>
              {repOptions.map((user) => (
                <option key={user.id || user._id} value={user.id || user._id}>
                  {user.name} ({user.primaryRoleKey || user.role})
                </option>
              ))}
            </select>
            <select
              className={inputClassName}
              value={leadForm.priority}
              onChange={(event) => setLeadForm((current) => ({ ...current, priority: event.target.value }))}
            >
              {['low', 'medium', 'high', 'urgent'].map((value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ))}
            </select>
            <textarea
              className="md:col-span-2 min-h-[120px] w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-900 outline-none transition focus:border-teal-500 focus:bg-white"
              placeholder="Commercial notes, prospect context, current pain points"
              value={leadForm.notes}
              onChange={(event) => setLeadForm((current) => ({ ...current, notes: event.target.value }))}
            />
            <div className="md:col-span-2 flex flex-wrap gap-3">
              <button
                type="submit"
                disabled={savingLead}
                className="inline-flex items-center gap-2 rounded-2xl bg-slate-900 px-5 py-3 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60"
              >
                <UserRoundPlus className="h-4 w-4" />
                {savingLead ? 'Creating lead...' : 'Add sales lead'}
              </button>
              <button
                type="button"
                disabled={refreshingReminders}
                onClick={runReminders}
                className="inline-flex items-center gap-2 rounded-2xl border border-slate-200 px-5 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-60"
              >
                <Activity className="h-4 w-4" />
                {refreshingReminders ? 'Running reminders...' : 'Run reminder sweep'}
              </button>
            </div>
          </form>
        </SectionCard>

        <SectionCard className="p-6">
          <SectionHeader
            eyebrow="Forecast"
            title="Revenue pulse"
            description="A compact view of pipeline quality, forecast confidence, and operational pressure."
          />

          <InlineStats
            className="mt-6"
            columns={2}
            items={[
              {
                label: 'Total Leads',
                value: dashboard?.kpis?.totalLeads || 0,
                helper: `${dashboard?.kpis?.conversionRate || 0}% conversion rate`,
              },
              {
                label: 'Qualified Leads',
                value: dashboard?.kpis?.qualifiedLeads || 0,
                helper: `${dashboard?.kpis?.stalledDeals || 0} stalled`,
              },
              {
                label: 'Proposals Sent',
                value: dashboard?.kpis?.proposalsSent || 0,
                helper: `${dashboard?.pendingProposals?.length || 0} open proposals`,
              },
              {
                label: 'Lost Deals',
                value: dashboard?.kpis?.lostDeals || 0,
                helper: `${dashboard?.kpis?.overdueTasks || 0} overdue follow-ups`,
              },
            ]}
          />

          <div className="mt-6 space-y-3">
            {(dashboard?.forecastByMonth || []).slice(0, 4).map((row) => (
              <div key={row.month} className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="font-semibold text-slate-900">{row.month}</p>
                    <p className="mt-1 text-sm text-slate-500">{row.deals || 0} projected closes</p>
                  </div>
                  <p className="text-lg font-semibold text-slate-950">
                    {formatCurrency(Number(row.value || 0))}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </SectionCard>
      </div>

      <div className="grid gap-6 xl:grid-cols-[1.05fr_0.95fr]">
        <DataTableSurface className="p-6">
          <SectionHeader
            eyebrow="Priority Queue"
            title="Overdue follow-ups and pending proposals"
            description="The commercial queue that should move today."
          />

          <div className="mt-6 grid gap-4 lg:grid-cols-2">
            <div className="space-y-3">
              <p className="text-sm font-semibold uppercase tracking-[0.2em] text-slate-500">
                Overdue tasks
              </p>
              {(dashboard?.overdueTasksList || []).length ? (
                dashboard.overdueTasksList.map((task) => (
                  <Link
                    key={task._id}
                    href={`/platform/sales/leads/${task.salesLeadId}`}
                    className="block rounded-2xl border border-slate-200 bg-slate-50 p-4 transition hover:border-slate-300"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="font-semibold text-slate-900">{task.title}</p>
                        <p className="mt-1 text-sm text-slate-500">{task.description || 'No description'}</p>
                      </div>
                      <StatusPill tone="lost">{task.priority || 'overdue'}</StatusPill>
                    </div>
                    <p className="mt-3 text-xs text-slate-500">
                      Due {formatDateTime(task.dueAt)}
                    </p>
                  </Link>
                ))
              ) : (
                <p className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-6 text-sm text-slate-500">
                  No overdue tasks right now.
                </p>
              )}
            </div>

            <div className="space-y-3">
              <p className="text-sm font-semibold uppercase tracking-[0.2em] text-slate-500">
                Pending proposals
              </p>
              {(dashboard?.pendingProposals || []).length ? (
                dashboard.pendingProposals.map((proposal) => (
                  <div key={proposal._id} className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="font-semibold text-slate-900">{proposal.proposalNumber}</p>
                        <p className="mt-1 text-sm text-slate-500">
                          {proposal.planName || proposal.planKey} / {formatCurrency(Number(proposal.totalValue || 0), proposal.currency || 'USD')}
                        </p>
                      </div>
                      <StatusPill tone={stageTone(proposal.status)}>{proposal.status}</StatusPill>
                    </div>
                    <p className="mt-3 text-xs text-slate-500">
                      Valid until {formatDateTime(proposal.validUntil)}
                    </p>
                  </div>
                ))
              ) : (
                <p className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-6 text-sm text-slate-500">
                  No open proposals waiting on a reply.
                </p>
              )}
            </div>
          </div>
        </DataTableSurface>

        <SectionCard className="p-6">
          <SectionHeader
            eyebrow="Activity Feed"
            title="Recent lead movement"
            description="Quick jump-in cards for the most recently touched opportunities."
          />

          <div className="mt-6 space-y-3">
            {(dashboard?.recentLeads || []).map((lead) => (
              <Link
                key={lead.id}
                href={`/platform/sales/leads/${lead.id}`}
                className="block rounded-2xl border border-slate-200 bg-slate-50 p-4 transition hover:border-slate-300"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-semibold text-slate-900">{lead.companyName}</p>
                    <p className="mt-1 text-sm text-slate-500">
                      {lead.contactPerson} / {lead.country || 'Unknown country'}
                    </p>
                  </div>
                  <StatusPill tone={stageTone(lead.pipelineStage, lead.status)}>
                    {lead.pipelineStage}
                  </StatusPill>
                </div>
                <div className="mt-3 flex flex-wrap gap-3 text-xs text-slate-500">
                  <span>{formatCurrency(Number(lead.estimatedDealValue || 0))}</span>
                  <span>{lead.assignedTo?.name || 'Unassigned'}</span>
                  <span>Updated {formatDateTime(lead.updatedAt)}</span>
                </div>
              </Link>
            ))}

            {!dashboard?.recentLeads?.length ? (
              <p className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-6 text-sm text-slate-500">
                No recent lead activity has been logged yet.
              </p>
            ) : null}
          </div>
        </SectionCard>
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <SectionCard className="p-6 xl:col-span-1">
          <SectionHeader
            eyebrow="Upcoming Demos"
            title="Booked product walkthroughs"
            description="The meetings the sales team should prepare for next."
          />

          <div className="mt-6 space-y-3">
            {(dashboard?.upcomingDemos || []).length ? (
              dashboard.upcomingDemos.map((demo) => (
                <div key={demo._id} className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                  <p className="font-semibold text-slate-900">{formatDateTime(demo.scheduledAt)}</p>
                  <p className="mt-1 text-sm text-slate-500">
                    {demo.assignedRep?.name || 'Assigned rep pending'} / {demo.duration} min
                  </p>
                  {demo.meetingLink ? (
                    <a
                      className="mt-3 inline-flex items-center gap-2 text-sm font-semibold text-teal-700"
                      href={demo.meetingLink}
                      rel="noreferrer"
                      target="_blank"
                    >
                      Open meeting link
                      <ArrowRight className="h-4 w-4" />
                    </a>
                  ) : null}
                </div>
              ))
            ) : (
              <p className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-6 text-sm text-slate-500">
                No demos are booked yet.
              </p>
            )}
          </div>
        </SectionCard>

        <SectionCard className="p-6 xl:col-span-1">
          <SectionHeader
            eyebrow="By Source"
            title="Lead quality by acquisition channel"
            description="Which channels are producing real pipeline value."
          />

          <div className="mt-6 space-y-3">
            {(dashboard?.salesBySource || []).map((source) => (
              <div key={source.source} className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                <div className="flex items-center justify-between gap-3">
                  <p className="font-semibold capitalize text-slate-900">
                    {String(source.source || 'unknown').replace(/_/g, ' ')}
                  </p>
                  <p className="text-sm font-semibold text-slate-900">{source.count || 0} leads</p>
                </div>
                <p className="mt-2 text-sm text-slate-500">
                  {formatCurrency(Number(source.value || 0))} pipeline value
                </p>
              </div>
            ))}
          </div>
        </SectionCard>

        <SectionCard className="p-6 xl:col-span-1">
          <SectionHeader
            eyebrow="By Rep"
            title="Ownership and forecast coverage"
            description="How the active revenue book is distributed across the team."
          />

          <div className="mt-6 space-y-3">
            {(dashboard?.salesByRep || []).map((rep) => (
              <div key={rep.repId || rep.repName} className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                <div className="flex items-center justify-between gap-3">
                  <p className="font-semibold text-slate-900">{rep.repName || 'Unassigned'}</p>
                  <StatusPill tone="pending">{rep.count || 0} leads</StatusPill>
                </div>
                <p className="mt-2 text-sm text-slate-500">
                  {formatCurrency(Number(rep.value || 0))} pipeline value
                </p>
              </div>
            ))}
          </div>
        </SectionCard>
      </div>
    </div>
  );
}
