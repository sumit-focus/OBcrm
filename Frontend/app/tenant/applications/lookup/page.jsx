'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import AppShell from '@/components/app/app-shell';
import {
  DataTableSurface,
  FilterToolbar,
  InlineStats,
  SectionCard,
  SectionHeader,
} from '@/components/app/design-system';
import {
  EmptyState,
  ErrorState,
  LoadingState,
  StatusPill,
  formatDateTime,
  formatRoleLabel,
} from '@/components/app/shared';
import OperationalWorkspaceHeader from '@/components/workspace/OperationalWorkspaceHeader';
import { useAuth } from '@/context/AuthContext';
import { applicationLookupAPI, authAPI } from '@/services/api';

const DEFAULT_FILTERS = {
  search: '',
  status: '',
  country: '',
  paymentStatus: '',
  visaStatus: '',
  priority: '',
  officerId: '',
};

const emptyBulkAction = {
  status: '',
  priority: '',
  assignedOfficer: '',
};

const toneFromPriority = (priority = '') => {
  if (priority === 'urgent') {
    return 'overdue';
  }
  if (priority === 'high') {
    return 'due_today';
  }
  if (priority === 'medium') {
    return 'pending';
  }
  return 'draft';
};

export default function TenantApplicationsLookupPage() {
  const { user } = useAuth();
  const [filters, setFilters] = useState(DEFAULT_FILTERS);
  const [rows, setRows] = useState([]);
  const [drafts, setDrafts] = useState({});
  const [views, setViews] = useState([]);
  const [viewName, setViewName] = useState('');
  const [officers, setOfficers] = useState([]);
  const [selectedIds, setSelectedIds] = useState([]);
  const [bulkAction, setBulkAction] = useState(emptyBulkAction);
  const [meta, setMeta] = useState({
    total: 0,
    currentPage: 1,
    totalPages: 1,
    availableStatuses: [],
    availableCountries: [],
  });
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(50);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [savingRowId, setSavingRowId] = useState('');
  const [bulkSaving, setBulkSaving] = useState(false);

  const loadViews = useCallback(async () => {
    const response = await applicationLookupAPI.getViews();
    setViews(Array.isArray(response.data?.data?.views) ? response.data.data.views : []);
  }, []);

  const loadLookup = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [lookupResponse, officerResponse] = await Promise.all([
        applicationLookupAPI.list({
          ...filters,
          page,
          limit,
        }),
        authAPI.getUsers({ compact: 'dashboard' }),
      ]);

      const data = lookupResponse.data?.data || {};
      const nextRows = Array.isArray(data.rows) ? data.rows : [];
      setRows(nextRows);
      setDrafts(
        nextRows.reduce((accumulator, row) => {
          accumulator[row._id] = {
            status: row.status || '',
            paymentStatus: row.paymentStatus || '',
            visaStatus: row.visaStatus || '',
            priority: row.priority || '',
            assignedOfficer: row.assignedOfficer?._id || '',
            remarks: row.remarks || '',
          };
          return accumulator;
        }, {})
      );
      setMeta({
        total: data.total || 0,
        currentPage: data.currentPage || 1,
        totalPages: data.totalPages || 1,
        availableStatuses: Array.isArray(data.availableStatuses) ? data.availableStatuses : [],
        availableCountries: Array.isArray(data.availableCountries) ? data.availableCountries : [],
      });
      setOfficers(Array.isArray(officerResponse.data?.data?.users) ? officerResponse.data.data.users : []);
      setSelectedIds([]);
    } catch (requestError) {
      setError(
        requestError?.response?.data?.message ||
          requestError?.message ||
          'Failed to load the application lookup console.'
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
          'Failed to load saved lookup views.'
      );
    });
  }, [loadViews]);

  const stats = useMemo(() => {
    const urgentCount = rows.filter((row) => row.priority === 'urgent').length;
    const docsPendingCount = rows.filter((row) => row.missingDocumentsCount > 0).length;
    const visaPendingCount = rows.filter((row) =>
      ['documents_pending', 'filed', 'interview_scheduled'].includes(row.visaStatus)
    ).length;

    return [
      {
        label: 'Loaded Rows',
        value: rows.length,
        helper: `${meta.total} total scoped applications`,
      },
      {
        label: 'Urgent',
        value: urgentCount,
        helper: 'Priority cases needing same-day review',
      },
      {
        label: 'Missing Docs',
        value: docsPendingCount,
        helper: 'Cases blocked by incomplete documentation',
      },
      {
        label: 'Visa Pipeline',
        value: visaPendingCount,
        helper: 'Visa-stage application workload',
      },
    ];
  }, [meta.total, rows]);

  const urgentCases = useMemo(
    () => rows.filter((row) => row.priority === 'urgent').length,
    [rows]
  );
  const missingDocsCases = useMemo(
    () => rows.filter((row) => row.missingDocumentsCount > 0).length,
    [rows]
  );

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
      const draft = drafts[rowId];
      await applicationLookupAPI.updateRow(rowId, draft);
      await loadLookup();
    } catch (requestError) {
      setError(
        requestError?.response?.data?.message ||
          requestError?.message ||
          'Failed to save the row.'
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
      await applicationLookupAPI.bulkUpdate({
        applicationIds: selectedIds,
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
      await applicationLookupAPI.saveView({
        name: viewName.trim(),
        filters,
      });
      setViewName('');
      await loadViews();
    } catch (requestError) {
      setError(
        requestError?.response?.data?.message ||
          requestError?.message ||
          'Failed to save the lookup view.'
      );
    }
  };

  const handleExport = async () => {
    try {
      const response = await applicationLookupAPI.exportCsv(filters);
      const blob = new Blob([response.data], { type: 'text/csv;charset=utf-8;' });
      const url = window.URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = 'application-lookup.csv';
      anchor.click();
      window.URL.revokeObjectURL(url);
    } catch (requestError) {
      setError(
        requestError?.response?.data?.message ||
          requestError?.message ||
          'Failed to export the lookup console.'
      );
    }
  };

  const toggleSelected = (rowId) => {
    setSelectedIds((current) =>
      current.includes(rowId)
        ? current.filter((item) => item !== rowId)
        : [...current, rowId]
    );
  };

  const toggleAll = () => {
    setSelectedIds((current) => (current.length === rows.length ? [] : rows.map((row) => row._id)));
  };

  return (
    <AppShell
      title="Application Lookup"
      description="Spreadsheet-style decision console for application officers, with tenant-safe filtering, inline updates, saved views, export, and bulk actions."
      actions={
        <>
          <Link href="/tenant/applications" className="ds-button-secondary">
            Standard applications view
          </Link>
          <button type="button" onClick={handleExport} className="ds-button-primary">
            Export CSV
          </button>
        </>
      }
    >
      {loading ? <LoadingState label="Loading application lookup..." /> : null}
      {!loading && error ? <ErrorState message={error} onRetry={loadLookup} /> : null}

      {!loading && !error ? (
        <div className="space-y-6">
          <OperationalWorkspaceHeader
            branch={user?.branch?.name || 'All accessible branches'}
            description="Admissions operations need a working board, not a passive list. This workspace keeps the visible queue, the current filters, and the next action explicit while updates write straight back to the live backend."
            filters={[
              { label: 'Search', value: filters.search || 'All scoped applications' },
              {
                label: 'Status / Country',
                value: `${filters.status || 'All statuses'} / ${filters.country || 'All countries'}`,
              },
              {
                label: 'Priority / Officer',
                value: `${filters.priority || 'All priorities'} / ${filters.officerId || 'All officers'}`,
              },
            ]}
            nextActionDescription="Review urgent cases and missing-document records first, then use bulk actions to stabilize officer ownership and stage drift."
            nextActionTitle={
              urgentCases || missingDocsCases
                ? `${urgentCases} urgent and ${missingDocsCases} document-blocked case${urgentCases + missingDocsCases === 1 ? '' : 's'} in scope`
                : 'Apply the next stage or ownership update'
            }
            primaryAction={{ label: 'Export CSV', onClick: handleExport }}
            role={formatRoleLabel(user?.primaryRoleKey || user?.role)}
            tenant={user?.company?.name || 'Tenant workspace'}
            title="Application Board"
          />

          <SectionCard tone="muted">
            <SectionHeader
              eyebrow="Decision Console"
              title="Operational admissions board"
              description="Compare many cases at once, update workflow signals inline, and keep application officers aligned without opening every record one by one."
              actions={
                <div className="flex flex-wrap gap-2">
                  <input
                    className="ds-field min-w-[220px]"
                    placeholder="Saved view name"
                    value={viewName}
                    onChange={(event) => setViewName(event.target.value)}
                  />
                  <button type="button" onClick={handleSaveView} className="ds-button-secondary">
                    Save current view
                  </button>
                </div>
              }
            />
            <InlineStats className="mt-6" items={stats} />
          </SectionCard>

          <FilterToolbar>
            <div className="grid gap-3 xl:grid-cols-[minmax(0,1.2fr)_180px_180px_180px_180px_180px_auto]">
              <input
                className="ds-field"
                placeholder="Search applicant, email, application number, university, course, or officer"
                value={filters.search}
                onChange={(event) => {
                  setFilters((current) => ({ ...current, search: event.target.value }));
                  setPage(1);
                }}
              />
              <select
                className="ds-field"
                value={filters.status}
                onChange={(event) => {
                  setFilters((current) => ({ ...current, status: event.target.value }));
                  setPage(1);
                }}
              >
                <option value="">All statuses</option>
                {meta.availableStatuses.map((status) => (
                  <option key={status} value={status}>
                    {status}
                  </option>
                ))}
              </select>
              <select
                className="ds-field"
                value={filters.country}
                onChange={(event) => {
                  setFilters((current) => ({ ...current, country: event.target.value }));
                  setPage(1);
                }}
              >
                <option value="">All countries</option>
                {meta.availableCountries.map((country) => (
                  <option key={country} value={country}>
                    {country}
                  </option>
                ))}
              </select>
              <select
                className="ds-field"
                value={filters.paymentStatus}
                onChange={(event) => {
                  setFilters((current) => ({ ...current, paymentStatus: event.target.value }));
                  setPage(1);
                }}
              >
                <option value="">All payment</option>
                <option value="pending">Pending</option>
                <option value="partial">Partial</option>
                <option value="paid">Paid</option>
                <option value="waived">Waived</option>
              </select>
              <select
                className="ds-field"
                value={filters.visaStatus}
                onChange={(event) => {
                  setFilters((current) => ({ ...current, visaStatus: event.target.value }));
                  setPage(1);
                }}
              >
                <option value="">All visa</option>
                <option value="not_started">Not started</option>
                <option value="documents_pending">Docs pending</option>
                <option value="filed">Filed</option>
                <option value="interview_scheduled">Interview scheduled</option>
                <option value="approved">Approved</option>
                <option value="rejected">Rejected</option>
              </select>
              <select
                className="ds-field"
                value={filters.priority}
                onChange={(event) => {
                  setFilters((current) => ({ ...current, priority: event.target.value }));
                  setPage(1);
                }}
              >
                <option value="">All priorities</option>
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="urgent">Urgent</option>
              </select>
              <button type="button" onClick={loadLookup} className="ds-button-secondary">
                Apply
              </button>
            </div>
          </FilterToolbar>

          {views.length ? (
            <SectionCard>
              <SectionHeader
                eyebrow="Saved Views"
                title="Reusable operational slices"
                description="Bring back the exact queue filters your application officers use every day."
              />
              <div className="mt-6 flex flex-wrap gap-2">
                {views.map((view) => (
                  <button
                    key={view._id}
                    type="button"
                    onClick={() => {
                      setFilters({ ...DEFAULT_FILTERS, ...(view.filters || {}) });
                      setPage(1);
                    }}
                    className="rounded-full border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition hover:border-slate-300"
                  >
                    {view.name}
                  </button>
                ))}
              </div>
            </SectionCard>
          ) : null}

          <SectionCard>
            <SectionHeader
              eyebrow="Bulk Actions"
              title={`${selectedIds.length} selected`}
              description="Assign officers, mark priority, or change stage in one controlled action."
            />
            <div className="mt-6 grid gap-3 xl:grid-cols-[220px_220px_260px_auto]">
              <select
                className="ds-field"
                value={bulkAction.status}
                onChange={(event) => setBulkAction((current) => ({ ...current, status: event.target.value }))}
              >
                <option value="">Bulk status</option>
                {meta.availableStatuses.map((status) => (
                  <option key={status} value={status}>
                    {status}
                  </option>
                ))}
              </select>
              <select
                className="ds-field"
                value={bulkAction.priority}
                onChange={(event) => setBulkAction((current) => ({ ...current, priority: event.target.value }))}
              >
                <option value="">Bulk priority</option>
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="urgent">Urgent</option>
              </select>
              <select
                className="ds-field"
                value={bulkAction.assignedOfficer}
                onChange={(event) =>
                  setBulkAction((current) => ({ ...current, assignedOfficer: event.target.value }))
                }
              >
                <option value="">Bulk officer</option>
                {officers.map((user) => (
                  <option key={user._id} value={user._id}>
                    {user.name}
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={!selectedIds.length || bulkSaving}
                onClick={handleBulkUpdate}
                className="ds-button-primary disabled:cursor-not-allowed disabled:opacity-60"
              >
                {bulkSaving ? 'Applying...' : 'Apply bulk action'}
              </button>
            </div>
          </SectionCard>

          <DataTableSurface>
            <SectionHeader
              eyebrow="Lookup Grid"
              title="Spreadsheet-style admissions workflow"
              description="Inline updates write back to the real backend so status, payment, visa, notes, officer assignment, and urgency all stay synchronized."
            />

            {!rows.length ? (
              <div className="mt-6">
                <EmptyState
                  title="No applications matched"
                  description="Adjust the filters or save a different operational view."
                />
              </div>
            ) : (
              <div className="ds-table-wrap mt-6">
                <table className="ds-table min-w-[1800px]">
                  <thead>
                    <tr>
                      <th>
                        <input
                          type="checkbox"
                          checked={selectedIds.length === rows.length}
                          onChange={toggleAll}
                        />
                      </th>
                      <th>Applicant</th>
                      <th>Application</th>
                      <th>University / Program</th>
                      <th>Country / Intake</th>
                      <th>Missing Docs</th>
                      <th>Status</th>
                      <th>Payment</th>
                      <th>Visa</th>
                      <th>Officer</th>
                      <th>Priority</th>
                      <th>Deadline</th>
                      <th>Remarks</th>
                      <th className="text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((row) => (
                      <tr key={row._id}>
                        <td>
                          <input
                            type="checkbox"
                            checked={selectedIds.includes(row._id)}
                            onChange={() => toggleSelected(row._id)}
                          />
                        </td>
                        <td>
                          <div className="font-semibold text-slate-900">{row.applicantName}</div>
                          <div className="text-sm text-slate-500">
                            {row.mobileNumber || row.email || 'No direct contact'}
                          </div>
                        </td>
                        <td>
                          <div className="font-medium text-slate-900">{row.applicationNumber || 'Pending number'}</div>
                          <div className="text-sm text-slate-500">{row.email}</div>
                        </td>
                        <td>
                          <div className="font-medium text-slate-900">{row.university}</div>
                          <div className="text-sm text-slate-500">{row.studyProgram}</div>
                        </td>
                        <td>
                          <div className="font-medium text-slate-900">{row.country}</div>
                          <div className="text-sm text-slate-500">
                            {row.intake?.month || 'TBD'} {row.intake?.year || ''}
                          </div>
                        </td>
                        <td>
                          {row.missingDocumentsCount ? (
                            <div className="space-y-1">
                              <StatusPill tone="overdue">{row.missingDocumentsCount} pending</StatusPill>
                              <div className="text-xs text-slate-500">
                                {row.missingDocuments.join(', ')}
                              </div>
                            </div>
                          ) : (
                            <StatusPill tone="completed">Complete</StatusPill>
                          )}
                        </td>
                        <td>
                          <select
                            className="ds-field min-w-[150px]"
                            value={drafts[row._id]?.status || row.status}
                            onChange={(event) => updateDraft(row._id, 'status', event.target.value)}
                          >
                            {meta.availableStatuses.map((status) => (
                              <option key={status} value={status}>
                                {status}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td>
                          <select
                            className="ds-field min-w-[140px]"
                            value={drafts[row._id]?.paymentStatus || row.paymentStatus}
                            onChange={(event) => updateDraft(row._id, 'paymentStatus', event.target.value)}
                          >
                            <option value="pending">pending</option>
                            <option value="partial">partial</option>
                            <option value="paid">paid</option>
                            <option value="waived">waived</option>
                            <option value="refunded">refunded</option>
                          </select>
                        </td>
                        <td>
                          <select
                            className="ds-field min-w-[160px]"
                            value={drafts[row._id]?.visaStatus || row.visaStatus}
                            onChange={(event) => updateDraft(row._id, 'visaStatus', event.target.value)}
                          >
                            <option value="not_started">not_started</option>
                            <option value="documents_pending">documents_pending</option>
                            <option value="filed">filed</option>
                            <option value="interview_scheduled">interview_scheduled</option>
                            <option value="approved">approved</option>
                            <option value="rejected">rejected</option>
                          </select>
                        </td>
                        <td>
                          <select
                            className="ds-field min-w-[180px]"
                            value={drafts[row._id]?.assignedOfficer || row.assignedOfficer?._id || ''}
                            onChange={(event) => updateDraft(row._id, 'assignedOfficer', event.target.value)}
                          >
                            <option value="">Unassigned</option>
                            {officers.map((user) => (
                              <option key={user._id} value={user._id}>
                                {user.name}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td>
                          <div className="space-y-2">
                            <StatusPill tone={toneFromPriority(drafts[row._id]?.priority || row.priority)}>
                              {drafts[row._id]?.priority || row.priority}
                            </StatusPill>
                            <select
                              className="ds-field min-w-[140px]"
                              value={drafts[row._id]?.priority || row.priority}
                              onChange={(event) => updateDraft(row._id, 'priority', event.target.value)}
                            >
                              <option value="low">low</option>
                              <option value="medium">medium</option>
                              <option value="high">high</option>
                              <option value="urgent">urgent</option>
                            </select>
                          </div>
                        </td>
                        <td>{row.deadline ? formatDateTime(row.deadline) : 'Not set'}</td>
                        <td>
                          <textarea
                            rows={3}
                            className="ds-field min-w-[220px]"
                            value={drafts[row._id]?.remarks || ''}
                            onChange={(event) => updateDraft(row._id, 'remarks', event.target.value)}
                            placeholder="Quick operational remark"
                          />
                        </td>
                        <td className="text-right">
                          <div className="flex justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => saveRow(row._id)}
                              disabled={savingRowId === row._id}
                              className="ds-button-primary px-3 py-2 disabled:cursor-not-allowed disabled:opacity-60"
                            >
                              {savingRowId === row._id ? 'Saving...' : 'Save row'}
                            </button>
                            <Link href="/tenant/applications" className="ds-button-secondary px-3 py-2">
                              Review
                            </Link>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
              <div className="text-sm text-slate-500">
                Page {meta.currentPage} of {meta.totalPages} · {meta.total} records
              </div>
              <div className="flex items-center gap-3">
                <select
                  className="ds-field w-[120px]"
                  value={limit}
                  onChange={(event) => {
                    setLimit(Number(event.target.value || 50));
                    setPage(1);
                  }}
                >
                  {[25, 50, 100, 150].map((value) => (
                    <option key={value} value={value}>
                      {value} rows
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((current) => Math.max(current - 1, 1))}
                  className="ds-button-secondary disabled:cursor-not-allowed disabled:opacity-60"
                >
                  Previous
                </button>
                <button
                  type="button"
                  disabled={page >= meta.totalPages}
                  onClick={() => setPage((current) => Math.min(current + 1, meta.totalPages))}
                  className="ds-button-secondary disabled:cursor-not-allowed disabled:opacity-60"
                >
                  Next
                </button>
              </div>
            </div>
          </DataTableSurface>
        </div>
      ) : null}
    </AppShell>
  );
}
