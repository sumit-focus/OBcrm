'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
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
  StatusPill,
  formatCurrency,
  formatDateTime,
} from '@/components/app/shared';
import {
  SalesWorkspaceNav,
  dateInputValue,
  downloadBlobFile,
  inputClassName,
  priorityTone,
  stageTone,
  timeInputValue,
} from '@/components/platform/sales/shared';
import { salesAPI, superAdminAPI } from '@/services/api';

const DEFAULT_FILTERS = {
  search: '',
  stage: '',
  status: '',
  source: '',
  priority: '',
  desiredPlan: '',
  assignedTo: '',
  overdue: 'false',
  myCases: 'false',
};

const emptyBulkAction = {
  pipelineStage: '',
  priority: '',
  assignedTo: '',
  desiredPlan: '',
  markUrgent: false,
};

export default function PlatformSalesLookupPage() {
  const [filters, setFilters] = useState(DEFAULT_FILTERS);
  const [rows, setRows] = useState([]);
  const [drafts, setDrafts] = useState({});
  const [views, setViews] = useState([]);
  const [viewName, setViewName] = useState('');
  const [teamUsers, setTeamUsers] = useState([]);
  const [selectedIds, setSelectedIds] = useState([]);
  const [bulkAction, setBulkAction] = useState(emptyBulkAction);
  const [meta, setMeta] = useState({
    page: 1,
    limit: 25,
    total: 0,
    totalPages: 1,
  });
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(25);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [savingRowId, setSavingRowId] = useState('');
  const [bulkSaving, setBulkSaving] = useState(false);

  const loadViews = useCallback(async () => {
    const response = await salesAPI.getLookupViews();
    setViews(Array.isArray(response.data?.data?.views) ? response.data.data.views : []);
  }, []);

  const loadLookup = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [lookupResponse, teamResponse] = await Promise.all([
        salesAPI.getLookup({
          ...filters,
          page,
          limit,
        }),
        superAdminAPI.getPlatformTeam(),
      ]);

      const data = lookupResponse.data?.data || {};
      const nextRows = Array.isArray(data.rows) ? data.rows : [];
      setRows(nextRows);
      setDrafts(
        nextRows.reduce((accumulator, row) => {
          accumulator[row.id] = {
            pipelineStage: row.pipelineStage || '',
            priority: row.priority || '',
            assignedTo: row.assignedTo?.id || '',
            desiredPlan: row.desiredPlan || '',
            probability: row.probability || 0,
            proposalValue: row.proposalValue || row.estimatedDealValue || 0,
            nextFollowupDate: dateInputValue(row.nextFollowupAt),
            nextFollowupTime: timeInputValue(row.nextFollowupAt),
            notes: row.notes || '',
          };
          return accumulator;
        }, {})
      );
      setMeta({
        page: data.pagination?.page || 1,
        limit: data.pagination?.limit || limit,
        total: data.pagination?.total || 0,
        totalPages: data.pagination?.totalPages || 1,
      });
      setTeamUsers(Array.isArray(teamResponse.data?.data?.users) ? teamResponse.data.data.users : []);
      setSelectedIds([]);
    } catch (requestError) {
      setError(
        requestError?.response?.data?.message ||
          requestError?.message ||
          'Failed to load the sales lookup console.'
      );
    } finally {
      setLoading(false);
    }
  }, [filters, limit, page]);

  useEffect(() => {
    loadLookup();
  }, [loadLookup]);

  useEffect(() => {
    loadViews().catch((requestError) => {
      setError(
        requestError?.response?.data?.message ||
          requestError?.message ||
          'Failed to load saved sales views.'
      );
    });
  }, [loadViews]);

  const repOptions = useMemo(
    () =>
      teamUsers.filter((user) =>
        ['sales_manager', 'sales_rep', 'super_admin', 'super_admin_manager'].includes(
          String(user.primaryRoleKey || user.role || '').toLowerCase()
        )
      ),
    [teamUsers]
  );

  const stats = useMemo(() => {
    const highValue = rows.filter((row) => Number(row.proposalValue || row.estimatedDealValue || 0) >= 2500).length;
    const overdue = rows.filter((row) => Number(row.overdueTasks || 0) > 0).length;
    const proposalSent = rows.filter((row) => row.pipelineStage === 'proposal_sent').length;

    return [
      {
        label: 'Loaded Deals',
        value: rows.length,
        helper: `${meta.total} total scoped rows`,
      },
      {
        label: 'High Value',
        value: highValue,
        helper: 'Rows above the current mid-market threshold',
      },
      {
        label: 'Overdue',
        value: overdue,
        helper: 'Rows needing action now',
      },
      {
        label: 'Proposal Stage',
        value: proposalSent,
        helper: 'Deals waiting on proposal movement',
      },
    ];
  }, [meta.total, rows]);

  const updateDraft = (rowId, key, value) => {
    setDrafts((current) => ({
      ...current,
      [rowId]: {
        ...current[rowId],
        [key]: value,
      },
    }));
  };

  const saveRow = async (rowId) => {
    setSavingRowId(rowId);
    setError('');
    try {
      const draft = drafts[rowId] || {};
      await salesAPI.updateLookupRow(rowId, {
        ...draft,
        probability: Number(draft.probability || 0),
        proposalValue: Number(draft.proposalValue || 0),
      });
      await loadLookup();
    } catch (requestError) {
      setError(
        requestError?.response?.data?.message ||
          requestError?.message ||
          'Failed to save the sales row.'
      );
    } finally {
      setSavingRowId('');
    }
  };

  const handleBulkUpdate = async () => {
    if (!selectedIds.length) {
      return;
    }

    setBulkSaving(true);
    setError('');
    try {
      await salesAPI.bulkUpdateLookup({
        ids: selectedIds,
        ...bulkAction,
      });
      setBulkAction(emptyBulkAction);
      await loadLookup();
    } catch (requestError) {
      setError(
        requestError?.response?.data?.message ||
          requestError?.message ||
          'Failed to apply the bulk action.'
      );
    } finally {
      setBulkSaving(false);
    }
  };

  const handleSaveView = async () => {
    if (!viewName.trim()) {
      return;
    }

    try {
      await salesAPI.saveLookupView({
        name: viewName.trim(),
        filters,
      });
      setViewName('');
      await loadViews();
    } catch (requestError) {
      setError(
        requestError?.response?.data?.message ||
          requestError?.message ||
          'Failed to save the sales view.'
      );
    }
  };

  const handleExport = async () => {
    try {
      const response = await salesAPI.exportLookup(filters);
      downloadBlobFile(response.data, 'sales-lookup.csv');
    } catch (requestError) {
      setError(
        requestError?.response?.data?.message ||
          requestError?.message ||
          'Failed to export the sales lookup.'
      );
    }
  };

  if (loading) {
    return <LoadingState label="Loading sales lookup console..." />;
  }

  return (
    <div className="space-y-8">
      {error ? <ErrorState message={error} onRetry={loadLookup} /> : null}

      <div>
        <p className="ds-eyebrow">Sales Lookup</p>
        <h1 className="ds-title mt-2">Prospect decision console</h1>
        <p className="ds-copy mt-2 max-w-4xl">
          Review many SaaS prospects at once, inline-edit ownership and stage, save operating views,
          and export the exact slice your team is working on.
        </p>
      </div>

      <SalesWorkspaceNav />

      <InlineStats items={stats} />

      <DataTableSurface className="p-6">
        <SectionHeader
          eyebrow="Filters"
          title="Scope the operating board"
          description="Search, isolate, and save the exact pipeline segment your team is handling today."
        />

        <FilterToolbar className="mt-6">
          <input
            className={inputClassName}
            placeholder="Search company, contact, email, or notes"
            value={filters.search}
            onChange={(event) => setFilters((current) => ({ ...current, search: event.target.value }))}
          />
          <select
            className={inputClassName}
            value={filters.stage}
            onChange={(event) => setFilters((current) => ({ ...current, stage: event.target.value }))}
          >
            <option value="">All stages</option>
            {['new_lead', 'contacted', 'qualified', 'demo_scheduled', 'demo_completed', 'proposal_sent', 'negotiation', 'won', 'lost', 'onboarding'].map((value) => (
              <option key={value} value={value}>
                {value.replace(/_/g, ' ')}
              </option>
            ))}
          </select>
          <select
            className={inputClassName}
            value={filters.source}
            onChange={(event) => setFilters((current) => ({ ...current, source: event.target.value }))}
          >
            <option value="">All sources</option>
            {['manual', 'website', 'referral', 'campaign', 'import'].map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>
          <select
            className={inputClassName}
            value={filters.priority}
            onChange={(event) => setFilters((current) => ({ ...current, priority: event.target.value }))}
          >
            <option value="">All priorities</option>
            {['low', 'medium', 'high', 'urgent'].map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>
          <select
            className={inputClassName}
            value={filters.assignedTo}
            onChange={(event) => setFilters((current) => ({ ...current, assignedTo: event.target.value }))}
          >
            <option value="">All owners</option>
            {repOptions.map((user) => (
              <option key={user.id || user._id} value={user.id || user._id}>
                {user.name}
              </option>
            ))}
          </select>
          <select
            className={inputClassName}
            value={filters.desiredPlan}
            onChange={(event) => setFilters((current) => ({ ...current, desiredPlan: event.target.value }))}
          >
            <option value="">All plans</option>
            {['starter', 'growth', 'enterprise'].map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>
          <label className="inline-flex items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700">
            <input
              checked={filters.overdue === 'true'}
              type="checkbox"
              onChange={(event) =>
                setFilters((current) => ({ ...current, overdue: event.target.checked ? 'true' : 'false' }))
              }
            />
            Overdue only
          </label>
          <label className="inline-flex items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700">
            <input
              checked={filters.myCases === 'true'}
              type="checkbox"
              onChange={(event) =>
                setFilters((current) => ({ ...current, myCases: event.target.checked ? 'true' : 'false' }))
              }
            />
            My cases only
          </label>
        </FilterToolbar>

        <div className="mt-6 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => {
              setPage(1);
              loadLookup();
            }}
            className="rounded-2xl bg-slate-900 px-4 py-3 text-sm font-semibold text-white transition hover:bg-slate-800"
          >
            Apply filters
          </button>
          <button
            type="button"
            onClick={() => {
              setFilters(DEFAULT_FILTERS);
              setPage(1);
            }}
            className="rounded-2xl border border-slate-200 px-4 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
          >
            Reset
          </button>
          <button
            type="button"
            onClick={handleExport}
            className="rounded-2xl border border-slate-200 px-4 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
          >
            Export CSV
          </button>
        </div>

        <div className="mt-6 grid gap-4 lg:grid-cols-[1.2fr_0.8fr]">
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
              Saved views
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              {views.length ? (
                views.map((view) => (
                  <button
                    key={view._id}
                    type="button"
                    onClick={() => {
                      setFilters((current) => ({
                        ...current,
                        ...(view.filters || {}),
                      }));
                      setPage(1);
                    }}
                    className="rounded-full border border-slate-200 bg-white px-4 py-2 text-xs font-semibold uppercase tracking-[0.18em] text-slate-600 transition hover:bg-slate-100"
                  >
                    {view.name}
                  </button>
                ))
              ) : (
                <p className="text-sm text-slate-500">No saved views yet.</p>
              )}
            </div>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
              Save current filters
            </p>
            <div className="mt-3 flex gap-3">
              <input
                className={inputClassName}
                placeholder="My cases, proposal queue, growth targets..."
                value={viewName}
                onChange={(event) => setViewName(event.target.value)}
              />
              <button
                type="button"
                onClick={handleSaveView}
                className="rounded-2xl bg-slate-900 px-4 py-3 text-sm font-semibold text-white transition hover:bg-slate-800"
              >
                Save
              </button>
            </div>
          </div>
        </div>
      </DataTableSurface>

      <DataTableSurface className="p-6">
        <SectionHeader
          eyebrow="Bulk Actions"
          title="Update selected prospects"
          description="Move ownership or stage in one controlled action."
        />

        <div className="mt-6 grid gap-4 md:grid-cols-5">
          <select
            className={inputClassName}
            value={bulkAction.pipelineStage}
            onChange={(event) => setBulkAction((current) => ({ ...current, pipelineStage: event.target.value }))}
          >
            <option value="">No stage change</option>
            {['new_lead', 'contacted', 'qualified', 'demo_scheduled', 'demo_completed', 'proposal_sent', 'negotiation', 'won', 'lost', 'onboarding'].map((value) => (
              <option key={value} value={value}>
                {value.replace(/_/g, ' ')}
              </option>
            ))}
          </select>
          <select
            className={inputClassName}
            value={bulkAction.priority}
            onChange={(event) => setBulkAction((current) => ({ ...current, priority: event.target.value }))}
          >
            <option value="">No priority change</option>
            {['low', 'medium', 'high', 'urgent'].map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>
          <select
            className={inputClassName}
            value={bulkAction.assignedTo}
            onChange={(event) => setBulkAction((current) => ({ ...current, assignedTo: event.target.value }))}
          >
            <option value="">No ownership change</option>
            {repOptions.map((user) => (
              <option key={user.id || user._id} value={user.id || user._id}>
                {user.name}
              </option>
            ))}
          </select>
          <select
            className={inputClassName}
            value={bulkAction.desiredPlan}
            onChange={(event) => setBulkAction((current) => ({ ...current, desiredPlan: event.target.value }))}
          >
            <option value="">No plan change</option>
            {['starter', 'growth', 'enterprise'].map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>
          <label className="inline-flex items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700">
            <input
              checked={bulkAction.markUrgent}
              type="checkbox"
              onChange={(event) => setBulkAction((current) => ({ ...current, markUrgent: event.target.checked }))}
            />
            Mark urgent
          </label>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-slate-500">
            {selectedIds.length} selected / {meta.total} total
          </p>
          <button
            type="button"
            disabled={!selectedIds.length || bulkSaving}
            onClick={handleBulkUpdate}
            className="rounded-2xl bg-slate-900 px-4 py-3 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60"
          >
            {bulkSaving ? 'Applying...' : 'Apply bulk action'}
          </button>
        </div>
      </DataTableSurface>

      <DataTableSurface className="p-6">
        <SectionHeader
          eyebrow="Operating Grid"
          title="Sales opportunities"
          description="Inline editing is live against the real platform sales APIs."
        />

        {!rows.length ? (
          <div className="mt-6">
            <EmptyState
              title="No sales leads matched these filters"
              description="Try widening the scope or create a new SaaS lead from the dashboard."
            />
          </div>
        ) : (
          <div className="ds-table-wrap mt-6">
            <table className="ds-table min-w-[1850px]">
              <thead>
                <tr>
                  <th>
                    <input
                      type="checkbox"
                      checked={rows.length > 0 && selectedIds.length === rows.length}
                      onChange={(event) =>
                        setSelectedIds(event.target.checked ? rows.map((row) => row.id) : [])
                      }
                    />
                  </th>
                  <th>Company</th>
                  <th>Contact</th>
                  <th>Stage</th>
                  <th>Owner</th>
                  <th>Plan</th>
                  <th>Value</th>
                  <th>Probability</th>
                  <th>Next Follow-up</th>
                  <th>Proposal</th>
                  <th>Demo</th>
                  <th>Priority</th>
                  <th>Notes</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => {
                  const draft = drafts[row.id] || {};
                  return (
                    <tr key={row.id}>
                      <td>
                        <input
                          type="checkbox"
                          checked={selectedIds.includes(row.id)}
                          onChange={(event) =>
                            setSelectedIds((current) =>
                              event.target.checked
                                ? [...current, row.id]
                                : current.filter((id) => id !== row.id)
                            )
                          }
                        />
                      </td>
                      <td>
                        <div>
                          <Link className="font-semibold text-slate-900" href={`/platform/sales/leads/${row.id}`}>
                            {row.companyName}
                          </Link>
                          <div className="mt-2 flex flex-wrap gap-2">
                            <StatusPill tone={stageTone(row.pipelineStage, row.status)}>
                              {row.pipelineStage}
                            </StatusPill>
                            <StatusPill tone={priorityTone(row.priority)}>{row.priority}</StatusPill>
                          </div>
                        </div>
                      </td>
                      <td>
                        <div className="text-sm text-slate-700">
                          <p>{row.contactPerson}</p>
                          <p className="mt-1 text-slate-500">{row.email || 'No email'}</p>
                          <p className="mt-1 text-slate-500">{row.phone || 'No phone'}</p>
                        </div>
                      </td>
                      <td>
                        <select
                          className={inputClassName}
                          value={draft.pipelineStage || ''}
                          onChange={(event) => updateDraft(row.id, 'pipelineStage', event.target.value)}
                        >
                          {['new_lead', 'contacted', 'qualified', 'demo_scheduled', 'demo_completed', 'proposal_sent', 'negotiation', 'won', 'lost', 'onboarding'].map((value) => (
                            <option key={value} value={value}>
                              {value.replace(/_/g, ' ')}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td>
                        <select
                          className={inputClassName}
                          value={draft.assignedTo || ''}
                          onChange={(event) => updateDraft(row.id, 'assignedTo', event.target.value)}
                        >
                          <option value="">Unassigned</option>
                          {repOptions.map((user) => (
                            <option key={user.id || user._id} value={user.id || user._id}>
                              {user.name}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td>
                        <select
                          className={inputClassName}
                          value={draft.desiredPlan || ''}
                          onChange={(event) => updateDraft(row.id, 'desiredPlan', event.target.value)}
                        >
                          {['starter', 'growth', 'enterprise'].map((value) => (
                            <option key={value} value={value}>
                              {value}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td>
                        <input
                          className={inputClassName}
                          type="number"
                          min="0"
                          value={draft.proposalValue || 0}
                          onChange={(event) => updateDraft(row.id, 'proposalValue', event.target.value)}
                        />
                        <p className="mt-2 text-xs text-slate-500">
                          {formatCurrency(Number(draft.proposalValue || 0))}
                        </p>
                      </td>
                      <td>
                        <input
                          className={inputClassName}
                          type="number"
                          min="0"
                          max="100"
                          value={draft.probability || 0}
                          onChange={(event) => updateDraft(row.id, 'probability', event.target.value)}
                        />
                      </td>
                      <td>
                        <div className="grid gap-2">
                          <input
                            className={inputClassName}
                            type="date"
                            value={draft.nextFollowupDate || ''}
                            onChange={(event) => updateDraft(row.id, 'nextFollowupDate', event.target.value)}
                          />
                          <input
                            className={inputClassName}
                            type="time"
                            value={draft.nextFollowupTime || ''}
                            onChange={(event) => updateDraft(row.id, 'nextFollowupTime', event.target.value)}
                          />
                          <p className="text-xs text-slate-500">
                            Current: {row.nextFollowupAt ? formatDateTime(row.nextFollowupAt) : 'not set'}
                          </p>
                        </div>
                      </td>
                      <td>
                        <div className="text-sm text-slate-700">
                          <p>{row.proposalStatus || 'No proposal'}</p>
                          <p className="mt-1 text-slate-500">{row.lastProposalNumber || 'No number'}</p>
                        </div>
                      </td>
                      <td>
                        <div className="text-sm text-slate-700">
                          <p>{row.demoOutcome || 'No demo'}</p>
                          <p className="mt-1 text-slate-500">
                            {row.overdueTasks || 0} overdue / {row.openTasks || 0} open tasks
                          </p>
                        </div>
                      </td>
                      <td>
                        <select
                          className={inputClassName}
                          value={draft.priority || ''}
                          onChange={(event) => updateDraft(row.id, 'priority', event.target.value)}
                        >
                          {['low', 'medium', 'high', 'urgent'].map((value) => (
                            <option key={value} value={value}>
                              {value}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td>
                        <textarea
                          className={`${inputClassName} min-h-[96px]`}
                          value={draft.notes || ''}
                          onChange={(event) => updateDraft(row.id, 'notes', event.target.value)}
                        />
                      </td>
                      <td>
                        <div className="flex flex-col gap-2">
                          <button
                            type="button"
                            disabled={savingRowId === row.id}
                            onClick={() => saveRow(row.id)}
                            className="rounded-xl bg-slate-900 px-3 py-2 text-xs font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60"
                          >
                            {savingRowId === row.id ? 'Saving...' : 'Save'}
                          </button>
                          <Link
                            href={`/platform/sales/leads/${row.id}`}
                            className="rounded-xl border border-slate-200 px-3 py-2 text-center text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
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
        )}

        <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 text-sm text-slate-500">
            <span>
              Page {meta.page} of {meta.totalPages}
            </span>
            <select
              className={inputClassName}
              value={limit}
              onChange={(event) => {
                setLimit(Number(event.target.value || 25));
                setPage(1);
              }}
            >
              {[25, 50, 100].map((value) => (
                <option key={value} value={value}>
                  {value} rows
                </option>
              ))}
            </select>
          </div>

          <div className="flex gap-3">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((current) => Math.max(1, current - 1))}
              className="rounded-2xl border border-slate-200 px-4 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-60"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={page >= meta.totalPages}
              onClick={() => setPage((current) => Math.min(meta.totalPages, current + 1))}
              className="rounded-2xl border border-slate-200 px-4 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-60"
            >
              Next
            </button>
          </div>
        </div>
      </DataTableSurface>
    </div>
  );
}
