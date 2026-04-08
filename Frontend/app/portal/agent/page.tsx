'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Briefcase, LogOut, PlusCircle } from 'lucide-react';
import PortalShell from '@/components/portal/PortalShell';
import { portalAPI } from '@/services/api';
import { getApiErrorMessage } from '@/services/apiUtils';
import { clearPortalToken, getPortalToken } from '@/services/portalSession';

const INITIAL_REFERRAL = {
  name: '',
  phone: '',
  email: '',
  preferredCountries: '',
  interestedCourse: '',
  notes: '',
};

export default function AgentPortalDashboardPage() {
  const router = useRouter();
  const [payload, setPayload] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [referralForm, setReferralForm] = useState(INITIAL_REFERRAL);

  const loadProfile = useCallback(async () => {
    const token = getPortalToken('agent');
    if (!token) {
      router.replace('/portal/agent/login');
      return;
    }

    setLoading(true);
    setError('');

    try {
      const response = await portalAPI.getAgentProfile(token);
      setPayload(response.data?.data || null);
    } catch (requestError) {
      clearPortalToken('agent');
      setError(getApiErrorMessage(requestError, 'Failed to load the agent portal.'));
      router.replace('/portal/agent/login');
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
      ['Assigned students', payload.students?.length || 0],
      ['Referred leads', payload.leads?.length || 0],
      ['Total commissions', payload.commissionSummary?.total || 0],
    ];
  }, [payload]);

  const handleReferralSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const token = getPortalToken('agent');
    if (!token) {
      router.replace('/portal/agent/login');
      return;
    }

    setSubmitting(true);
    setError('');

    try {
      await portalAPI.createAgentLead(token, {
        name: referralForm.name.trim(),
        phone: referralForm.phone.trim(),
        email: referralForm.email.trim(),
        preferredCountries: referralForm.preferredCountries
          .split(',')
          .map((value) => value.trim())
          .filter(Boolean),
        interestedCourse: referralForm.interestedCourse.trim(),
        notes: referralForm.notes.trim(),
      });
      setReferralForm(INITIAL_REFERRAL);
      await loadProfile();
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, 'Failed to submit referral.'));
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <PortalShell
        branding={payload?.branding}
        eyebrow="Agent Portal"
        title="Loading your dashboard"
        description="Fetching students, commissions, and referrals from the live tenant backend."
      >
        <p className="text-sm text-slate-500">Loading portal data...</p>
      </PortalShell>
    );
  }

  if (!payload) {
    return (
      <PortalShell
        eyebrow="Agent Portal"
        title="Portal unavailable"
        description={error || 'Your portal session could not be loaded.'}
      >
        <button
          className="inline-flex rounded-2xl bg-slate-950 px-4 py-3 text-sm font-semibold text-white"
          onClick={() => router.replace('/portal/agent/login')}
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
      eyebrow="Agent Portal"
      title={payload.agent?.name || 'Agent dashboard'}
      description="Track referred students, commission movement, and submit fresh referrals into the tenant lead pipeline."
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
          <Briefcase className="h-4 w-4" />
          Agent Access
        </div>
        <button
          className="inline-flex items-center gap-2 rounded-2xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700"
          onClick={() => {
            clearPortalToken('agent');
            router.replace('/portal/agent/login');
          }}
          type="button"
        >
          <LogOut className="h-4 w-4" />
          Sign out
        </button>
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-[0.95fr_1.05fr]">
        <section className="rounded-[1.6rem] border border-slate-200 bg-white p-6">
          <h3 className="text-lg font-semibold text-slate-950">Submit new referral</h3>
          <form className="mt-4 grid gap-4" onSubmit={handleReferralSubmit}>
            <input
              className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-900 outline-none"
              onChange={(event) => setReferralForm((current) => ({ ...current, name: event.target.value }))}
              placeholder="Student full name"
              value={referralForm.name}
            />
            <input
              className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-900 outline-none"
              onChange={(event) => setReferralForm((current) => ({ ...current, phone: event.target.value }))}
              placeholder="Phone number"
              value={referralForm.phone}
            />
            <input
              className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-900 outline-none"
              onChange={(event) => setReferralForm((current) => ({ ...current, email: event.target.value }))}
              placeholder="Email (optional)"
              value={referralForm.email}
            />
            <input
              className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-900 outline-none"
              onChange={(event) =>
                setReferralForm((current) => ({ ...current, preferredCountries: event.target.value }))
              }
              placeholder="Preferred countries, comma separated"
              value={referralForm.preferredCountries}
            />
            <input
              className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-900 outline-none"
              onChange={(event) =>
                setReferralForm((current) => ({ ...current, interestedCourse: event.target.value }))
              }
              placeholder="Interested course"
              value={referralForm.interestedCourse}
            />
            <textarea
              className="min-h-24 w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-900 outline-none"
              onChange={(event) => setReferralForm((current) => ({ ...current, notes: event.target.value }))}
              placeholder="Referral notes"
              value={referralForm.notes}
            />
            <button
              className="inline-flex items-center justify-center gap-2 rounded-2xl bg-slate-950 px-4 py-3 text-sm font-semibold text-white"
              disabled={submitting || !referralForm.name.trim() || !referralForm.phone.trim()}
              type="submit"
            >
              <PlusCircle className="h-4 w-4" />
              {submitting ? 'Submitting...' : 'Submit referral'}
            </button>
          </form>
        </section>

        <section className="rounded-[1.6rem] border border-slate-200 bg-white p-6">
          <h3 className="text-lg font-semibold text-slate-950">Commission summary</h3>
          <div className="mt-4 grid gap-3 md:grid-cols-2">
            {['pending', 'approved', 'paid', 'cancelled'].map((key) => (
              <div key={key} className="rounded-[1.25rem] border border-slate-100 bg-slate-50 px-4 py-4">
                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">{key}</p>
                <p className="mt-2 text-2xl font-semibold text-slate-950">
                  {payload.commissionSummary?.[key] || 0}
                </p>
              </div>
            ))}
          </div>
        </section>
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-2">
        <section className="rounded-[1.6rem] border border-slate-200 bg-white p-6">
          <h3 className="text-lg font-semibold text-slate-950">Assigned students</h3>
          <div className="mt-4 space-y-3">
            {(payload.students || []).map((student: any) => (
              <div key={student._id} className="rounded-[1.25rem] border border-slate-100 bg-slate-50 px-4 py-4">
                <p className="font-semibold text-slate-900">{student.fullName}</p>
                <p className="mt-1 text-sm text-slate-500">{student.interestedCourse || 'Course not set'}</p>
              </div>
            ))}
            {!payload.students?.length ? <p className="text-sm text-slate-500">No assigned students yet.</p> : null}
          </div>
        </section>

        <section className="rounded-[1.6rem] border border-slate-200 bg-white p-6">
          <h3 className="text-lg font-semibold text-slate-950">Recent referrals</h3>
          <div className="mt-4 space-y-3">
            {(payload.leads || []).map((lead: any) => (
              <div key={lead._id} className="rounded-[1.25rem] border border-slate-100 bg-slate-50 px-4 py-4">
                <p className="font-semibold text-slate-900">{lead.name}</p>
                <p className="mt-1 text-sm text-slate-500">{lead.phone || lead.mobile || 'Phone not set'}</p>
              </div>
            ))}
            {!payload.leads?.length ? <p className="text-sm text-slate-500">No referrals submitted yet.</p> : null}
          </div>
        </section>
      </div>
    </PortalShell>
  );
}
