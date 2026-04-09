'use client';

import { useEffect, useMemo, useState } from 'react';
import AppShell from '@/components/app/app-shell';
import DataTable from '@/components/DataTable';
import {
  ErrorState,
  LoadingState,
  MetricCard,
  StatusPill,
} from '@/components/app/shared';
import { studentAPI } from '@/services/api';
import { GraduationCap, RefreshCw, UserRound, Users2 } from 'lucide-react';

const STATUS_OPTIONS = [
  'prospect',
  'counseling',
  'document-collection',
  'application',
  'enrolled',
  'withdrawn',
];

export default function StudentsPage() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [students, setStudents] = useState([]);

  const loadStudents = async () => {
    setLoading(true);
    setError('');

    try {
      const response = await studentAPI.getStudents({ limit: 200 });
      const data = response.data?.data || {};
      setStudents(data.students || []);
    } catch (requestError) {
      setError(
        requestError?.response?.data?.message ||
          requestError?.message ||
          'Failed to load students.'
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadStudents();
  }, []);

  const updateStatus = async (studentId, status) => {
    try {
      await studentAPI.updateStatus(studentId, status);
      await loadStudents();
    } catch (requestError) {
      setError(
        requestError?.response?.data?.message ||
          requestError?.message ||
          'Failed to update student status.'
      );
    }
  };

  const stats = useMemo(
    () => ({
      total: students.length,
      active: students.filter((student) => String(student.status || '').toLowerCase() === 'enrolled').length,
      application: students.filter((student) => String(student.status || '').toLowerCase() === 'application').length,
      counseling: students.filter((student) => String(student.status || '').toLowerCase() === 'counseling').length,
    }),
    [students]
  );

  return (
    <AppShell
      title="Students"
      description="Browse student records, update status quickly, and keep the converted student directory aligned with admissions progress."
      actions={
        <button
          className="inline-flex items-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
          onClick={loadStudents}
          type="button"
        >
          <RefreshCw className="h-4 w-4" />
          Refresh
        </button>
      }
    >
      <div className="space-y-8">
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          <MetricCard
            label="Student records"
            value={stats.total}
            helper="Tenant-visible student directory"
            icon={Users2}
            accent="bg-slate-900"
          />
          <MetricCard
            label="Enrolled"
            value={stats.active}
            helper="Active enrolled students"
            icon={GraduationCap}
            accent="bg-emerald-600"
          />
          <MetricCard
            label="Applications"
            value={stats.application}
            helper="Students in admissions process"
            icon={UserRound}
            accent="bg-sky-600"
          />
          <MetricCard
            label="Counseling"
            value={stats.counseling}
            helper="Needs next academic action"
            icon={RefreshCw}
            accent="bg-amber-500"
          />
        </div>

        {loading ? <LoadingState label="Loading student directory..." /> : null}
        {!loading && error ? (
          <ErrorState message={error} onRetry={loadStudents} />
        ) : null}

        {!loading && !error ? (
          <DataTable
            title="Student directory"
            description="Search by student, counsellor, status, or source and export the current student roster."
            data={students}
            rowKey={(row) => row._id}
            searchPlaceholder="Search by student name, email, phone, counselor, or source"
            searchKeys={[
              (row) => row.fullName || `${row.firstName || ''} ${row.lastName || ''}`.trim(),
              (row) => row.email,
              (row) => row.phone,
              (row) => row.assignedCounselor?.name,
              (row) => row.status,
              (row) => row.source,
            ]}
            exportFileName="tenant-students"
            pageSize={12}
            columns={[
              {
                id: 'student',
                header: 'Student',
                sortValue: (row) => row.fullName || `${row.firstName || ''} ${row.lastName || ''}`.trim(),
                cell: (row) => (
                  <div>
                    <p className="font-semibold text-slate-900">
                      {row.fullName || `${row.firstName || ''} ${row.lastName || ''}`.trim()}
                    </p>
                    <p className="mt-1 text-sm text-slate-500">
                      {row.source || 'Lead conversion'}
                    </p>
                  </div>
                ),
              },
              {
                id: 'contact',
                header: 'Contact',
                sortValue: (row) => row.email || row.phone || '',
                cell: (row) => (
                  <div className="space-y-1 text-sm text-slate-600">
                    <div>{row.email || 'No email'}</div>
                    <div>{row.phone || 'No phone'}</div>
                  </div>
                ),
              },
              {
                id: 'counselor',
                header: 'Counsellor',
                sortValue: (row) => row.assignedCounselor?.name || '',
                cell: (row) => (
                  <span className="text-sm text-slate-600">
                    {row.assignedCounselor?.name || 'Unassigned'}
                  </span>
                ),
              },
              {
                id: 'status',
                header: 'Status',
                sortValue: (row) => row.status || '',
                cell: (row) => <StatusPill tone={row.status}>{row.status}</StatusPill>,
              },
              {
                id: 'update',
                header: 'Update',
                sortable: false,
                cell: (row) => (
                  <select
                    className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-700 outline-none"
                    onChange={(event) => updateStatus(row._id, event.target.value)}
                    value={row.status}
                  >
                    {STATUS_OPTIONS.map((status) => (
                      <option key={status} value={status}>
                        {status}
                      </option>
                    ))}
                  </select>
                ),
              },
            ]}
            actions={
              <button
                className="inline-flex items-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
                onClick={loadStudents}
                type="button"
              >
                <RefreshCw className="h-4 w-4" />
                Refresh
              </button>
            }
          />
        ) : null}
      </div>
    </AppShell>
  );
}
