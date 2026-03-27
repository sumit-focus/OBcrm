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
} from '@/components/app/shared';
import { applicationAPI } from '@/services/api';

const SAVED_VIEWS_STORAGE_KEY = 'trust-education:application-lookup-views';
const DEFAULT_FILTERS = {
  search: '',
  status: '',
  country: '',
};

const mapApplicationRow = (application) => {
  const documents = Array.isArray(application.documents) ? application.documents : [];
  const pendingDocuments = documents.filter((item) => item.status === 'pending').length;
  const verifiedDocuments = documents.filter((item) => item.status === 'verified').length;
  const timeline = Array.isArray(application.timeline) ? application.timeline : [];
  const latestTimeline = timeline[timeline.length - 1] || null;

  return {
    _id: String(application._id || application.id || ''),
    studentName:
      application.studentId?.fullName || application.studentId?.name || 'Unknown student',
    studentEmail: application.studentId?.email || '',
    universityName: application.universityName || '',
    country: application.country || '',
    courseName: application.courseName || '',
    status: application.status || 'draft',
    stage: application.stage || application.status || 'draft',
    timelineCount: timeline.length,
    latestTimeline,
    branchId: application.branchId || null,
    assignedOfficer: application.assignedOfficer
      ? {
        _id: application.assignedOfficer._id,
        name: application.assignedOfficer.name,
        email: application.assignedOfficer.email,
        role: application.assignedOfficer.role,
      }
      : null,
    documentSummary: {
      total: documents.length,
      pending: pendingDocuments,
      verified: verifiedDocuments,
    },
    createdAt: application.createdAt,
    updatedAt: application.updatedAt,
  };
};

const toCsv = (rows = []) => {
  const header = [
    'Student',
    'Email',
    'University',
    'Country',
    'Course',
    'Status',
    'Assigned Officer',
    'Updated At',
  ];

  const records = rows.map((row) => [
    row.studentName,
    row.studentEmail,
    row.universityName,
    row.country,
    row.courseName,
    row.status,
    row.assignedOfficer?.name || '',
    row.updatedAt ? new Date(row.updatedAt).toISOString() : '',
  ]);

  return [header, ...records]
    .map((record) =>
      record
        .map((value) => `"${String(value ?? '').replace(/"/g, '""')}"`)
        .join(',')
    )
    .join('\n');
};

export default function TenantApplicationsLookupPage() {
  const [filters, setFilters] = useState(DEFAULT_FILTERS);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(50);
  const [rows, setRows] = useState([]);
  const [meta, setMeta] = useState({
    total: 0,
    currentPage: 1,
    totalPages: 1,
    availableStatuses: [],
    availableCountries: [],
  });
  const [savedViews, setSavedViews] = useState([]);
  const [viewName, setViewName] = useState('');
  const [selectedIds, setSelectedIds] = useState([]);
  const [bulkStatus, setBulkStatus] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [submittingId, setSubmittingId] = useState('');
  const [bulkUpdating, setBulkUpdating] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') {
      return;
    }

    try {
      const raw = window.localStorage.getItem(SAVED_VIEWS_STORAGE_KEY);
      setSavedViews(raw ? JSON.parse(raw) : []);
    } catch {
      setSavedViews([]);
    }
  }, []);

  const persistSavedViews = (nextViews) => {
    setSavedViews(nextViews);
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(SAVED_VIEWS_STORAGE_KEY, JSON.stringify(nextViews));
    }
  };

  const loadLookup = useCallback(async () => {
    setLoading(true);
    setError('');

    try {
      const response = await applicationAPI.list();
      const applications = Array.isArray(response.data?.data) ? response.data.data : [];
      const normalizedSearch = filters.search.trim().toLowerCase();
      const filteredRows = applications
        .map(mapApplicationRow)
        .filter((row) => {
          const matchesSearch =
            !normalizedSearch ||
            [
              row.studentName,
              row.studentEmail,
              row.universityName,
              row.country,
              row.courseName,
              row.assignedOfficer?.name,
              row.status,
            ]
              .filter(Boolean)
              .some((value) => String(value).toLowerCase().includes(normalizedSearch));
          const matchesStatus = !filters.status || row.status === filters.status;
          const matchesCountry = !filters.country || row.country === filters.country;
          return matchesSearch && matchesStatus && matchesCountry;
        });
      const start = (page - 1) * limit;
      const pagedRows = filteredRows.slice(start, start + limit);

      setRows(pagedRows);
      setMeta({
        total: filteredRows.length,
        currentPage: page,
        totalPages: Math.ceil(filteredRows.length / limit) || 1,
        availableStatuses: Array.from(
          new Set(
            applications
              .map((application) => application.status)
              .filter(Boolean)
          )
        ).sort(),
        availableCountries: Array.from(
          new Set(
            applications
              .map((application) => application.country)
              .filter(Boolean)
          )
        ).sort(),
      });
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

  const stats = useMemo(() => {
    const grouped = rows.reduce(
      (accumulator, row) => {
        accumulator.total += 1;
        accumulator.offerAndVisa += ['offer', 'offer_received', 'visa', 'visa_applied'].includes(
          row.status
        )
          ? 1
          : 0;
        accumulator.completed += ['completed', 'enrolled'].includes(row.status) ? 1 : 0;
        accumulator.pendingReview += ['draft', 'review', 'submitted', 'assessment'].includes(
          row.status
        )
          ? 1
          : 0;
        return accumulator;
      },
      { total: 0, pendingReview: 0, offerAndVisa: 0, completed: 0 }
    );

    return [
      {
        label: 'Loaded Rows',
        value: grouped.total,
        helper: `${meta.total || 0} total records in the scoped backend dataset`,
      },
      {
        label: 'Pending Review',
        value: grouped.pendingReview,
        helper: 'Draft, review, and submission-stage applications',
      },
      {
        label: 'Offer / Visa',
        value: grouped.offerAndVisa,
        helper: 'Late-stage application handling',
      },
      {
        label: 'Completed',
        value: grouped.completed,
        helper: 'Converted and closed application journeys',
      },
    ];
  }, [meta.total, rows]);

  const toggleSelected = (applicationId) => {
    setSelectedIds((current) =>
      current.includes(applicationId)
        ? current.filter((item) => item !== applicationId)
        : [...current, applicationId]
    );
  };

  const toggleAllSelected = () => {
    setSelectedIds((current) =>
      current.length === rows.length ? [] : rows.map((row) => row._id)
    );
  };

  const updateStatus = async (applicationId, status) => {
    setSubmittingId(applicationId);
    setError('');

    try {
      await applicationAPI.changeStage(
        applicationId,
        status,
        'Inline update from the application lookup console.'
      );
      await loadLookup();
    } catch (requestError) {
      setError(
        requestError?.response?.data?.message ||
          requestError?.message ||
          'Failed to update the application status.'
      );
    } finally {
      setSubmittingId('');
    }
  };

  const handleBulkUpdate = async () => {
    if (!bulkStatus || !selectedIds.length) {
      return;
    }

    setBulkUpdating(true);
    setError('');

    try {
      const results = await Promise.allSettled(
        selectedIds.map((applicationId) =>
          applicationAPI.changeStage(
            applicationId,
            bulkStatus,
            'Bulk update from the application lookup console.'
          )
        )
      );

      const failedCount = results.filter((result) => result.status === 'rejected').length;
      if (failedCount) {
        throw new Error(`${failedCount} application updates failed during the bulk action.`);
      }

      setBulkStatus('');
      await loadLookup();
    } catch (requestError) {
      setError(
        requestError?.response?.data?.message ||
          requestError?.message ||
          'Failed to apply the bulk action.'
      );
    } finally {
      setBulkUpdating(false);
    }
  };

  const handleExport = () => {
    if (!rows.length || typeof window === 'undefined') {
      return;
    }

    const blob = new Blob([toCsv(rows)], { type: 'text/csv;charset=utf-8;' });
    const url = window.URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'application-lookup.csv';
    anchor.click();
    window.URL.revokeObjectURL(url);
  };

  const handleSaveView = () => {
    const normalizedName = viewName.trim();
    if (!normalizedName) {
      return;
    }

    const nextViews = [
      ...savedViews.filter((view) => view.name !== normalizedName),
      { name: normalizedName, filters },
    ];
    persistSavedViews(nextViews);
    setViewName('');
  };

  const applySavedView = (view) => {
    setFilters({
      search: view.filters?.search || '',
      status: view.filters?.status || '',
      country: view.filters?.country || '',
    });
    setPage(1);
  };

  return (
    <AppShell
      title="Application Lookup"
      description="Spreadsheet-style admissions console backed by the real applicant workflow, with inline updates, saved views, export, and tenant-safe bulk actions."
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
          <SectionCard tone="muted">
            <SectionHeader
              eyebrow="Lookup Console"
              title="Admissions queue analysis"
              description="Use saved views, backend filters, inline updates, and bulk actions without leaving the tenant workspace."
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
            <div className="grid gap-3 xl:grid-cols-[minmax(0,1.2fr)_220px_220px_120px_auto]">
              <input
                className="ds-field"
                placeholder="Search student, university, course, country, or officer"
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
                    {String(status).replace(/_/g, ' ')}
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
                value={String(limit)}
                onChange={(event) => {
                  setLimit(Number(event.target.value || 50));
                  setPage(1);
                }}
              >
                {[25, 50, 100].map((size) => (
                  <option key={size} value={size}>
                    {size} rows
                  </option>
                ))}
              </select>
              <button type="button" onClick={loadLookup} className="ds-button-secondary">
                Refresh
              </button>
            </div>

            {savedViews.length ? (
              <div className="mt-4 flex flex-wrap gap-2">
                {savedViews.map((view) => (
                  <button
                    key={view.name}
                    type="button"
                    onClick={() => applySavedView(view)}
                    className="ds-chip"
                  >
                    {view.name}
                  </button>
                ))}
              </div>
            ) : null}
          </FilterToolbar>

          <DataTableSurface>
            <SectionHeader
              eyebrow="Live Data Grid"
              title={`${meta.total || 0} applications matched`}
              description="Every row below is coming from the live applicant API with tenant and branch scoping applied server-side."
              actions={
                <div className="flex flex-wrap gap-2">
                  <select
                    className="ds-field min-w-[220px]"
                    value={bulkStatus}
                    onChange={(event) => setBulkStatus(event.target.value)}
                  >
                    <option value="">Bulk status action</option>
                    {meta.availableStatuses.map((status) => (
                      <option key={status} value={status}>
                        {String(status).replace(/_/g, ' ')}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={handleBulkUpdate}
                    disabled={!bulkStatus || !selectedIds.length || bulkUpdating}
                    className="ds-button-primary"
                  >
                    {bulkUpdating ? 'Updating...' : `Apply to ${selectedIds.length || 0}`}
                  </button>
                </div>
              }
            />

            {!rows.length ? (
              <div className="mt-6">
                <EmptyState
                  title="No applications matched this view"
                  description="Adjust the filters or create applications from the applicant workflow to populate the console."
                />
              </div>
            ) : (
              <div className="ds-table-wrap mt-6">
                <table className="ds-table min-w-[1280px]">
                  <thead>
                    <tr>
                      <th>
                        <input
                          type="checkbox"
                          checked={rows.length > 0 && selectedIds.length === rows.length}
                          onChange={toggleAllSelected}
                        />
                      </th>
                      <th>Student</th>
                      <th>University</th>
                      <th>Course</th>
                      <th>Status</th>
                      <th>Documents</th>
                      <th>Officer</th>
                      <th>Timeline</th>
                      <th>Updated</th>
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
                          <div className="font-semibold text-slate-900">{row.studentName}</div>
                          <div className="text-sm text-slate-500">
                            {row.studentEmail || 'Email not available'}
                          </div>
                          <div className="mt-2">
                            <StatusPill tone="pending">{row.country || 'Country not set'}</StatusPill>
                          </div>
                        </td>
                        <td className="text-sm text-slate-600">{row.universityName || 'Not set'}</td>
                        <td className="text-sm text-slate-600">{row.courseName || 'Not set'}</td>
                        <td>
                          <div className="space-y-2">
                            <StatusPill tone={row.status}>
                              {String(row.status || 'draft').replace(/_/g, ' ')}
                            </StatusPill>
                            <select
                              className="ds-field min-w-[180px] py-2.5"
                              value={row.status}
                              onChange={(event) => updateStatus(row._id, event.target.value)}
                              disabled={submittingId === row._id}
                            >
                              {meta.availableStatuses.map((status) => (
                                <option key={status} value={status}>
                                  {String(status).replace(/_/g, ' ')}
                                </option>
                              ))}
                            </select>
                          </div>
                        </td>
                        <td>
                          <div className="space-y-1 text-sm text-slate-600">
                            <p>{row.documentSummary?.verified || 0} verified</p>
                            <p>{row.documentSummary?.pending || 0} pending</p>
                            <p>{row.documentSummary?.total || 0} total</p>
                          </div>
                        </td>
                        <td>
                          <div className="font-medium text-slate-900">
                            {row.assignedOfficer?.name || 'Unassigned'}
                          </div>
                          <div className="text-sm text-slate-500">
                            {row.assignedOfficer?.email || 'No officer email'}
                          </div>
                        </td>
                        <td>
                          <div className="space-y-1 text-sm text-slate-600">
                            <p>{row.timelineCount || 0} stage events</p>
                            <p>
                              {row.latestTimeline?.label ||
                                String(row.latestTimeline?.stage || row.status || 'draft').replace(
                                  /_/g,
                                  ' '
                                )}
                            </p>
                          </div>
                        </td>
                        <td className="text-sm text-slate-600">
                          {formatDateTime(row.updatedAt || row.createdAt)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-slate-500">
                Page {meta.currentPage || 1} of {meta.totalPages || 1}
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setPage((current) => Math.max(current - 1, 1))}
                  disabled={(meta.currentPage || 1) <= 1}
                  className="ds-button-secondary"
                >
                  Previous
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setPage((current) =>
                      Math.min(current + 1, meta.totalPages || current + 1)
                    )
                  }
                  disabled={(meta.currentPage || 1) >= (meta.totalPages || 1)}
                  className="ds-button-secondary"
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
