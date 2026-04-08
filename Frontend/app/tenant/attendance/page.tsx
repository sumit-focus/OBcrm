'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { CalendarDays, LogIn, LogOut } from 'lucide-react';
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
import { attendanceAPI, authAPI } from '@/services/api';
import { getApiErrorMessage } from '@/services/apiUtils';
import { hasPermission } from '@/services/access';

const INITIAL_MARK_FORM = {
  userId: '',
  date: '',
  status: 'present',
  notes: '',
};

const getAttendanceTone = (status: string) => {
  if (status === 'present') return 'success';
  if (status === 'late') return 'warning';
  if (status === 'leave') return 'info';
  if (status === 'absent') return 'danger';
  return 'neutral';
};

export default function TenantAttendanceRoute() {
  const { user } = useAuth();
  const [records, setRecords] = useState<any[]>([]);
  const [usersOnLeave, setUsersOnLeave] = useState<any[]>([]);
  const [users, setUsers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [selectedDate, setSelectedDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [markForm, setMarkForm] = useState(INITIAL_MARK_FORM);

  const canMarkAttendance = hasPermission(user, 'attendance', 'edit');
  const canCheckIn = hasPermission(user, 'attendance', 'create');

  const loadAttendance = useCallback(async () => {
    setLoading(true);
    setError('');

    try {
      const [attendanceResponse, userResponse] = await Promise.all([
        attendanceAPI.getAttendance({ date: selectedDate }),
        canMarkAttendance ? authAPI.getUsers({ compact: 'dashboard' }) : Promise.resolve(null),
      ]);

      setRecords(attendanceResponse.data?.data?.records || []);
      setUsersOnLeave(attendanceResponse.data?.data?.usersOnLeave || []);
      setUsers(userResponse?.data?.data?.users || []);
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, 'Failed to load attendance data.'));
    } finally {
      setLoading(false);
    }
  }, [canMarkAttendance, selectedDate]);

  useEffect(() => {
    loadAttendance();
  }, [loadAttendance]);

  const selfRecord = useMemo(
    () => records.find((record) => String(record.userId?._id || record.userId) === String(user?._id || '')),
    [records, user?._id]
  );

  const stats = useMemo(
    () => [
      {
        label: 'Present',
        value: records.filter((record) => record.status === 'present').length,
        helper: 'Checked in and available',
      },
      {
        label: 'Late',
        value: records.filter((record) => record.status === 'late').length,
        helper: 'Needs follow-up if pattern repeats',
      },
      {
        label: 'Absent / Leave',
        value:
          records.filter((record) => ['absent', 'leave'].includes(record.status)).length +
          usersOnLeave.length,
        helper: 'Unavailability respected by task assignment',
      },
      {
        label: 'Checked out',
        value: records.filter((record) => record.checkOutAt).length,
        helper: 'Attendance day closed',
      },
    ],
    [records, usersOnLeave.length]
  );

  const handleCheckIn = async () => {
    setSubmitting(true);
    setError('');
    try {
      await attendanceAPI.checkIn();
      await loadAttendance();
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, 'Failed to check in.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleCheckOut = async () => {
    setSubmitting(true);
    setError('');
    try {
      await attendanceAPI.checkOut();
      await loadAttendance();
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, 'Failed to check out.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleMarkAttendance = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!canMarkAttendance) return;

    setSubmitting(true);
    setError('');
    try {
      await attendanceAPI.markAttendance({
        userId: markForm.userId,
        date: markForm.date,
        status: markForm.status,
        notes: markForm.notes,
      });
      setMarkForm(INITIAL_MARK_FORM);
      await loadAttendance();
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, 'Failed to update attendance.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AppShell
      title="Attendance"
      description="Track who is checked in, absent, or on leave so critical assignments stay safe."
    >
      {loading ? <LoadingState label="Loading attendance..." /> : null}
      {!loading && error ? <ErrorState message={error} onRetry={loadAttendance} /> : null}

      {!loading && !error ? (
        <div className="space-y-6">
          <SectionCard tone="muted">
            <SectionHeader
              eyebrow="Daily Readiness"
              title="Live attendance and availability"
              description="The task engine now respects approved leave and absence when assigning staff."
            />
            <InlineStats className="mt-6" items={stats} />
          </SectionCard>

          <SectionCard>
            <SectionHeader
              eyebrow="My Attendance"
              title="Check in or close the day"
              description="Use the live attendance API to record your workday."
            />

            <div className="mt-6 flex flex-wrap items-center gap-3">
              <input
                className="ds-field max-w-[220px]"
                onChange={(event) => setSelectedDate(event.target.value)}
                type="date"
                value={selectedDate}
              />

              {canCheckIn ? (
                <>
                  <button
                    className="ds-button-primary inline-flex items-center gap-2"
                    disabled={submitting || Boolean(selfRecord?.checkInAt)}
                    onClick={handleCheckIn}
                    type="button"
                  >
                    <LogIn className="h-4 w-4" />
                    {selfRecord?.checkInAt ? 'Checked in' : 'Check in'}
                  </button>
                  <button
                    className="ds-button-secondary inline-flex items-center gap-2"
                    disabled={submitting || !selfRecord?.checkInAt || Boolean(selfRecord?.checkOutAt)}
                    onClick={handleCheckOut}
                    type="button"
                  >
                    <LogOut className="h-4 w-4" />
                    {selfRecord?.checkOutAt ? 'Checked out' : 'Check out'}
                  </button>
                </>
              ) : null}

              {selfRecord ? (
                <StatusPill tone={getAttendanceTone(selfRecord.status)}>
                  {selfRecord.status}
                </StatusPill>
              ) : null}
            </div>
          </SectionCard>

          {canMarkAttendance ? (
            <SectionCard>
              <SectionHeader
                eyebrow="Admin Controls"
                title="Mark attendance for staff"
                description="Use this when a staff member is absent, late, or on leave and the record needs manual correction."
              />

              <form className="mt-6 grid gap-4 lg:grid-cols-2" onSubmit={handleMarkAttendance}>
                <label className="space-y-2">
                  <span className="text-sm font-semibold text-slate-700">Employee</span>
                  <select
                    className="ds-field"
                    onChange={(event) =>
                      setMarkForm((current) => ({ ...current, userId: event.target.value }))
                    }
                    value={markForm.userId}
                  >
                    <option value="">Select employee</option>
                    {users.map((member) => (
                      <option key={member._id} value={member._id}>
                        {member.name}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-2">
                  <span className="text-sm font-semibold text-slate-700">Date</span>
                  <input
                    className="ds-field"
                    onChange={(event) =>
                      setMarkForm((current) => ({ ...current, date: event.target.value }))
                    }
                    type="date"
                    value={markForm.date}
                  />
                </label>

                <label className="space-y-2">
                  <span className="text-sm font-semibold text-slate-700">Status</span>
                  <select
                    className="ds-field"
                    onChange={(event) =>
                      setMarkForm((current) => ({ ...current, status: event.target.value }))
                    }
                    value={markForm.status}
                  >
                    <option value="present">Present</option>
                    <option value="late">Late</option>
                    <option value="absent">Absent</option>
                    <option value="leave">Leave</option>
                  </select>
                </label>

                <label className="space-y-2">
                  <span className="text-sm font-semibold text-slate-700">Notes</span>
                  <input
                    className="ds-field"
                    onChange={(event) =>
                      setMarkForm((current) => ({ ...current, notes: event.target.value }))
                    }
                    placeholder="Optional attendance note"
                    value={markForm.notes}
                  />
                </label>

                <div className="lg:col-span-2">
                  <button
                    className="ds-button-primary"
                    disabled={submitting || !markForm.userId || !markForm.date}
                    type="submit"
                  >
                    Save attendance
                  </button>
                </div>
              </form>
            </SectionCard>
          ) : null}

          <DataTableSurface>
            <SectionHeader
              eyebrow="Daily Ledger"
              title={`${records.length} attendance records`}
              description="Users on leave are listed separately so branch operations can spot availability risks quickly."
            />

            {records.length === 0 ? (
              <div className="mt-6">
                <EmptyState
                  icon={CalendarDays}
                  title="No attendance records yet"
                  description="Check in, mark attendance, or change the selected date to load records."
                />
              </div>
            ) : (
              <div className="ds-table-wrap mt-6">
                <table className="ds-table min-w-[960px]">
                  <thead>
                    <tr>
                      <th>Employee</th>
                      <th>Status</th>
                      <th>Check in</th>
                      <th>Check out</th>
                      <th>Notes</th>
                    </tr>
                  </thead>
                  <tbody>
                    {records.map((record) => (
                      <tr key={record._id}>
                        <td>
                          <div className="font-semibold text-slate-900">{record.userId?.name || 'Unknown user'}</div>
                          <div className="text-xs text-slate-500">
                            {record.userId?.primaryRoleKey || record.userId?.role || ''}
                          </div>
                        </td>
                        <td>
                          <StatusPill tone={getAttendanceTone(record.status)}>
                            {record.status}
                          </StatusPill>
                        </td>
                        <td className="text-sm text-slate-600">
                          {record.checkInAt ? new Date(record.checkInAt).toLocaleTimeString() : '--'}
                        </td>
                        <td className="text-sm text-slate-600">
                          {record.checkOutAt ? new Date(record.checkOutAt).toLocaleTimeString() : '--'}
                        </td>
                        <td className="text-sm text-slate-500">{record.notes || 'No notes'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {usersOnLeave.length ? (
              <div className="mt-6 rounded-[1.5rem] border border-sky-100 bg-sky-50/80 p-4">
                <p className="text-sm font-semibold text-slate-900">Approved leave on this date</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {usersOnLeave.map((leaveEntry) => (
                    <StatusPill key={leaveEntry._id} tone="info">
                      {leaveEntry.userId?.name || 'Employee'} on leave
                    </StatusPill>
                  ))}
                </div>
              </div>
            ) : null}
          </DataTableSurface>
        </div>
      ) : null}
    </AppShell>
  );
}
