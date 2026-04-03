'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { GraduationCap, LogOut } from 'lucide-react';
import PortalShell from '@/components/portal/PortalShell';
import { portalAPI } from '@/services/api';
import { clearPortalToken, getPortalToken } from '@/services/portalSession';
import { getApiErrorMessage } from '@/services/apiUtils';

export default function StudentPortalDashboardPage() {
  const router = useRouter();
  const [payload, setPayload] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadProfile = useCallback(async () => {
    const token = getPortalToken('student');
    if (!token) {
      router.replace('/portal/student/login');
      return;
    }

    setLoading(true);
    setError('');

    try {
      const response = await portalAPI.getStudentProfile(token);
      setPayload(response.data?.data || null);
    } catch (requestError) {
      clearPortalToken('student');
      setError(getApiErrorMessage(requestError, 'Failed to load the student portal.'));
      router.replace('/portal/student/login');
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  const stats = useMemo(() => {
    if (!payload) return [];
    return [
      ['Applications', payload.applications?.length || 0],
      ['Documents', payload.documents?.length || 0],
      ['Messages', payload.messages?.length || 0],
    ];
  }, [payload]);

  if (loading) {
    return (
      <PortalShell
        branding={payload?.branding}
        eyebrow="Student Portal"
        title="Loading your workspace"
        description="Fetching your profile, applications, and document state from the live tenant backend."
      >
        <p className="text-sm text-slate-500">Loading portal data...</p>
      </PortalShell>
    );
  }

  if (!payload) {
    return (
      <PortalShell
        eyebrow="Student Portal"
        title="Portal unavailable"
        description={error || 'Your portal session could not be loaded.'}
      >
        <button
          className="inline-flex rounded-2xl bg-slate-950 px-4 py-3 text-sm font-semibold text-white"
          onClick={() => router.replace('/portal/student/login')}
          type="button"
        >
          Return to login
        </button>
      </PortalShell>
    );
  }

  return (
    <PortalShell
      branding={payload.branding}
      eyebrow="Student Portal"
      title={payload.student?.fullName || 'Student profile'}
      description="Your profile, applications, documents, and updates are shown below in real time."
      aside={
        <div className="grid gap-4 md:grid-cols-3">
          {stats.map(([label, value]) => (
            <div key={String(label)} className="rounded-[1.4rem] border border-white/10 bg-white/8 p-4">
              <p className="text-xs font-semibold uppercase tracking-[0.22em] text-slate-100/80">{label}</p>
              <p className="mt-2 text-3xl font-semibold text-white">{value}</p>
            </div>
          ))}
        </div>
      }
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-2 rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold uppercase tracking-[0.22em] text-slate-600">
          <GraduationCap className="h-4 w-4" />
          Student Access
        </div>
        <button
          className="inline-flex items-center gap-2 rounded-2xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700"
          onClick={() => {
            clearPortalToken('student');
            router.replace('/portal/student/login');
          }}
          type="button"
        >
          <LogOut className="h-4 w-4" />
          Sign out
        </button>
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-[0.92fr_1.08fr]">
        <section className="rounded-[1.6rem] border border-slate-200 bg-slate-50/80 p-6">
          <h3 className="text-lg font-semibold text-slate-950">Profile</h3>
          <div className="mt-4 space-y-3 text-sm text-slate-600">
            <p><span className="font-semibold text-slate-900">Email:</span> {payload.student?.email || 'Not set'}</p>
            <p><span className="font-semibold text-slate-900">Phone:</span> {payload.student?.phone || payload.student?.mobile || 'Not set'}</p>
            <p><span className="font-semibold text-slate-900">Service:</span> {payload.student?.serviceType || 'Not set'}</p>
            <p><span className="font-semibold text-slate-900">Status:</span> {payload.student?.status || 'Not set'}</p>
          </div>
        </section>

        <section className="rounded-[1.6rem] border border-slate-200 bg-white p-6">
          <h3 className="text-lg font-semibold text-slate-950">Applications</h3>
          <div className="mt-4 space-y-3">
            {(payload.applications || []).map((application: any) => (
              <div key={application._id} className="rounded-[1.25rem] border border-slate-100 bg-slate-50 px-4 py-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="font-semibold text-slate-900">{application.universityName}</p>
                    <p className="text-sm text-slate-500">{application.courseName} • {application.country}</p>
                  </div>
                  <span className="rounded-full bg-sky-100 px-3 py-1 text-xs font-semibold uppercase tracking-[0.18em] text-sky-700">
                    {String(application.status || 'draft').replace(/_/g, ' ')}
                  </span>
                </div>
              </div>
            ))}
            {!payload.applications?.length ? <p className="text-sm text-slate-500">No applications available yet.</p> : null}
          </div>
        </section>
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-2">
        <section className="rounded-[1.6rem] border border-slate-200 bg-white p-6">
          <h3 className="text-lg font-semibold text-slate-950">Documents</h3>
          <div className="mt-4 space-y-3">
            {(payload.documents || []).map((document: any, index: number) => (
              <div key={`${document.name}-${index}`} className="rounded-[1.25rem] border border-slate-100 bg-slate-50 px-4 py-4">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="font-semibold text-slate-900">{document.name}</p>
                    <p className="text-sm text-slate-500">{document.source} record</p>
                  </div>
                  <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold uppercase tracking-[0.18em] text-emerald-700">
                    {document.status}
                  </span>
                </div>
              </div>
            ))}
            {!payload.documents?.length ? <p className="text-sm text-slate-500">No documents available yet.</p> : null}
          </div>
        </section>

        <section className="rounded-[1.6rem] border border-slate-200 bg-white p-6">
          <h3 className="text-lg font-semibold text-slate-950">Updates & messages</h3>
          <div className="mt-4 space-y-3">
            {(payload.updates || []).map((update: any, index: number) => (
              <div key={`${update.label}-${index}`} className="rounded-[1.25rem] border border-slate-100 bg-slate-50 px-4 py-4">
                <p className="font-semibold text-slate-900">{update.label}</p>
                <p className="mt-1 text-sm text-slate-500">{update.details || 'No extra detail provided.'}</p>
                <p className="mt-2 text-xs font-medium uppercase tracking-[0.18em] text-sky-700">
                  {update.date ? new Date(update.date).toLocaleString() : 'Recently updated'}
                </p>
              </div>
            ))}
            {!payload.updates?.length ? <p className="text-sm text-slate-500">No updates available yet.</p> : null}
          </div>
        </section>
      </div>
    </PortalShell>
  );
}
