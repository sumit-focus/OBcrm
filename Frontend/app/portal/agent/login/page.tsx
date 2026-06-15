'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AlertCircle, ArrowRight, Briefcase } from 'lucide-react';
import PortalShell from '@/components/portal/PortalShell';
import { portalAPI, publicAPI } from '@/services/api';
import { getApiErrorMessage } from '@/services/apiUtils';
import { normalizeBranding } from '@/services/branding';

export default function AgentPortalLoginPage() {
  const router = useRouter();
  const [form, setForm] = useState({ email: '', password: '', companyId: '' });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [branding, setBranding] = useState<any>(null);

  const normalizedCompanyId = useMemo(() => form.companyId.trim(), [form.companyId]);

  useEffect(() => {
    let active = true;

    portalAPI
      .getAgentProfile()
      .then(() => {
        if (active) {
          router.replace('/portal/agent');
        }
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [router]);

  useEffect(() => {
    if (!/^[a-f\d]{24}$/i.test(normalizedCompanyId)) {
      setBranding(null);
      return;
    }

    let active = true;

    publicAPI
      .getBranding({ companyId: normalizedCompanyId })
      .then((response) => {
        if (!active) {
          return;
        }

        setBranding(normalizeBranding(response.data?.data?.branding || {}));
      })
      .catch(() => {
        if (active) {
          setBranding(null);
        }
      });

    return () => {
      active = false;
    };
  }, [normalizedCompanyId]);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitting(true);
    setError('');

    try {
      await portalAPI.agentLogin({
        email: form.email.trim(),
        password: form.password,
        ...(form.companyId.trim() ? { companyId: form.companyId.trim() } : {}),
      });
      router.replace('/portal/agent');
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, 'Failed to sign in to the agent portal.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <PortalShell
      branding={branding}
      eyebrow="Agent Portal"
      title="Manage referred students and commissions"
      description="Agents can track referred students, commission activity, and submit fresh referrals through the tenant-safe portal."
      aside={
        <div className="grid gap-4 sm:grid-cols-2">
          {[
            ['Referral tracking', 'Track students and leads you introduced into the system.'],
            ['Commission visibility', 'See pending, approved, and paid commission records.'],
            ['Tenant isolation', 'Only your tenant and your own records are visible here.'],
            ['Live dashboard', 'The portal reads directly from the active production workflow.'],
          ].map(([title, detail]) => (
            <div key={title} className="rounded-[1.4rem] border border-white/10 bg-white/8 p-4">
              <p className="text-sm font-semibold text-white">{title}</p>
              <p className="mt-2 text-sm leading-6 text-slate-100/80">{detail}</p>
            </div>
          ))}
        </div>
      }
    >
      <div className="inline-flex items-center gap-2 rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold uppercase tracking-[0.22em] text-slate-600">
        <Briefcase className="h-4 w-4" />
        Agent Access
      </div>

      <form className="mt-6 space-y-5" onSubmit={handleSubmit}>
        <label className="block space-y-2">
          <span className="text-sm font-semibold text-slate-700">Email</span>
          <input
            className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-900 outline-none transition focus:border-sky-500 focus:bg-white"
            onChange={(event) => setForm((current) => ({ ...current, email: event.target.value }))}
            placeholder="agent@example.com"
            type="email"
            value={form.email}
          />
        </label>

        <label className="block space-y-2">
          <span className="text-sm font-semibold text-slate-700">Password</span>
          <input
            className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-900 outline-none transition focus:border-sky-500 focus:bg-white"
            onChange={(event) => setForm((current) => ({ ...current, password: event.target.value }))}
            placeholder="Enter your portal password"
            type="password"
            value={form.password}
          />
        </label>

        <label className="block space-y-2">
          <span className="text-sm font-semibold text-slate-700">Tenant ID (optional)</span>
          <input
            className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-900 outline-none transition focus:border-sky-500 focus:bg-white"
            onChange={(event) => setForm((current) => ({ ...current, companyId: event.target.value }))}
            placeholder="Paste companyId if requested"
            value={form.companyId}
          />
        </label>

        {error ? (
          <div className="flex items-start gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            <AlertCircle className="mt-0.5 h-4 w-4 flex-shrink-0" />
            <span>{error}</span>
          </div>
        ) : null}

        <button
          className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-slate-950 px-4 py-3 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60"
          disabled={submitting || !form.email.trim() || !form.password}
          type="submit"
        >
          {submitting ? 'Signing in...' : 'Open agent portal'}
          {!submitting ? <ArrowRight className="h-4 w-4" /> : null}
        </button>

        <p className="text-center text-xs text-slate-500">
          <Link href="/forgot-password" className="font-semibold text-sky-700 hover:underline">
            Forgot your password?
          </Link>
        </p>
      </form>
    </PortalShell>
  );
}
