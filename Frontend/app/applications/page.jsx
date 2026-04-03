'use client';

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
} from '@/components/app/shared';
import { applicationAPI, workflowImportAPI } from '@/services/api';

const DEFAULT_APPLICATION_STAGES = [
  'draft',
  'submitted',
  'offer_received',
  'visa_applied',
  'enrolled',
  'rejected',
];

const getStageOptions = (application) => {
  const workflowStages = Array.isArray(application?.countryWorkflowId?.applicationStages)
    ? application.countryWorkflowId.applicationStages
    : [];

  if (!workflowStages.length) {
    return DEFAULT_APPLICATION_STAGES.map((stage) => ({
      value: stage,
      label: stage.replace(/_/g, ' '),
    }));
  }

  return workflowStages.map((stage) => ({
    value: stage?.key || stage?.value || '',
    label: stage?.label || String(stage?.key || stage?.value || '').replace(/_/g, ' '),
  }));
};

const getAccountTone = (application) =>
  application?.accountClearance?.isCleared ? 'success' : 'warning';

const getAccountLabel = (application) => {
  if (application?.accountClearance?.isCleared) {
    return 'cleared';
  }

  const fallbackStatus = application?.applicationFee?.status || 'pending';
  return String(fallbackStatus).replace(/_/g, ' ');
};

export default function ApplicationsPage() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [applications, setApplications] = useState([]);
  const [filters, setFilters] = useState({ search: '', status: 'all' });
  const [workflowFile, setWorkflowFile] = useState(null);
  const [workflowPreview, setWorkflowPreview] = useState(null);
  const [workflowSubmitting, setWorkflowSubmitting] = useState(false);

  const loadApplications = useCallback(async () => {
    setLoading(true);
    setError('');

    try {
      const response = await applicationAPI.list();
      setApplications(response.data?.data || []);
    } catch (requestError) {
      setError(
        requestError?.response?.data?.message ||
          requestError?.message ||
          'Failed to load applications.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadApplications();
  }, [loadApplications]);

  const updateStatus = async (applicationId, status) => {
    try {
      await applicationAPI.changeStage(applicationId, status);
      await loadApplications();
    } catch (requestError) {
      setError(
        requestError?.response?.data?.message ||
          requestError?.message ||
          'Failed to update application status.'
      );
    }
  };

  const applicationStats = useMemo(() => {
    const grouped = applications.reduce(
      (accumulator, application) => {
        const statusKey = application.status || 'draft';
        accumulator.total += 1;
        accumulator.byStatus[statusKey] = (accumulator.byStatus[statusKey] || 0) + 1;
        return accumulator;
      },
      { total: 0, byStatus: {} }
    );

    return [
      {
        label: 'Total Applications',
        value: grouped.total,
        helper: 'Records in the current admissions workspace',
      },
      {
        label: 'Submitted',
        value: grouped.byStatus.submitted || 0,
        helper: 'Applications already submitted to institutions',
      },
      {
        label: 'Offer Stage',
        value:
          (grouped.byStatus.offer_received || 0) +
          (grouped.byStatus.conditional_offer || 0) +
          (grouped.byStatus.final_offer || 0),
        helper: 'Conditional or final offer handling',
      },
      {
        label: 'Visa / Enrolled',
        value: (grouped.byStatus.visa_applied || 0) + (grouped.byStatus.enrolled || 0),
        helper: 'Later-stage conversion records',
      },
    ];
  }, [applications]);

  const filteredApplications = useMemo(() => {
    const normalizedSearch = filters.search.trim().toLowerCase();
    return applications.filter((application) => {
      const matchesSearch =
        !normalizedSearch ||
        [
          application.studentId?.fullName,
          application.studentId?.name,
          application.universityName,
          application.courseName,
          application.country,
        ]
          .join(' ')
          .toLowerCase()
          .includes(normalizedSearch);

      const matchesStatus =
        filters.status === 'all' || String(application.status || '') === filters.status;

      return matchesSearch && matchesStatus;
    });
  }, [applications, filters.search, filters.status]);

  const handleWorkflowImport = async (apply = false) => {
    if (!workflowFile) return;

    setWorkflowSubmitting(true);
    setError('');

    try {
      const formData = new FormData();
      formData.append('file', workflowFile);
      formData.append('apply', apply ? 'true' : 'false');

      const response = await workflowImportAPI.importWorkbook(formData);
      setWorkflowPreview(response.data?.data || null);

      if (apply) {
        await loadApplications();
      }
    } catch (requestError) {
      setError(
        requestError?.response?.data?.message ||
          requestError?.message ||
          'Failed to process workflow import.'
      );
    } finally {
      setWorkflowSubmitting(false);
    }
  };

  return (
    <AppShell
      title="Applications"
      description="View and progress university applications from the deployed applicant workflow."
      actions={
        <button
          className="ds-button-secondary"
          onClick={loadApplications}
          type="button"
        >
          Refresh
        </button>
      }
    >
      {loading ? <LoadingState label="Loading applications..." /> : null}
      {!loading && error ? (
        <ErrorState message={error} onRetry={loadApplications} />
      ) : null}

      {!loading && !error ? (
        <div className="space-y-6">
          <SectionCard tone="muted">
            <SectionHeader
              eyebrow="Admissions Pulse"
              title="Application workflow visibility"
              description="Track where every applicant sits, then move them through the country-specific stage model without leaving the queue."
            />
            <InlineStats className="mt-6" items={applicationStats} />
          </SectionCard>

          <DataTableSurface>
            <SectionHeader
              eyebrow="Application Queue"
              title={`${filteredApplications.length} applications in the spreadsheet board`}
              description="Search, filter, and bulk-update application records from the deployed backend workflow."
            />

            <FilterToolbar className="mt-6">
              <label className="space-y-2">
                <span className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
                  Search
                </span>
                <input
                  className="ds-field"
                  onChange={(event) =>
                    setFilters((current) => ({ ...current, search: event.target.value }))
                  }
                  placeholder="Student, university, course, country"
                  value={filters.search}
                />
              </label>

              <label className="space-y-2">
                <span className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
                  Status
                </span>
                <select
                  className="ds-field"
                  onChange={(event) =>
                    setFilters((current) => ({ ...current, status: event.target.value }))
                  }
                  value={filters.status}
                >
                  <option value="all">All</option>
                  {DEFAULT_APPLICATION_STAGES.map((stage) => (
                    <option key={stage} value={stage}>
                      {stage.replace(/_/g, ' ')}
                    </option>
                  ))}
                </select>
              </label>
            </FilterToolbar>

            <div className="mt-6 rounded-[1.5rem] border border-slate-200 bg-slate-50/80 p-5">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
                    Workflow Import
                  </p>
                  <p className="mt-2 text-sm text-slate-600">
                    Upload CSV, XLSX, or ODS data to preview tenant-scoped workflow changes before applying them.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <input
                    accept=".csv,.xlsx,.xls,.ods"
                    className="text-sm text-slate-600"
                    onChange={(event) => setWorkflowFile(event.target.files?.[0] || null)}
                    type="file"
                  />
                  <button
                    className="ds-button-secondary"
                    disabled={workflowSubmitting || !workflowFile}
                    onClick={() => handleWorkflowImport(false)}
                    type="button"
                  >
                    {workflowSubmitting ? 'Processing...' : 'Preview import'}
                  </button>
                  <button
                    className="ds-button-primary"
                    disabled={workflowSubmitting || !workflowFile}
                    onClick={() => handleWorkflowImport(true)}
                    type="button"
                  >
                    Apply import
                  </button>
                </div>
              </div>

              {workflowPreview ? (
                <div className="mt-5 grid gap-4 lg:grid-cols-4">
                  {[
                    ['Rows', workflowPreview.totalRows || 0],
                    ['Applied', workflowPreview.appliedCount || 0],
                    ['Warnings', workflowPreview.warningCount || 0],
                    ['Errors', workflowPreview.errorCount || 0],
                  ].map(([label, value]) => (
                    <div key={label} className="rounded-[1.25rem] border border-slate-200 bg-white px-4 py-4">
                      <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">{label}</p>
                      <p className="mt-2 text-2xl font-semibold text-slate-950">{value}</p>
                    </div>
                  ))}
                </div>
              ) : null}
            </div>

            {filteredApplications.length === 0 ? (
              <div className="mt-6">
                <EmptyState
                  description="Applications created from the backend workflow will appear here."
                  title="No applications found"
                />
              </div>
            ) : (
              <div className="ds-table-wrap mt-6">
                <table className="ds-table min-w-[960px]">
                  <thead>
                    <tr>
                      <th>Student</th>
                      <th>University</th>
                      <th>Course</th>
                      <th>Country</th>
                      <th>Account</th>
                      <th>Status</th>
                      <th>Update</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredApplications.map((application) => (
                      <tr key={application._id}>
                        <td>
                          <div className="font-semibold text-slate-900">
                            {application.studentId?.fullName ||
                              application.studentId?.name ||
                              'Unknown student'}
                          </div>
                          <div className="text-sm text-slate-500">
                            {application.country || 'Country not set'}
                          </div>
                        </td>
                        <td className="text-sm text-slate-600">
                          {application.universityName || 'Not set'}
                        </td>
                        <td className="text-sm text-slate-600">
                          {application.courseName || 'Not set'}
                        </td>
                        <td className="text-sm text-slate-600">
                          {application.country || 'Not set'}
                        </td>
                        <td>
                          <div className="space-y-1">
                            <StatusPill tone={getAccountTone(application)}>
                              {getAccountLabel(application)}
                            </StatusPill>
                            {!application?.accountClearance?.isCleared ? (
                              <p className="max-w-[220px] text-xs text-amber-700">
                                Submission-style stages are blocked until finance clears the
                                account.
                              </p>
                            ) : (
                              <p className="text-xs text-emerald-700">
                                Ready for application progression.
                              </p>
                            )}
                          </div>
                        </td>
                        <td>
                          <StatusPill tone={application.status}>
                            {String(application.status || 'draft').replace(/_/g, ' ')}
                          </StatusPill>
                        </td>
                        <td>
                          <select
                            className="ds-field min-w-[220px] py-2.5"
                            onChange={(event) =>
                              updateStatus(application._id, event.target.value)
                            }
                            value={application.status}
                          >
                            {getStageOptions(application).map((stage) => (
                              <option key={stage.value} value={stage.value}>
                                {stage.label}
                              </option>
                            ))}
                          </select>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {workflowPreview?.results?.length ? (
              <div className="mt-6 rounded-[1.5rem] border border-slate-200 bg-white p-5">
                <SectionHeader
                  eyebrow="Import Preview"
                  title="Row-level validation"
                  description="Each preview row shows the matched applicant and whether the import is safe to apply."
                />

                <div className="ds-table-wrap mt-5">
                  <table className="ds-table min-w-[880px]">
                    <thead>
                      <tr>
                        <th>Row</th>
                        <th>Applicant</th>
                        <th>Next status</th>
                        <th>Warnings</th>
                        <th>Errors</th>
                      </tr>
                    </thead>
                    <tbody>
                      {workflowPreview.results.slice(0, 10).map((row) => (
                        <tr key={`${row.rowNumber}-${row.applicantId || 'preview'}`}>
                          <td>{row.rowNumber}</td>
                          <td className="text-sm text-slate-600">{row.applicantId || 'No match'}</td>
                          <td className="text-sm text-slate-600">{row.preview?.nextStatus || 'No change'}</td>
                          <td className="text-sm text-amber-700">
                            {row.warnings?.length ? row.warnings.join(', ') : 'None'}
                          </td>
                          <td className="text-sm text-rose-700">
                            {row.errors?.length ? row.errors.join(', ') : 'None'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : null}
          </DataTableSurface>
        </div>
      ) : null}
    </AppShell>
  );
}
