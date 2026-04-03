'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { CalendarClock } from 'lucide-react';
import AppShell from '@/components/app/app-shell';
import {
  DataTableSurface,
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
import { useAuth } from '@/context/AuthContext';
import { leaveAPI } from '@/services/api';
import { getApiErrorMessage } from '@/services/apiUtils';
import { hasPermission } from '@/services/access';

const INITIAL_FORM = {
  startDate: '',
  endDate: '',
  reason: '',
};

const getLeaveTone = (status: string) => {
  if (status === 'approved') return 'success';
  if (status === 'rejected') return 'danger';
  if (status === 'pending') return 'warning';
  return 'neutral';
};

export default function TenantLeaveRoute() {
  const { user } = useAuth();
  const [leaveRequests, setLeaveRequests] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [form, setForm] = useState(INITIAL_FORM);

  const canReviewLeave = hasPermission(user, 'leave', 'edit');

  const loadLeaves = useCallback(async () => {
    setLoading(true);
    setError('');

    try {
      const response = await leaveAPI.getLeaves();
      setLeaveRequests(response.data?.data || []);
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, 'Failed to load leave requests.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadLeaves();
  }, [loadLeaves]);

  const stats = useMemo(
    () => [
      {
        label: 'Pending',
        value: leaveRequests.filter((request) => request.status === 'pending').length,
        helper: 'Waiting for manager review',
      },
      {
        label: 'Approved',
        value: leaveRequests.filter((request) => request.status === 'approved').length,
        helper: 'Synced back into attendance safety',
      },
      {
        label: 'Rejected',
        value: leaveRequests.filter((request) => request.status === 'rejected').length,
        helper: 'Closed without approval',
      },
      {
        label: 'My requests',
        value: leaveRequests.filter((request) => String(request.userId?._id || request.userId) === String(user?._id || '')).length,
        helper: 'Requests created from this account',
      },
    ],
    [leaveRequests, user?._id]
  );

  const handleApplyLeave = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitting(true);
    setError('');

    try {
      await leaveAPI.applyLeave({
        startDate: form.startDate,
        endDate: form.endDate,
        reason: form.reason.trim(),
      });
      setForm(INITIAL_FORM);
      await loadLeaves();
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, 'Failed to apply leave.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleReview = async (id: string, status: string) => {
    setSubmitting(true);
    setError('');

    try {
      await leaveAPI.reviewLeave(id, { status });
      await loadLeaves();
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, `Failed to mark leave ${status}.`));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AppShell
      title="Leave"
      description="Apply, approve, and reject leave while keeping attendance and task assignment logic in sync."
    >
      {loading ? <LoadingState label="Loading leave workflow..." /> : null}
      {!loading && error ? <ErrorState message={error} onRetry={loadLeaves} /> : null}

      {!loading && !error ? (
        <div className="space-y-6">
          <SectionCard tone="muted">
            <SectionHeader
              eyebrow="Availability Governance"
              title="Leave requests with approval flow"
              description="Approved leave feeds the attendance layer so unavailable staff are protected from new critical assignments."
            />
            <InlineStats className="mt-6" items={stats} />
          </SectionCard>

          <SectionCard>
            <SectionHeader
              eyebrow="Apply Leave"
              title="Submit a leave request"
              description="Choose the date range and reason. Approval updates availability automatically."
            />

            <form className="mt-6 grid gap-4 lg:grid-cols-2" onSubmit={handleApplyLeave}>
              <label className="space-y-2">
                <span className="text-sm font-semibold text-slate-700">Start date</span>
                <input
                  className="ds-field"
                  onChange={(event) =>
                    setForm((current) => ({ ...current, startDate: event.target.value }))
                  }
                  type="date"
                  value={form.startDate}
                />
              </label>

              <label className="space-y-2">
                <span className="text-sm font-semibold text-slate-700">End date</span>
                <input
                  className="ds-field"
                  onChange={(event) =>
                    setForm((current) => ({ ...current, endDate: event.target.value }))
                  }
                  type="date"
                  value={form.endDate}
                />
              </label>

              <label className="space-y-2 lg:col-span-2">
                <span className="text-sm font-semibold text-slate-700">Reason</span>
                <textarea
                  className="ds-field min-h-28"
                  onChange={(event) =>
                    setForm((current) => ({ ...current, reason: event.target.value }))
                  }
                  placeholder="Explain the leave reason"
                  value={form.reason}
                />
              </label>

              <div className="lg:col-span-2">
                <button
                  className="ds-button-primary"
                  disabled={
                    submitting ||
                    !form.startDate ||
                    !form.endDate ||
                    !form.reason.trim()
                  }
                  type="submit"
                >
                  Submit leave request
                </button>
              </div>
            </form>
          </SectionCard>

          <DataTableSurface>
            <SectionHeader
              eyebrow="Leave Queue"
              title={`${leaveRequests.length} requests loaded`}
              description="Managers can review requests, while team members can track their own leave state."
            />

            {leaveRequests.length === 0 ? (
              <div className="mt-6">
                <EmptyState
                  icon={CalendarClock}
                  title="No leave requests found"
                  description="Submitted requests and manager decisions will appear here."
                />
              </div>
            ) : (
              <div className="ds-table-wrap mt-6">
                <table className="ds-table min-w-[980px]">
                  <thead>
                    <tr>
                      <th>Employee</th>
                      <th>Dates</th>
                      <th>Reason</th>
                      <th>Status</th>
                      <th>Decision</th>
                    </tr>
                  </thead>
                  <tbody>
                    {leaveRequests.map((request) => (
                      <tr key={request._id}>
                        <td>
                          <div className="font-semibold text-slate-900">
                            {request.userId?.name || 'Unknown user'}
                          </div>
                          <div className="text-xs text-slate-500">
                            {request.userId?.primaryRoleKey || request.userId?.role || ''}
                          </div>
                        </td>
                        <td className="text-sm text-slate-600">
                          {new Date(request.startDate).toLocaleDateString()} to{' '}
                          {new Date(request.endDate).toLocaleDateString()}
                        </td>
                        <td className="max-w-[360px] text-sm text-slate-500">
                          {request.reason}
                        </td>
                        <td>
                          <StatusPill tone={getLeaveTone(request.status)}>
                            {request.status}
                          </StatusPill>
                        </td>
                        <td>
                          {canReviewLeave && request.status === 'pending' ? (
                            <div className="flex flex-wrap gap-2">
                              <button
                                className="ds-button-primary px-3 py-2 text-xs"
                                disabled={submitting}
                                onClick={() => handleReview(request._id, 'approved')}
                                type="button"
                              >
                                Approve
                              </button>
                              <button
                                className="ds-button-secondary px-3 py-2 text-xs"
                                disabled={submitting}
                                onClick={() => handleReview(request._id, 'rejected')}
                                type="button"
                              >
                                Reject
                              </button>
                            </div>
                          ) : (
                            <span className="text-sm text-slate-500">
                              {request.decisionNote || 'No decision note'}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </DataTableSurface>
        </div>
      ) : null}
    </AppShell>
  );
}
