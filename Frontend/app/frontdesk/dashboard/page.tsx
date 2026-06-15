'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import AppShell from '@/components/app/app-shell';
import {
  DataTableSurface,
  FilterToolbar,
  InlineStats,
  SectionHeader,
} from '@/components/app/design-system';
import {
  EmptyState,
  ErrorState,
  LoadingState,
  RequireRole,
  StatusPill,
  formatDateTime,
  formatRoleLabel,
} from '@/components/app/shared';
import ActionDrawer from '@/components/workspace/ActionDrawer';
import OperationalWorkspaceHeader from '@/components/workspace/OperationalWorkspaceHeader';
import { useAuth } from '@/context/AuthContext';
import { authAPI, clientProfileAPI, leadAPI } from '@/services/api';
import { getApiErrorMessage } from '@/services/apiUtils';

const COUNSELLOR_ROLE_KEYS = [
  'counselor',
  'counsellor',
  'follow_up_team',
  'branch_manager',
  'head_office_admin',
];

const createDefaultLeadForm = () => ({
  name: '',
  email: '',
  mobile: '',
  interestedFor: 'Study Abroad',
  courseLevel: 'Bachelor',
  stream: 'General',
  assignedCounsellor: '',
});

export default function FrontdeskDashboardPage() {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [assigning, setAssigning] = useState(false);
  const [error, setError] = useState('');
  const [leads, setLeads] = useState<any[]>([]);
  const [dueFollowUps, setDueFollowUps] = useState<any>({ overdue: [], dueToday: [], upcoming: [] });
  const [counsellors, setCounsellors] = useState<any[]>([]);
  const [filters, setFilters] = useState({
    search: '',
    status: 'all',
    assignment: 'all',
  });
  const [leadDrawerOpen, setLeadDrawerOpen] = useState(false);
  const [leadForm, setLeadForm] = useState(createDefaultLeadForm);
  const [selectedLead, setSelectedLead] = useState<any>(null);
  const [selectedCounsellorId, setSelectedCounsellorId] = useState('');

  const loadWorkspace = useCallback(async () => {
    setLoading(true);
    setError('');

    try {
      const [leadsResponse, followUpsResponse, usersResponse] = await Promise.allSettled([
        leadAPI.getLeads({ limit: 25 }),
        leadAPI.getDueFollowUps(),
        authAPI.getUsers({ compact: 'dashboard' }),
      ]);

      setLeads(leadsResponse.status === 'fulfilled' ? leadsResponse.value.data?.data?.leads || [] : []);
      setDueFollowUps(
        followUpsResponse.status === 'fulfilled'
          ? followUpsResponse.value.data?.data || { overdue: [], dueToday: [], upcoming: [] }
          : { overdue: [], dueToday: [], upcoming: [] }
      );
      setCounsellors(
        usersResponse.status === 'fulfilled'
          ? (usersResponse.value.data?.data?.users || []).filter((staff: any) =>
              COUNSELLOR_ROLE_KEYS.includes(String(staff.primaryRoleKey || staff.role || ''))
            )
          : []
      );

      const failedLabels = [
        leadsResponse.status === 'rejected' ? 'lead queue' : '',
        followUpsResponse.status === 'rejected' ? 'follow-up pressure' : '',
        usersResponse.status === 'rejected' ? 'counsellor roster' : '',
      ].filter(Boolean);

      if (failedLabels.length) {
        setError(`Some intake data could not be loaded: ${failedLabels.join(', ')}.`);
      }
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, 'Failed to load the frontdesk workspace.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadWorkspace();
  }, [loadWorkspace]);

  const followUpMap = useMemo(() => {
    const nextMap = new Map<string, any>();
    [...(dueFollowUps.overdue || []), ...(dueFollowUps.dueToday || []), ...(dueFollowUps.upcoming || [])].forEach(
      (item) => {
        if (!nextMap.has(String(item.leadId || ''))) {
          nextMap.set(String(item.leadId || ''), item);
        }
      }
    );
    return nextMap;
  }, [dueFollowUps]);

  const filteredLeads = useMemo(() => {
    const search = String(filters.search || '').trim().toLowerCase();

    return leads.filter((lead) => {
      const assignedCounsellor =
        lead.assignedCounsellor?.name ||
        lead.primaryAssigneeId?.name ||
        lead.assignedTo?.name ||
        '';
      const matchesSearch =
        !search ||
        [
          lead.name,
          lead.email,
          lead.mobile,
          lead.branchName,
          assignedCounsellor,
          lead.status,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase()
          .includes(search);
      const matchesStatus = filters.status === 'all' || String(lead.status || '') === filters.status;
      const hasOwner = Boolean(
        lead.assignedCounsellor?._id || lead.assignedCounsellor || lead.primaryAssigneeId?._id
      );
      const matchesAssignment =
        filters.assignment === 'all' ||
        (filters.assignment === 'assigned' ? hasOwner : !hasOwner);

      return matchesSearch && matchesStatus && matchesAssignment;
    });
  }, [filters, leads]);

  const stats = useMemo(
    () => [
      {
        label: 'New intake records',
        value: leads.filter((lead) => String(lead.status || 'new') === 'new').length,
        helper: 'Fresh enquiries ready for ownership or next-step planning',
      },
      {
        label: 'Unassigned leads',
        value: leads.filter((lead) => !lead.assignedCounsellor && !lead.primaryAssigneeId).length,
        helper: 'Records still waiting for counsellor ownership',
      },
      {
        label: 'Due today',
        value: dueFollowUps.dueToday?.length || 0,
        helper: 'Follow-up actions that frontdesk should surface immediately',
      },
      {
        label: 'Overdue follow-ups',
        value: dueFollowUps.overdue?.length || 0,
        helper: 'Leads at risk because the next touchpoint slipped',
      },
    ],
    [dueFollowUps.dueToday, dueFollowUps.overdue, leads]
  );

  const nextActionTitle = useMemo(() => {
    const unassignedCount = leads.filter((lead) => !lead.assignedCounsellor && !lead.primaryAssigneeId).length;
    if (unassignedCount > 0) {
      return `Assign ${unassignedCount} unowned lead${unassignedCount === 1 ? '' : 's'}`;
    }

    const overdueCount = dueFollowUps.overdue?.length || 0;
    if (overdueCount > 0) {
      return `Escalate ${overdueCount} overdue follow-up${overdueCount === 1 ? '' : 's'}`;
    }

    return 'Capture the next walk-in or inbound enquiry';
  }, [dueFollowUps.overdue, leads]);

  const nextActionDescription = useMemo(() => {
    if (leads.some((lead) => !lead.assignedCounsellor && !lead.primaryAssigneeId)) {
      return 'New leads should not sit in intake without ownership. Anchor them to a counsellor as soon as the first interaction is logged.';
    }

    return 'Once intake is stable, keep the handoff clean by surfacing due and overdue follow-ups before the lead cools down.';
  }, [leads]);

  const resetLeadDrawer = () => {
    setLeadDrawerOpen(false);
    setLeadForm(createDefaultLeadForm());
  };

  const createLead = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSaving(true);
    setError('');

    try {
      const response = await leadAPI.createLead({
        ...leadForm,
        branchId: user?.branch?._id || user?.branchId,
      });
      // Auto-create the corresponding OfficeVisit so the front-desk record is complete.
      // The visit is best-effort: if it fails, the lead is still saved and the user can
      // add a visit manually from the lead detail page.
      const newLeadId =
        response?.data?.data?.lead?._id ||
        response?.data?.data?._id ||
        response?.data?.lead?._id ||
        null;
      if (newLeadId) {
        await clientProfileAPI
          .addVisit(newLeadId, {
            visitDate: new Date().toISOString(),
            branch: user?.branch?._id || user?.branchId || undefined,
            visitOutcome: 'walk_in_registered',
            notes: `Walk-in registered by ${user?.name || 'frontdesk'}`,
          })
          .catch(() => null);
      }
      resetLeadDrawer();
      await loadWorkspace();
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, 'Failed to create the lead.'));
    } finally {
      setSaving(false);
    }
  };

  const assignLead = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedLead || !selectedCounsellorId) {
      return;
    }

    setAssigning(true);
    setError('');

    try {
      await leadAPI.assignCounsellor(String(selectedLead._id), selectedCounsellorId, 'Frontdesk handoff');
      setSelectedLead(null);
      setSelectedCounsellorId('');
      await loadWorkspace();
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, 'Failed to assign the lead.'));
    } finally {
      setAssigning(false);
    }
  };

  return (
    <RequireRole
      roles={['frontdesk', 'reception', 'admin', 'tenant_admin', 'head_office_admin', 'manager', 'branch_manager']}
      fallbackHref="/tenant/dashboard"
    >
    <AppShell
      title="Frontdesk Workspace"
      description="Walk-in intake, lead capture, and first ownership handoff from one live operational desk."
    >
      {loading ? <LoadingState label="Loading frontdesk workspace..." /> : null}

      {!loading ? (
        <div className="space-y-6">
          {error ? <ErrorState message={error} onRetry={loadWorkspace} /> : null}

          <OperationalWorkspaceHeader
            branch={user?.branch?.name || 'Assigned branch'}
            description="Frontdesk is the intake desk of the business operating system. Capture the lead, confirm the branch, and hand ownership to the right counsellor before momentum is lost."
            filters={[
              { label: 'Search', value: filters.search || 'All visible leads' },
              {
                label: 'Status',
                value: filters.status === 'all' ? 'All stages' : formatRoleLabel(filters.status),
              },
              {
                label: 'Ownership',
                value: filters.assignment === 'all' ? 'Assigned and unassigned' : filters.assignment,
              },
            ]}
            nextActionDescription={nextActionDescription}
            nextActionTitle={nextActionTitle}
            primaryAction={{ label: 'Register lead', onClick: () => setLeadDrawerOpen(true) }}
            role={formatRoleLabel(user?.primaryRoleKey || user?.role)}
            tenant={user?.company?.name || 'Tenant workspace'}
            title="Frontdesk Intake Workspace"
          />

          <InlineStats items={stats} />

          <FilterToolbar>
            <input
              className="ds-field"
              onChange={(event) =>
                setFilters((current) => ({ ...current, search: event.target.value }))
              }
              placeholder="Search lead, email, mobile, branch, or owner"
              value={filters.search}
            />
            <select
              className="ds-field"
              onChange={(event) =>
                setFilters((current) => ({ ...current, status: event.target.value }))
              }
              value={filters.status}
            >
              <option value="all">All stages</option>
              {Array.from(new Set(leads.map((lead) => String(lead.status || '').trim()).filter(Boolean)))
                .sort()
                .map((status) => (
                  <option key={status} value={status}>
                    {formatRoleLabel(status)}
                  </option>
                ))}
            </select>
            <select
              className="ds-field"
              onChange={(event) =>
                setFilters((current) => ({ ...current, assignment: event.target.value }))
              }
              value={filters.assignment}
            >
              <option value="all">Assigned and unassigned</option>
              <option value="assigned">Assigned only</option>
              <option value="unassigned">Unassigned only</option>
            </select>
          </FilterToolbar>

          <DataTableSurface>
            <SectionHeader
              eyebrow="Intake Queue"
              title={`${filteredLeads.length} lead${filteredLeads.length === 1 ? '' : 's'} in scope`}
              description="Capture, inspect, and hand off live lead records without bouncing into a generic list."
            />

            {filteredLeads.length ? (
              <div className="mt-6 overflow-x-auto">
                <table className="w-full min-w-[1120px] text-left">
                  <thead className="border-b border-slate-200 text-xs uppercase tracking-[0.18em] text-slate-500">
                    <tr>
                      <th className="pb-3">Lead</th>
                      <th className="pb-3">Contact</th>
                      <th className="pb-3">Workflow</th>
                      <th className="pb-3">Ownership</th>
                      <th className="pb-3">Next follow-up</th>
                      <th className="pb-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredLeads.map((lead) => {
                      const nextFollowUp = followUpMap.get(String(lead._id || ''));
                      const ownerName =
                        lead.assignedCounsellor?.name ||
                        lead.primaryAssigneeId?.name ||
                        lead.assignedTo?.name ||
                        'Unassigned';

                      return (
                        <tr key={lead._id}>
                          <td className="py-4">
                            <p className="font-semibold text-slate-900">{lead.name}</p>
                            <p className="mt-1 text-sm text-slate-500">
                              {lead.branchName || user?.branch?.name || 'Current branch'}
                            </p>
                          </td>
                          <td className="py-4 text-sm text-slate-600">
                            <div>{lead.mobile || 'No mobile'}</div>
                            <div className="mt-1 text-xs text-slate-500">{lead.email || 'No email'}</div>
                          </td>
                          <td className="py-4">
                            <div className="flex flex-wrap gap-2">
                              <StatusPill tone={String(lead.status || 'new')}>{lead.status || 'new'}</StatusPill>
                              <StatusPill tone="draft">{lead.stream || 'General'}</StatusPill>
                            </div>
                          </td>
                          <td className="py-4 text-sm text-slate-600">
                            <div>{ownerName}</div>
                            <div className="mt-1 text-xs text-slate-500">
                              {lead.interestedFor || 'Service not set'}
                            </div>
                          </td>
                          <td className="py-4">
                            {nextFollowUp ? (
                              <div className="space-y-2">
                                <StatusPill tone={nextFollowUp.urgency || nextFollowUp.status || 'pending'}>
                                  {nextFollowUp.urgency || nextFollowUp.status || 'pending'}
                                </StatusPill>
                                <p className="text-xs text-slate-500">
                                  {formatDateTime(nextFollowUp.scheduledAt)}
                                </p>
                              </div>
                            ) : (
                              <StatusPill tone="overdue">No next follow-up</StatusPill>
                            )}
                          </td>
                          <td className="py-4 text-right">
                            <div className="flex justify-end gap-2">
                              <button
                                className="rounded-2xl border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
                                onClick={() => {
                                  setSelectedLead(lead);
                                  setSelectedCounsellorId(
                                    String(
                                      lead.assignedCounsellor?._id ||
                                        lead.primaryAssigneeId?._id ||
                                        lead.assignedTo?._id ||
                                        ''
                                    )
                                  );
                                }}
                                type="button"
                              >
                                Assign owner
                              </button>
                              <Link
                                className="rounded-2xl border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
                                href={`/tenant/leads/${lead._id}`}
                              >
                                Open lead
                              </Link>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="mt-6">
                <EmptyState
                  title="No leads matched the current filters"
                  description="Adjust the intake filters or register a fresh walk-in to restart the queue."
                />
              </div>
            )}
          </DataTableSurface>
        </div>
      ) : null}

      <ActionDrawer
        description="Capture the core intake fields required by the live backend and hand the lead into the tenant workflow safely."
        onClose={resetLeadDrawer}
        open={leadDrawerOpen}
        title="Register Lead"
      >
        <form className="space-y-4" onSubmit={createLead}>
          {[
            ['name', 'Lead name'],
            ['email', 'Email'],
            ['mobile', 'Mobile'],
            ['interestedFor', 'Interested for'],
            ['courseLevel', 'Course level'],
            ['stream', 'Stream'],
          ].map(([field, label]) => (
            <label className="block space-y-2" key={field}>
              <span className="text-sm font-semibold text-slate-700">{label}</span>
              <input
                className="ds-field"
                onChange={(event) =>
                  setLeadForm((current) => ({ ...current, [field]: event.target.value }))
                }
                value={(leadForm as Record<string, string>)[field] || ''}
              />
            </label>
          ))}

          <label className="block space-y-2">
            <span className="text-sm font-semibold text-slate-700">Assign counsellor</span>
            <select
              className="ds-field"
              onChange={(event) =>
                setLeadForm((current) => ({
                  ...current,
                  assignedCounsellor: event.target.value,
                }))
              }
              value={leadForm.assignedCounsellor}
            >
              <option value="">Assign later</option>
              {counsellors.map((counsellor) => (
                <option key={counsellor._id} value={counsellor._id}>
                  {counsellor.name}
                </option>
              ))}
            </select>
          </label>

          <button className="ds-button-primary w-full" disabled={saving} type="submit">
            {saving ? 'Creating lead...' : 'Create lead'}
          </button>
        </form>
      </ActionDrawer>

      <ActionDrawer
        description="Anchor the lead to the right counsellor so the next step stays owned."
        onClose={() => {
          setSelectedLead(null);
          setSelectedCounsellorId('');
        }}
        open={Boolean(selectedLead)}
        title={selectedLead ? `Assign ${selectedLead.name}` : 'Assign lead'}
      >
        <form className="space-y-4" onSubmit={assignLead}>
          <label className="block space-y-2">
            <span className="text-sm font-semibold text-slate-700">Counsellor</span>
            <select
              className="ds-field"
              onChange={(event) => setSelectedCounsellorId(event.target.value)}
              value={selectedCounsellorId}
            >
              <option value="">Select counsellor</option>
              {counsellors.map((counsellor) => (
                <option key={counsellor._id} value={counsellor._id}>
                  {counsellor.name}
                </option>
              ))}
            </select>
          </label>

          <button
            className="ds-button-primary w-full"
            disabled={assigning || !selectedCounsellorId}
            type="submit"
          >
            {assigning ? 'Assigning lead...' : 'Assign lead'}
          </button>
        </form>
      </ActionDrawer>
    </AppShell>
    </RequireRole>
  );
}
