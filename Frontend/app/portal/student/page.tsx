'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { GraduationCap, KeyRound, LogOut, ShieldAlert } from 'lucide-react';
import PortalShell from '@/components/portal/PortalShell';
import { portalAPI } from '@/services/api';
import { getApiErrorMessage } from '@/services/apiUtils';

export default function StudentPortalDashboardPage() {
  const router = useRouter();
  const [payload, setPayload] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadProfile = useCallback(async () => {
    setLoading(true);
    setError('');

    try {
      const response = await portalAPI.getStudentProfile();
      setPayload(response.data?.data || null);
    } catch (requestError) {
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
        <div className="flex items-center gap-2">
          <Link
            className="inline-flex items-center gap-2 rounded-2xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:border-slate-300"
            href="/portal/student/change-password"
          >
            <KeyRound className="h-4 w-4" />
            Change password
          </Link>
          <button
            className="inline-flex items-center gap-2 rounded-2xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700"
            onClick={async () => {
              await portalAPI.studentLogout().catch(() => {});
              router.replace('/portal/student/login');
            }}
            type="button"
          >
            <LogOut className="h-4 w-4" />
            Sign out
          </button>
        </div>
      </div>

      {payload.mustChangePassword ? (
        <div className="mt-4 flex flex-wrap items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <ShieldAlert className="mt-0.5 h-5 w-5 flex-shrink-0" />
          <div className="flex-1">
            <p className="font-semibold">Please change your temporary password.</p>
            <p className="mt-1 text-amber-800/90">
              For your account&rsquo;s security, set a new password before continuing to use the portal.
            </p>
          </div>
          <Link
            href="/portal/student/change-password"
            className="inline-flex items-center gap-2 rounded-xl bg-amber-900 px-3 py-2 text-xs font-semibold text-amber-50 hover:bg-amber-800"
          >
            Change now
          </Link>
        </div>
      ) : null}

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
