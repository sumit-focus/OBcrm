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
  StatusPill,
  formatRoleLabel,
} from '@/components/app/shared';
import ActionDrawer from '@/components/workspace/ActionDrawer';
import OperationalWorkspaceHeader from '@/components/workspace/OperationalWorkspaceHeader';
import { useAuth } from '@/context/AuthContext';
import { applicationLookupAPI, authAPI } from '@/services/api';
import { getApiErrorMessage } from '@/services/apiUtils';

const createDefaultForm = () => ({
  assignedOfficer: '',
  priority: 'medium',
  remarks: '',
});

export default function TenantDocumentsPage() {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [rows, setRows] = useState<any[]>([]);
  const [officers, setOfficers] = useState<any[]>([]);
  const [filters, setFilters] = useState({
    search: '',
    country: 'all',
    officerId: 'all',
    priority: 'all',
  });
  const [selectedRow, setSelectedRow] = useState<any>(null);
  const [form, setForm] = useState(createDefaultForm);

  const loadWorkspace = useCallback(async () => {
    setLoading(true);
    setError('');

    try {
      const [lookupResponse, officerResponse] = await Promise.allSettled([
        applicationLookupAPI.list({ limit: 100 }),
        authAPI.getUsers({ compact: 'dashboard' }),
      ]);

      const allRows =
        lookupResponse.status === 'fulfilled' ? lookupResponse.value.data?.data?.rows || [] : [];
      const missingDocumentRows = allRows.filter((row: any) => Number(row.missingDocumentsCount || 0) > 0);
      setRows(missingDocumentRows);
      setOfficers(
        officerResponse.status === 'fulfilled' ? officerResponse.value.data?.data?.users || [] : []
      );

      const failedLabels = [
        lookupResponse.status === 'rejected' ? 'document queue' : '',
        officerResponse.status === 'rejected' ? 'officer roster' : '',
      ].filter(Boolean);

      if (failedLabels.length) {
        setError(`Some document-verification data could not be loaded: ${failedLabels.join(', ')}.`);
      }
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, 'Failed to load the document verification queue.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadWorkspace();
  }, [loadWorkspace]);

  const filteredRows = useMemo(() => {
    const search = String(filters.search || '').trim().toLowerCase();

    return rows.filter((row) => {
      const matchesSearch =
        !search ||
        [
          row.applicantName,
          row.university,
          row.country,
          row.applicationNumber,
          row.assignedOfficer?.name,
          row.missingDocuments?.join(' '),
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase()
          .includes(search);
      const matchesCountry = filters.country === 'all' || String(row.country || '') === filters.country;
      const matchesOfficer =
        filters.officerId === 'all' || String(row.assignedOfficer?._id || '') === filters.officerId;
      const matchesPriority =
        filters.priority === 'all' || String(row.priority || '') === filters.priority;

      return matchesSearch && matchesCountry && matchesOfficer && matchesPriority;
    });
  }, [filters, rows]);

  const stats = useMemo(
    () => [
      {
        label: 'Document-blocked cases',
        value: rows.length,
        helper: 'Applications with at least one required document missing',
      },
      {
        label: 'Urgent document gaps',
        value: rows.filter((row) => String(row.priority || '') === 'urgent').length,
        helper: 'These cases need same-day document follow-through',
      },
      {
        label: 'Unowned verification work',
        value: rows.filter((row) => !row.assignedOfficer?._id).length,
        helper: 'Cases without a visible assigned officer',
      },
      {
        label: 'Documents pending',
        value: rows.reduce((sum, row) => sum + Number(row.missingDocumentsCount || 0), 0),
        helper: 'Total missing document items across the current queue',
      },
    ],
    [rows]
  );

  const nextActionTitle = useMemo(() => {
    const unownedCount = rows.filter((row) => !row.assignedOfficer?._id).length;
    if (unownedCount > 0) {
      return `Assign ${unownedCount} document case${unownedCount === 1 ? '' : 's'}`;
    }

    return 'Escalate urgent missing-document records';
  }, [rows]);

  const nextActionDescription = useMemo(() => {
    if (rows.some((row) => !row.assignedOfficer?._id)) {
      return 'A document blocker without an owner becomes invisible. Set officer responsibility before sending the case back into the application workflow.';
    }

    return 'Keep missing-document cases visible, prioritized, and remarked so the admissions team can move them back into the main board with context.';
  }, [rows]);

  const openDrawer = (row: any) => {
    setSelectedRow(row);
    setForm({
      assignedOfficer: String(row.assignedOfficer?._id || ''),
      priority: String(row.priority || 'medium'),
      remarks: String(row.remarks || ''),
    });
  };

  const closeDrawer = () => {
    setSelectedRow(null);
    setForm(createDefaultForm());
  };

  const saveVerification = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedRow?._id) {
      return;
    }

    setSaving(true);
    setError('');

    try {
      await applicationLookupAPI.updateRow(String(selectedRow._id), form);
      closeDrawer();
      await loadWorkspace();
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, 'Failed to update the document case.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppShell
      title="Document Verification"
      description="A dedicated queue for missing-document cases, officer ownership, and verification remarks."
    >
      {loading ? <LoadingState label="Loading document verification..." /> : null}

      {!loading ? (
        <div className="space-y-6">
          {error ? <ErrorState message={error} onRetry={loadWorkspace} /> : null}

          <OperationalWorkspaceHeader
            branch={user?.branch?.name || 'All accessible branches'}
            description="Document blockers need their own queue. This workspace surfaces missing files, ownership, and verification context before cases return to the main application board."
            filters={[
              { label: 'Search', value: filters.search || 'All blocked cases' },
              {
                label: 'Country / Officer',
                value: `${filters.country === 'all' ? 'All countries' : filters.country} / ${filters.officerId === 'all' ? 'All officers' : 'Selected officer'}`,
              },
              {
                label: 'Priority',
                value: filters.priority === 'all' ? 'All priorities' : formatRoleLabel(filters.priority),
              },
            ]}
            nextActionDescription={nextActionDescription}
            nextActionTitle={nextActionTitle}
            primaryAction={{ href: '/tenant/applications', label: 'Open application board' }}
            role={formatRoleLabel(user?.primaryRoleKey || user?.role)}
            tenant={user?.company?.name || 'Tenant workspace'}
            title="Document Verification System"
          />

          <InlineStats items={stats} />

          <FilterToolbar>
            <input
              className="ds-field"
              onChange={(event) =>
                setFilters((current) => ({ ...current, search: event.target.value }))
              }
              placeholder="Search applicant, university, country, officer, or document"
              value={filters.search}
            />
            <select
              className="ds-field"
              onChange={(event) =>
                setFilters((current) => ({ ...current, country: event.target.value }))
              }
              value={filters.country}
            >
              <option value="all">All countries</option>
              {Array.from(new Set(rows.map((row) => String(row.country || '').trim()).filter(Boolean)))
                .sort()
                .map((country) => (
                  <option key={country} value={country}>
                    {country}
                  </option>
                ))}
            </select>
            <select
              className="ds-field"
              onChange={(event) =>
                setFilters((current) => ({ ...current, officerId: event.target.value }))
              }
              value={filters.officerId}
            >
              <option value="all">All officers</option>
              {officers.map((officer) => (
                <option key={officer._id} value={officer._id}>
                  {officer.name}
                </option>
              ))}
            </select>
            <select
              className="ds-field"
              onChange={(event) =>
                setFilters((current) => ({ ...current, priority: event.target.value }))
              }
              value={filters.priority}
            >
              <option value="all">All priorities</option>
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
              <option value="urgent">Urgent</option>
            </select>
          </FilterToolbar>

          <DataTableSurface>
            <SectionHeader
              eyebrow="Verification Queue"
              title={`${filteredRows.length} blocked case${filteredRows.length === 1 ? '' : 's'} in scope`}
              description="Use this grid to recover missing-document cases before they become silent application delays."
            />

            {filteredRows.length ? (
              <div className="mt-6 overflow-x-auto">
                <table className="w-full min-w-[1180px] text-left">
                  <thead className="border-b border-slate-200 text-xs uppercase tracking-[0.18em] text-slate-500">
                    <tr>
                      <th className="pb-3">Applicant</th>
                      <th className="pb-3">Application</th>
                      <th className="pb-3">Missing documents</th>
                      <th className="pb-3">Officer</th>
                      <th className="pb-3">Priority</th>
                      <th className="pb-3">Remarks</th>
                      <th className="pb-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredRows.map((row) => (
                      <tr key={row._id}>
                        <td className="py-4">
                          <p className="font-semibold text-slate-900">{row.applicantName}</p>
                          <p className="mt-1 text-sm text-slate-500">
                            {row.country || 'Country not set'}
                          </p>
                        </td>
                        <td className="py-4 text-sm text-slate-600">
                          <div>{row.applicationNumber || 'Pending number'}</div>
                          <div className="mt-1 text-xs text-slate-500">
                            {row.university || 'University not set'}
                          </div>
                        </td>
                        <td className="py-4">
                          <div className="flex flex-wrap gap-2">
                            {(row.missingDocuments || []).map((document: string) => (
                              <StatusPill key={document} tone="overdue">
                                {document}
                              </StatusPill>
                            ))}
                          </div>
                        </td>
                        <td className="py-4 text-sm text-slate-600">
                          {row.assignedOfficer?.name || 'Unassigned'}
                        </td>
                        <td className="py-4">
                          <StatusPill
                            tone={row.priority === 'urgent' ? 'overdue' : row.priority || 'pending'}
                          >
                            {row.priority || 'medium'}
                          </StatusPill>
                        </td>
                        <td className="py-4 text-sm text-slate-600">
                          <div className="max-w-[280px]">{row.remarks || 'No verification note yet'}</div>
                        </td>
                        <td className="py-4 text-right">
                          <div className="flex justify-end gap-2">
                            <button
                              className="rounded-2xl border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
                              onClick={() => openDrawer(row)}
                              type="button"
                            >
                              Verify case
                            </button>
                            <Link
                              className="rounded-2xl border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
                              href="/tenant/applications"
                            >
                              Open board
                            </Link>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="mt-6">
                <EmptyState
                  title="No missing-document cases matched"
                  description="The verification queue is currently clear or filtered too narrowly."
                />
              </div>
            )}
          </DataTableSurface>
        </div>
      ) : null}

      <ActionDrawer
        description="Assign an officer, set urgency, and leave a verification remark before the application returns to the main board."
        onClose={closeDrawer}
        open={Boolean(selectedRow)}
        title={selectedRow ? `Verify ${selectedRow.applicantName}` : 'Verify case'}
      >
        <form className="space-y-4" onSubmit={saveVerification}>
          <label className="block space-y-2">
            <span className="text-sm font-semibold text-slate-700">Assigned officer</span>
            <select
              className="ds-field"
              onChange={(event) =>
                setForm((current) => ({ ...current, assignedOfficer: event.target.value }))
              }
              value={form.assignedOfficer}
            >
              <option value="">Unassigned</option>
              {officers.map((officer) => (
                <option key={officer._id} value={officer._id}>
                  {officer.name}
                </option>
              ))}
            </select>
          </label>

          <label className="block space-y-2">
            <span className="text-sm font-semibold text-slate-700">Priority</span>
            <select
              className="ds-field"
              onChange={(event) =>
                setForm((current) => ({ ...current, priority: event.target.value }))
              }
              value={form.priority}
            >
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
              <option value="urgent">Urgent</option>
            </select>
          </label>

          <label className="block space-y-2">
            <span className="text-sm font-semibold text-slate-700">Verification remark</span>
            <textarea
              className="ds-field min-h-[140px]"
              onChange={(event) =>
                setForm((current) => ({ ...current, remarks: event.target.value }))
              }
              placeholder="Record what is missing, what was requested, and what should happen next."
              value={form.remarks}
            />
          </label>

          <button className="ds-button-primary w-full" disabled={saving} type="submit">
            {saving ? 'Saving verification...' : 'Save verification note'}
          </button>
        </form>
      </ActionDrawer>
    </AppShell>
  );
}
