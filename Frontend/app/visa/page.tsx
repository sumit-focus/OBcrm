// @ts-nocheck
'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import AppShell from '@/components/app/app-shell';
import {
  EmptyState,
  ErrorState,
  LoadingState,
  RequireRole,
  StatusPill,
  formatCurrency,
  formatDate,
  formatDateTime,
} from '@/components/app/shared';
import { visaAPI } from '@/services/api';

const VISA_STAGE_OPTIONS = [
  'not_started',
  'checklist_generated',
  'documents_collecting',
  'documents_ready',
  'financial_review',
  'forms_completed',
  'appointment_booked',
  'biometrics_scheduled',
  'biometrics_done',
  'interview_scheduled',
  'interview_done',
  'submitted',
  'under_processing',
  'additional_docs_requested',
  'decision_pending',
  'pre_departure_ready',
  'closed',
];

const formatLabel = (value = '') =>
  String(value || '')
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (character) => character.toUpperCase());

const getNextAction = (application) => {
  if (!application) {
    return 'Select a visa case to inspect the next action.';
  }

  if (!application.payment?.visaFeePaid && Number(application.payment?.visaFeeAmount || 0) > 0) {
    return 'Collect or confirm visa fee before advancing.';
  }

  const checklistItems = application.generatedChecklist || [];
  const pendingChecklist = checklistItems.find((item) =>
    ['pending', 'rejected'].includes(String(item.status || '').toLowerCase())
  );
  if (pendingChecklist) {
    return `Resolve checklist item: ${pendingChecklist.documentName}.`;
  }

  if (application.currentStage === 'additional_docs_requested') {
    return 'Collect the requested additional documents and move the file back into review.';
  }

  if (application.currentStage === 'submitted') {
    return 'Monitor embassy processing updates and log new signals to the timeline.';
  }

  if (application.currentStage === 'approved') {
    return 'Prepare pre-departure handoff and final client communication.';
  }

  if (application.currentStage === 'rejected') {
    return 'Capture the refusal reason and decide whether a reopen or appeal path is appropriate.';
  }

  return 'Advance the case when checklist, payment, and financial readiness are in place.';
};

export default function VisaPage() {
  const [loading, setLoading] = useState(true);
  const [detailLoading, setDetailLoading] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const [error, setError] = useState('');
  const [applications, setApplications] = useState([]);
  const [dashboard, setDashboard] = useState(null);
  const [selectedVisaId, setSelectedVisaId] = useState('');
  const [selectedVisa, setSelectedVisa] = useState(null);
  const [stageDraft, setStageDraft] = useState('');
  const [stageNotes, setStageNotes] = useState('');

  const loadVisaCase = useCallback(async (visaId, { silent = false } = {}) => {
    if (!visaId) {
      setSelectedVisaId('');
      setSelectedVisa(null);
      setStageDraft('');
      setStageNotes('');
      return;
    }

    if (!silent) {
      setDetailLoading(true);
    }

    try {
      const response = await visaAPI.getById(visaId);
      const visa = response.data?.data?.visa || null;
      setSelectedVisaId(visaId);
      setSelectedVisa(visa);
      setStageDraft(visa?.currentStage || '');
    } catch (requestError) {
      setError(
        requestError?.response?.data?.message ||
          requestError?.message ||
          'Failed to load visa case details.'
      );
    } finally {
      if (!silent) {
        setDetailLoading(false);
      }
    }
  }, []);

  const loadApplications = useCallback(async () => {
    setLoading(true);
    setError('');

    try {
      const [applicationsResponse, dashboardResponse] = await Promise.all([
        visaAPI.getVisaApplications({ page: 1, limit: 50 }),
        visaAPI.getDashboard(),
      ]);

      const nextApplications = applicationsResponse.data?.data?.applications || [];
      setApplications(nextApplications);
      setDashboard(dashboardResponse.data?.data || null);

      const preferredVisaId =
        nextApplications.find((application) => application._id === selectedVisaId)?._id ||
        nextApplications[0]?._id ||
        '';

      if (preferredVisaId) {
        await loadVisaCase(preferredVisaId, { silent: true });
      } else {
        setSelectedVisa(null);
        setSelectedVisaId('');
      }
    } catch (requestError) {
      setError(
        requestError?.response?.data?.message ||
          requestError?.message ||
          'Failed to load visa applications.'
      );
    } finally {
      setLoading(false);
    }
  }, [loadVisaCase, selectedVisaId]);

  useEffect(() => {
    loadApplications();
  }, [loadApplications]);

  const stats = useMemo(
    () => [
      {
        label: 'Total Cases',
        value: dashboard?.totalApplications ?? applications.length,
      },
      {
        label: 'Approved',
        value: dashboard?.approvedCount ?? applications.filter((item) => item.currentStage === 'approved').length,
      },
      {
        label: 'Rejected',
        value: dashboard?.rejectedCount ?? applications.filter((item) => item.currentStage === 'rejected').length,
      },
      {
        label: 'Approval Rate',
        value: `${dashboard?.approvalRate ?? 0}%`,
      },
    ],
    [applications, dashboard]
  );

  const exportVisaFile = async (id, kind) => {
    if (!id) return;
    try {
      const response = kind === 'excel'
        ? await visaAPI.exportExcel(id)
        : await visaAPI.exportPDF(id);
      const blob = new Blob([response.data], {
        type:
          kind === 'excel'
            ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
            : 'application/pdf',
      });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `visa-application-${id}.${kind === 'excel' ? 'xlsx' : 'pdf'}`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (requestError) {
      setError(requestError?.response?.data?.message || requestError?.message || 'Failed to export visa application.');
    }
  };

  const updateStage = async () => {
    if (!selectedVisaId || !stageDraft) {
      return;
    }

    setActionLoading(true);
    setError('');

    try {
      await visaAPI.updateStage(selectedVisaId, {
        stage: stageDraft,
        notes: stageNotes,
      });
      setStageNotes('');
      await loadApplications();
    } catch (requestError) {
      setError(
        requestError?.response?.data?.message ||
          requestError?.message ||
          'Failed to update visa stage.'
      );
    } finally {
      setActionLoading(false);
    }
  };

  const requestAdditionalDocs = async () => {
    if (!selectedVisaId || !stageNotes.trim()) {
      setError('Add a note describing the requested documents before sending the request.');
      return;
    }

    setActionLoading(true);
    setError('');

    try {
      await visaAPI.requestAdditionalDocs(selectedVisaId, {
        reason: stageNotes,
      });
      setStageNotes('');
      await loadApplications();
    } catch (requestError) {
      setError(
        requestError?.response?.data?.message ||
          requestError?.message ||
          'Failed to request additional documents.'
      );
    } finally {
      setActionLoading(false);
    }
  };

  return (
    <RequireRole
      roles={['visa_officer', 'admin', 'tenant_admin', 'head_office_admin', 'manager', 'branch_manager']}
      permission={{ module: 'visa', action: 'view' }}
      fallbackHref="/tenant/dashboard"
    >
    <AppShell
      title="Visa Operations"
      description="A role-ready workspace for visa teams with stage control, fee readiness, checklist visibility, and operational notes in one place."
      actions={
        <button
          className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
          onClick={loadApplications}
          type="button"
        >
          Refresh
        </button>
      }
    >
      {loading ? <LoadingState label="Loading visa operations..." /> : null}
      {!loading && error ? <ErrorState message={error} onRetry={loadApplications} /> : null}

      {!loading && !error ? (
        <div className="space-y-6">
          <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            {stats.map((item) => (
              <div
                className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm"
                key={item.label}
              >
                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
                  {item.label}
                </p>
                <p className="mt-3 text-2xl font-semibold text-slate-900">{item.value}</p>
              </div>
            ))}
          </section>

          <div className="grid gap-6 xl:grid-cols-[1.15fr_0.85fr]">
            <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
              {applications.length === 0 ? (
                <EmptyState
                  description="Visa applications created through the backend workflow will show up here."
                  title="No visa applications found"
                />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[1220px] text-left">
                    <thead className="border-b border-slate-200 text-xs uppercase tracking-[0.2em] text-slate-500">
                      <tr>
                        <th className="pb-3">Visa ID</th>
                        <th className="pb-3">Student</th>
                        <th className="pb-3">Destination</th>
                        <th className="pb-3">Stage</th>
                        <th className="pb-3">Risk</th>
                        <th className="pb-3">Fee Readiness</th>
                        <th className="pb-3">Next Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {applications.map((application) => (
                        <tr
                          className={`cursor-pointer transition hover:bg-slate-50 ${
                            selectedVisaId === application._id ? 'bg-slate-50' : ''
                          }`}
                          key={application._id}
                          onClick={() => loadVisaCase(application._id)}
                        >
                          <td className="py-4 font-semibold text-slate-900">{application.visaId}</td>
                          <td className="py-4 text-sm text-slate-600">
                            {application.student?.name ||
                              `${application.lead?.firstName || ''} ${application.lead?.lastName || ''}`.trim() ||
                              'Unlinked'}
                          </td>
                          <td className="py-4 text-sm text-slate-600">
                            {application.flagEmoji ? `${application.flagEmoji} ` : ''}
                            {application.destinationCountry}
                          </td>
                          <td className="py-4">
                            <StatusPill tone={application.currentStage}>
                              {formatLabel(application.currentStage)}
                            </StatusPill>
                          </td>
                          <td className="py-4">
                            {application.riskAssessment?.riskCategory ? (
                              <StatusPill tone={application.riskAssessment.riskCategory}>
                                {application.riskAssessment.riskCategory}
                              </StatusPill>
                            ) : (
                              <span className="text-sm text-slate-500">Not assessed</span>
                            )}
                          </td>
                          <td className="py-4 text-sm text-slate-600">
                            {application.payment?.visaFeePaid
                              ? `Paid ${formatCurrency(
                                  application.payment?.visaFeeAmount || 0,
                                  application.payment?.visaFeeCurrency || 'USD'
                                )}`
                              : `Pending ${formatCurrency(
                                  application.payment?.visaFeeAmount || 0,
                                  application.payment?.visaFeeCurrency || 'USD'
                                )}`}
                          </td>
                          <td className="py-4 text-sm text-slate-600">
                            {getNextAction(application)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
              {detailLoading ? <LoadingState label="Loading visa case details..." /> : null}
              {!detailLoading && !selectedVisa ? (
                <EmptyState
                  description="Choose a visa case from the table to inspect readiness, timeline, and update controls."
                  title="No case selected"
                />
              ) : null}

              {!detailLoading && selectedVisa ? (
                <div className="space-y-6">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
                        Visa Case
                      </p>
                      <h3 className="mt-2 text-2xl font-semibold text-slate-900">
                        {selectedVisa.visaId}
                      </h3>
                      <p className="mt-1 text-sm text-slate-500">
                        {selectedVisa.destinationCountry} / {selectedVisa.universityName || 'University not set'} / {selectedVisa.courseName || 'Course not set'}
                      </p>
                    </div>
                    <div className="flex shrink-0 gap-2">
                      <button
                        type="button"
                        className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                        onClick={() => exportVisaFile(selectedVisaId, 'pdf')}
                      >
                        Export PDF
                      </button>
                      <button
                        type="button"
                        className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                        onClick={() => exportVisaFile(selectedVisaId, 'excel')}
                      >
                        Export Excel
                      </button>
                    </div>
                  </div>

                  <div className="grid gap-4 md:grid-cols-2">
                    <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                      <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
                        Current Stage
                      </p>
                      <div className="mt-3">
                        <StatusPill tone={selectedVisa.currentStage}>
                          {formatLabel(selectedVisa.currentStage)}
                        </StatusPill>
                      </div>
                    </div>
                    <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                      <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
                        Next Action
                      </p>
                      <p className="mt-3 text-sm text-slate-700">{getNextAction(selectedVisa)}</p>
                    </div>
                    <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                      <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
                        Fee Readiness
                      </p>
                      <p className="mt-3 text-sm text-slate-700">
                        {selectedVisa.payment?.visaFeePaid ? 'Visa fee cleared' : 'Visa fee pending'}
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        Expected fee:{' '}
                        {formatCurrency(
                          selectedVisa.payment?.visaFeeAmount || 0,
                          selectedVisa.payment?.visaFeeCurrency || 'USD'
                        )}
                      </p>
                    </div>
                    <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                      <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
                        Checklist Completion
                      </p>
                      <p className="mt-3 text-sm text-slate-700">
                        {selectedVisa.checklistCompletionRate || 0}% complete
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        {selectedVisa.generatedChecklist?.length || 0} checklist items
                      </p>
                    </div>
                  </div>

                  <div className="rounded-2xl border border-slate-200 p-4">
                    <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
                      Operational Actions
                    </p>
                    <div className="mt-4 grid gap-4">
                      <label className="space-y-2">
                        <span className="text-sm font-semibold text-slate-700">Update stage</span>
                        <select
                          className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-900 outline-none"
                          onChange={(event) => setStageDraft(event.target.value)}
                          value={stageDraft}
                        >
                          {VISA_STAGE_OPTIONS.map((stage) => (
                            <option key={stage} value={stage}>
                              {formatLabel(stage)}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="space-y-2">
                        <span className="text-sm font-semibold text-slate-700">
                          Notes / requested docs
                        </span>
                        <textarea
                          className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-900 outline-none"
                          onChange={(event) => setStageNotes(event.target.value)}
                          placeholder="Add the operational note for the next stage, or list the documents that were requested."
                          rows={4}
                          value={stageNotes}
                        />
                      </label>
                      <div className="flex flex-wrap gap-3">
                        <button
                          className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60"
                          disabled={actionLoading}
                          onClick={updateStage}
                          type="button"
                        >
                          {actionLoading ? 'Saving...' : 'Update stage'}
                        </button>
                        <button
                          className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
                          disabled={actionLoading}
                          onClick={requestAdditionalDocs}
                          type="button"
                        >
                          Request additional docs
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="grid gap-4 md:grid-cols-2">
                    <div className="rounded-2xl border border-slate-200 p-4">
                      <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
                        Financial Readiness
                      </p>
                      <div className="mt-4 space-y-3 text-sm">
                        <div className="flex items-center justify-between gap-3">
                          <span className="text-slate-500">Required</span>
                          <span className="font-semibold text-slate-900">
                            {formatCurrency(
                              selectedVisa.financialAssessment?.requiredAmount || 0,
                              selectedVisa.financialAssessment?.currency || 'USD'
                            )}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-3">
                          <span className="text-slate-500">Available</span>
                          <span className="font-semibold text-slate-900">
                            {formatCurrency(
                              selectedVisa.financialAssessment?.availableFunds || 0,
                              selectedVisa.financialAssessment?.currency || 'USD'
                            )}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-3">
                          <span className="text-slate-500">Recommendation</span>
                          <span className="font-semibold text-slate-900">
                            {formatLabel(selectedVisa.financialAssessment?.recommendationResult || 'pending')}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="rounded-2xl border border-slate-200 p-4">
                      <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
                        Decision Snapshot
                      </p>
                      <div className="mt-4 space-y-3 text-sm">
                        <div className="flex items-center justify-between gap-3">
                          <span className="text-slate-500">Decision</span>
                          <span className="font-semibold text-slate-900">
                            {formatLabel(selectedVisa.decision?.decision || 'pending')}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-3">
                          <span className="text-slate-500">Decision date</span>
                          <span className="font-semibold text-slate-900">
                            {selectedVisa.decision?.decisionDate
                              ? formatDate(selectedVisa.decision.decisionDate)
                              : 'Not recorded'}
                          </span>
                        </div>
                        <div className="flex items-start justify-between gap-3">
                          <span className="text-slate-500">Reason</span>
                          <span className="max-w-[220px] text-right font-semibold text-slate-900">
                            {selectedVisa.decision?.rejectionReason || 'No refusal note recorded'}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="rounded-2xl border border-slate-200 p-4">
                    <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
                      Timeline And Remarks
                    </p>
                    <div className="mt-4 space-y-3">
                      {(selectedVisa.timeline || []).slice().reverse().slice(0, 6).map((entry) => (
                        <div
                          className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3"
                          key={entry._id || `${entry.action}-${entry.createdAt}`}
                        >
                          <div className="flex items-center justify-between gap-3">
                            <p className="text-sm font-semibold text-slate-900">
                              {formatLabel(entry.action)}
                            </p>
                            <p className="text-xs text-slate-500">
                              {formatDateTime(entry.createdAt)}
                            </p>
                          </div>
                          <p className="mt-2 text-sm text-slate-600">
                            {entry.description || 'No description recorded'}
                          </p>
                        </div>
                      ))}

                      {(selectedVisa.timeline || []).length === 0 ? (
                        <p className="text-sm text-slate-500">
                          Timeline entries will appear here as the visa team moves the case forward.
                        </p>
                      ) : null}
                    </div>
                  </div>
                </div>
              ) : null}
            </section>
          </div>
        </div>
      ) : null}
    </AppShell>
    </RequireRole>
  );
}
