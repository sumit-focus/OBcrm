'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Clock3,
  FileSpreadsheet,
  Layers3,
  RefreshCcw,
  Search,
  ShieldCheck,
} from 'lucide-react';
import AppShell from '@/components/app/app-shell';
import {
  DataTableSurface,
  FilterToolbar,
  InlineStats,
  SectionCard,
  SectionHeader,
} from '@/components/app/design-system';
import { EmptyState, ErrorState, StatusPill } from '@/components/app/shared';
import { applicationAPI, workflowImportAPI } from '@/services/api';

const DEFAULT_APPLICATION_STAGES = [
  'draft',
  'submitted',
  'offer_received',
  'visa_applied',
  'enrolled',
  'rejected',
];

const formatLabel = (value) =>
  String(value || '')
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (character) => character.toUpperCase());

const getStageOptions = (application) => {
  const workflowStages = Array.isArray(application?.countryWorkflowId?.applicationStages)
    ? application.countryWorkflowId.applicationStages
    : [];

  if (!workflowStages.length) {
    return DEFAULT_APPLICATION_STAGES.map((stage) => ({
      value: stage,
      label: formatLabel(stage),
    }));
  }

  return workflowStages.map((stage) => ({
    value: stage?.key || stage?.value || '',
    label: stage?.label || formatLabel(stage?.key || stage?.value || ''),
  }));
};

const getAccountTone = (application) =>
  application?.accountClearance?.isCleared ? 'completed' : 'pending';

const getAccountLabel = (application) => {
  if (application?.accountClearance?.isCleared) {
    return 'cleared';
  }

  return String(application?.applicationFee?.status || 'pending').replace(/_/g, ' ');
};

const getStatusTone = (status) => {
  const normalized = String(status || 'draft').toLowerCase();

  if (['enrolled', 'final_offer'].includes(normalized)) {
    return 'completed';
  }

  if (['offer_received', 'conditional_offer', 'submitted', 'assessment'].includes(normalized)) {
    return 'due_today';
  }

  if (['rejected', 'lost', 'cancelled'].includes(normalized)) {
    return 'overdue';
  }

  return normalized;
};

function ApplicationsBoardSkeleton() {
  return (
    <div className="space-y-6 animate-pulse">
      <SectionCard tone="muted">
        <div className="h-5 w-36 rounded-full bg-slate-200" />
        <div className="mt-4 h-10 w-72 rounded-2xl bg-slate-200" />
        <div className="mt-3 h-4 w-full max-w-3xl rounded-full bg-slate-100" />
        <div className="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, index) => (
            <div key={index} className="rounded-[1.5rem] border border-slate-200 bg-white px-5 py-5">
              <div className="h-3 w-24 rounded-full bg-slate-200" />
              <div className="mt-3 h-8 w-20 rounded-2xl bg-slate-200" />
              <div className="mt-3 h-3 w-full rounded-full bg-slate-100" />
            </div>
          ))}
        </div>
      </SectionCard>

      <DataTableSurface>
        <div className="h-5 w-44 rounded-full bg-slate-200" />
        <div className="mt-4 h-10 w-80 rounded-2xl bg-slate-200" />
        <div className="mt-6 grid gap-4 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, index) => (
            <div key={index} className="rounded-[1.5rem] border border-slate-200 bg-white p-5">
              <div className="h-4 w-24 rounded-full bg-slate-200" />
              <div className="mt-4 h-6 w-44 rounded-2xl bg-slate-200" />
              <div className="mt-3 h-3 w-full rounded-full bg-slate-100" />
              <div className="mt-2 h-3 w-3/4 rounded-full bg-slate-100" />
            </div>
          ))}
        </div>
      </DataTableSurface>
    </div>
  );
}

function ApplicationMobileCard({
  application,
  onStageChange,
  onToggleFinalChoice,
  finalChoiceUpdatingId,
}) {
  return (
    <article className="rounded-[1.5rem] border border-slate-200 bg-white p-5 shadow-[0_20px_50px_rgba(15,23,42,0.05)]">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-base font-semibold text-slate-950">
            {application.studentId?.fullName || application.studentId?.name || 'Unknown student'}
          </p>
          <p className="mt-1 text-sm text-slate-500">
            {application.universityName || 'University not set'}
          </p>
        </div>
        <StatusPill tone={getStatusTone(application.status)}>
          {formatLabel(application.status || 'draft')}
        </StatusPill>
      </div>

      {application.isFinalChoice ? (
        <div className="mt-3">
          <StatusPill tone="completed">Final selected course</StatusPill>
        </div>
      ) : null}

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <div className="rounded-[1.1rem] bg-slate-50 px-4 py-3">
          <p className="text-[0.68rem] font-semibold uppercase tracking-[0.2em] text-slate-500">
            Course
          </p>
          <p className="mt-2 text-sm font-medium text-slate-900">
            {application.courseName || 'Not set'}
          </p>
        </div>
        <div className="rounded-[1.1rem] bg-slate-50 px-4 py-3">
          <p className="text-[0.68rem] font-semibold uppercase tracking-[0.2em] text-slate-500">
            Country
          </p>
          <p className="mt-2 text-sm font-medium text-slate-900">
            {application.country || 'Not set'}
          </p>
        </div>
      </div>

      <div className="mt-4 rounded-[1.15rem] border border-slate-200 bg-slate-50/70 px-4 py-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-[0.68rem] font-semibold uppercase tracking-[0.2em] text-slate-500">
              Account Clearance
            </p>
            <p className="mt-2 text-sm text-slate-600">
              Finance gate stays active until the account is marked as cleared.
            </p>
          </div>
          <StatusPill tone={getAccountTone(application)}>{getAccountLabel(application)}</StatusPill>
        </div>
      </div>

      <label className="mt-4 block space-y-2">
        <span className="text-[0.68rem] font-semibold uppercase tracking-[0.2em] text-slate-500">
          Update stage
        </span>
        <select
          className="ds-field w-full py-3"
          onChange={(event) => onStageChange(application._id, event.target.value)}
          value={application.status}
        >
          {getStageOptions(application).map((stage) => (
            <option key={stage.value} value={stage.value}>
              {stage.label}
            </option>
          ))}
        </select>
      </label>

      <button
        className={`mt-4 w-full rounded-[1.1rem] border px-4 py-3 text-sm font-semibold transition ${
          application.isFinalChoice
            ? 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
            : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300'
        }`}
        disabled={finalChoiceUpdatingId === application._id}
        onClick={() => onToggleFinalChoice(application._id, !application.isFinalChoice)}
        type="button"
      >
        {finalChoiceUpdatingId === application._id
          ? 'Updating final course...'
          : application.isFinalChoice
          ? 'Clear final course'
          : 'Set as final course'}
      </button>
    </article>
  );
}

export default function ApplicationsPage() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [applications, setApplications] = useState([]);
  const [filters, setFilters] = useState({ search: '', status: 'all' });
  const [workflowFile, setWorkflowFile] = useState(null);
  const [workflowPreview, setWorkflowPreview] = useState(null);
  const [workflowSubmitting, setWorkflowSubmitting] = useState(false);
  const [stageUpdatingId, setStageUpdatingId] = useState('');
  const [finalChoiceUpdatingId, setFinalChoiceUpdatingId] = useState('');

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
    setStageUpdatingId(applicationId);
    setError('');

    try {
      await applicationAPI.changeStage(applicationId, status);
      await loadApplications();
    } catch (requestError) {
      setError(
        requestError?.response?.data?.message ||
          requestError?.message ||
          'Failed to update application status.'
      );
    } finally {
      setStageUpdatingId('');
    }
  };

  const toggleFinalChoice = async (applicationId, isFinalChoice) => {
    setFinalChoiceUpdatingId(applicationId);
    setError('');

    try {
      await applicationAPI.setFinalChoice(applicationId, isFinalChoice);
      await loadApplications();
    } catch (requestError) {
      setError(
        requestError?.response?.data?.message ||
          requestError?.message ||
          'Failed to update final course selection.'
      );
    } finally {
      setFinalChoiceUpdatingId('');
    }
  };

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
          application.status,
        ]
          .join(' ')
          .toLowerCase()
          .includes(normalizedSearch);

      const matchesStatus =
        filters.status === 'all' || String(application.status || '') === filters.status;

      return matchesSearch && matchesStatus;
    });
  }, [applications, filters.search, filters.status]);

  const applicationStats = useMemo(() => {
    const grouped = applications.reduce(
      (accumulator, application) => {
        const statusKey = application.status || 'draft';
        accumulator.total += 1;
        accumulator.byStatus[statusKey] = (accumulator.byStatus[statusKey] || 0) + 1;
        accumulator.financeCleared += application?.accountClearance?.isCleared ? 1 : 0;
        accumulator.financeBlocked += application?.accountClearance?.isCleared ? 0 : 1;
        return accumulator;
      },
      { total: 0, byStatus: {}, financeCleared: 0, financeBlocked: 0 }
    );

    return [
      {
        label: 'Total Applications',
        value: grouped.total,
        helper: 'Records in the current admissions workspace',
      },
      {
        label: 'Submitted / Review',
        value:
          (grouped.byStatus.submitted || 0) +
          (grouped.byStatus.assessment || 0) +
          (grouped.byStatus.review || 0),
        helper: 'Applications actively moving through review',
      },
      {
        label: 'Offer / Visa',
        value:
          (grouped.byStatus.offer_received || 0) +
          (grouped.byStatus.conditional_offer || 0) +
          (grouped.byStatus.visa_applied || 0),
        helper: 'Offer handling and visa progression',
      },
      {
        label: 'Finance Cleared',
        value: grouped.financeCleared,
        helper: `${grouped.financeBlocked} still blocked by account status`,
      },
    ];
  }, [applications]);

  const stageInsights = useMemo(
    () =>
      [
        {
          label: 'Needs finance clearance',
          value: filteredApplications.filter((application) => !application?.accountClearance?.isCleared)
            .length,
          helper: 'These records cannot advance into gated stages yet.',
          tone: 'pending',
          icon: ShieldCheck,
        },
        {
          label: 'Offers in play',
          value: filteredApplications.filter((application) =>
            ['offer_received', 'conditional_offer', 'final_offer'].includes(
              String(application.status || '')
            )
          ).length,
          helper: 'High-intent applications waiting for the next operation.',
          tone: 'due_today',
          icon: Layers3,
        },
        {
          label: 'Spreadsheet import ready',
          value: workflowPreview?.totalRows || 0,
          helper: workflowPreview
            ? `${workflowPreview.errorCount || 0} rows need correction before apply.`
            : 'Upload CSV, XLSX, XLS, or ODS for safe preview-first updates.',
          tone: 'draft',
          icon: FileSpreadsheet,
        },
      ],
    [filteredApplications, workflowPreview]
  );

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
      description="A cleaner operational board for admissions, finance gates, and spreadsheet-driven stage movement."
      actions={
        <button className="ds-button-secondary inline-flex items-center gap-2" onClick={loadApplications} type="button">
          <RefreshCcw className="h-4 w-4" />
          Refresh
        </button>
      }
    >
      {loading ? <ApplicationsBoardSkeleton /> : null}
      {!loading && error ? <ErrorState message={error} onRetry={loadApplications} /> : null}

      {!loading && !error ? (
        <div className="space-y-6">
          <SectionCard tone="muted">
            <SectionHeader
              eyebrow="Admissions Pulse"
              title="Application workflow visibility"
              description="Search, filter, update, and bulk-preview stage changes from a calmer application board that keeps finance clearance and progression status obvious."
            />
            <InlineStats className="mt-6" items={applicationStats} />
          </SectionCard>

          <div className="grid gap-4 xl:grid-cols-[1.05fr_0.95fr]">
            <SectionCard>
              <SectionHeader
                eyebrow="Stage Snapshot"
                title="Operational pressure points"
                description="These tiles help the application team see where workflow effort is concentrated right now."
              />
              <div className="mt-6 grid gap-4 md:grid-cols-3">
                {stageInsights.map((item) => (
                  <div
                    key={item.label}
                    className="rounded-[1.4rem] border border-slate-200 bg-[linear-gradient(180deg,rgba(255,255,255,0.98)_0%,rgba(248,250,252,0.9)_100%)] px-5 py-5 shadow-[0_18px_40px_rgba(15,23,42,0.05)]"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-slate-950 text-white">
                        <item.icon className="h-4 w-4" />
                      </div>
                      <StatusPill tone={item.tone}>{item.value}</StatusPill>
                    </div>
                    <p className="mt-4 text-sm font-semibold text-slate-900">{item.label}</p>
                    <p className="mt-2 text-sm leading-6 text-slate-500">{item.helper}</p>
                  </div>
                ))}
              </div>
            </SectionCard>

            <SectionCard>
              <SectionHeader
                eyebrow="Workflow Import"
                title="Preview first, apply second"
                description="Bulk updates stay tenant-scoped and visible before they touch live application records."
              />

              <div className="mt-6 rounded-[1.55rem] border border-dashed border-slate-300 bg-slate-50/90 p-5">
                <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                  <div className="max-w-xl">
                    <p className="text-sm font-semibold text-slate-950">
                      Upload CSV, XLSX, XLS, or ODS
                    </p>
                    <p className="mt-2 text-sm leading-6 text-slate-500">
                      Preview warnings and errors first. Apply only when the row-level validation looks safe.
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
                  <div className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                    {[
                      ['Rows', workflowPreview.totalRows || 0],
                      ['Applied', workflowPreview.appliedCount || 0],
                      ['Warnings', workflowPreview.warningCount || 0],
                      ['Errors', workflowPreview.errorCount || 0],
                    ].map(([label, value]) => (
                      <div
                        key={label}
                        className="rounded-[1.25rem] border border-slate-200 bg-white px-4 py-4"
                      >
                        <p className="text-[0.68rem] font-semibold uppercase tracking-[0.2em] text-slate-500">
                          {label}
                        </p>
                        <p className="mt-2 text-2xl font-semibold text-slate-950">{value}</p>
                      </div>
                    ))}
                  </div>
                ) : null}
              </div>
            </SectionCard>
          </div>

          <DataTableSurface>
            <SectionHeader
              eyebrow="Application Queue"
              title={`${filteredApplications.length} applications in the board`}
              description="The board stays readable on mobile with stacked cards and becomes a spreadsheet-style table on larger screens."
            />

            <FilterToolbar className="mt-6">
              <label className="space-y-2">
                <span className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
                  Search
                </span>
                <div className="relative">
                  <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    className="ds-field pl-11"
                    onChange={(event) =>
                      setFilters((current) => ({ ...current, search: event.target.value }))
                    }
                    placeholder="Student, university, course, country, stage"
                    value={filters.search}
                  />
                </div>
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
                  {Array.from(
                    new Set(
                      applications
                        .map((application) => String(application.status || '').trim())
                        .filter(Boolean)
                    )
                  )
                    .sort()
                    .map((stage) => (
                      <option key={stage} value={stage}>
                        {formatLabel(stage)}
                      </option>
                    ))}
                </select>
              </label>
            </FilterToolbar>

            {filteredApplications.length === 0 ? (
              <div className="mt-6">
                <EmptyState
                  title="No applications found"
                  description="Applications created from the backend workflow will appear here. Filters and imports stay ready when the queue is empty."
                  icon={Clock3}
                />
              </div>
            ) : (
              <>
                <div className="mt-6 grid gap-4 lg:hidden">
                  {filteredApplications.map((application) => (
                    <ApplicationMobileCard
                      key={application._id}
                      application={application}
                      finalChoiceUpdatingId={finalChoiceUpdatingId}
                      onStageChange={updateStatus}
                      onToggleFinalChoice={toggleFinalChoice}
                    />
                  ))}
                </div>

                <div className="ds-table-wrap mt-6 hidden lg:block">
                  <table className="ds-table min-w-[1080px]">
                    <thead>
                      <tr>
                        <th>Student</th>
                        <th>University</th>
                        <th>Course</th>
                        <th>Country</th>
                        <th>Account</th>
                        <th>Status</th>
                        <th>Final Course</th>
                        <th>Update</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredApplications.map((application) => (
                        <tr
                          key={application._id}
                          className={stageUpdatingId === application._id ? 'opacity-70' : ''}
                        >
                          <td>
                            <div className="font-semibold text-slate-900">
                              {application.studentId?.fullName ||
                                application.studentId?.name ||
                                'Unknown student'}
                            </div>
                            <div className="mt-1 text-sm text-slate-500">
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
                            <div className="space-y-2">
                              <StatusPill tone={getAccountTone(application)}>
                                {getAccountLabel(application)}
                              </StatusPill>
                              {!application?.accountClearance?.isCleared ? (
                                <p className="max-w-[260px] text-xs leading-5 text-amber-700">
                                  Submission-style stages are blocked until finance clears the account.
                                </p>
                              ) : (
                                <p className="text-xs leading-5 text-emerald-700">
                                  Ready for application progression.
                                </p>
                              )}
                            </div>
                          </td>
                          <td>
                            <StatusPill tone={getStatusTone(application.status)}>
                              {formatLabel(application.status || 'draft')}
                            </StatusPill>
                          </td>
                          <td>
                            <button
                              className={`rounded-2xl border px-3 py-2 text-sm font-semibold transition ${
                                application.isFinalChoice
                                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                                  : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300'
                              }`}
                              disabled={finalChoiceUpdatingId === application._id}
                              onClick={() =>
                                toggleFinalChoice(application._id, !application.isFinalChoice)
                              }
                              type="button"
                            >
                              {finalChoiceUpdatingId === application._id
                                ? 'Saving...'
                                : application.isFinalChoice
                                ? 'Final course'
                                : 'Set final'}
                            </button>
                          </td>
                          <td>
                            <select
                              className="ds-field min-w-[240px] py-2.5"
                              disabled={stageUpdatingId === application._id}
                              onChange={(event) => updateStatus(application._id, event.target.value)}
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
              </>
            )}

            {workflowPreview?.results?.length ? (
              <div className="mt-6 rounded-[1.5rem] border border-slate-200 bg-white p-5">
                <SectionHeader
                  eyebrow="Import Preview"
                  title="Row-level validation"
                  description="Each preview row shows the matched applicant and whether the import is safe to apply."
                />

                <div className="mt-5 grid gap-4 lg:hidden">
                  {workflowPreview.results.slice(0, 10).map((row) => (
                    <article
                      key={`${row.rowNumber}-${row.applicantId || 'preview'}`}
                      className="rounded-[1.25rem] border border-slate-200 bg-slate-50/80 p-4"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <p className="text-sm font-semibold text-slate-900">Row {row.rowNumber}</p>
                        <StatusPill tone={row.errors?.length ? 'overdue' : row.warnings?.length ? 'pending' : 'completed'}>
                          {row.errors?.length ? 'Errors' : row.warnings?.length ? 'Warnings' : 'Ready'}
                        </StatusPill>
                      </div>
                      <div className="mt-3 space-y-2 text-sm text-slate-600">
                        <p><span className="font-semibold text-slate-900">Applicant:</span> {row.applicantId || 'No match'}</p>
                        <p><span className="font-semibold text-slate-900">Next status:</span> {row.preview?.nextStatus || 'No change'}</p>
                        <p><span className="font-semibold text-slate-900">Warnings:</span> {row.warnings?.length ? row.warnings.join(', ') : 'None'}</p>
                        <p><span className="font-semibold text-slate-900">Errors:</span> {row.errors?.length ? row.errors.join(', ') : 'None'}</p>
                      </div>
                    </article>
                  ))}
                </div>

                <div className="ds-table-wrap mt-5 hidden lg:block">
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
