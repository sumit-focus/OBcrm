'use client';

import { useState } from 'react';
import Link from 'next/link';
import { AlertCircle, ArrowRight, MailCheck } from 'lucide-react';
import PortalShell from '@/components/portal/PortalShell';
import { portalAPI } from '@/services/api';
import { getApiErrorMessage } from '@/services/apiUtils';

export default function StudentPortalForgotPasswordPage() {
  const [form, setForm] = useState({ identifier: '', companyId: '' });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitting(true);
    setError('');

    try {
      await portalAPI.requestStudentReset({
        identifier: form.identifier.trim(),
        ...(form.companyId.trim() ? { companyId: form.companyId.trim() } : {}),
      });
      setSent(true);
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, 'Failed to request password reset.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <PortalShell
      eyebrow="Student Portal"
      title="Reset your password"
      description="Enter your username or email and we will send a reset link to the email on file. The link is valid for 60 minutes."
    >
      {sent ? (
        <div className="space-y-4">
          <div className="flex items-start gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
            <MailCheck className="mt-0.5 h-4 w-4 flex-shrink-0" />
            <span>
              If an account exists for that username or email, a reset link has been sent. Check your inbox (and spam folder) within a few minutes.
            </span>
          </div>
          <Link
            href="/portal/student/login"
            className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-slate-950 px-4 py-3 text-sm font-semibold text-white transition hover:bg-slate-800"
          >
            Back to sign in
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      ) : (
        <form className="space-y-5" onSubmit={handleSubmit}>
          <label className="block space-y-2">
            <span className="text-sm font-semibold text-slate-700">Username or email</span>
            <input
              className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-900 outline-none transition focus:border-sky-500 focus:bg-white"
              onChange={(event) =>
                setForm((current) => ({ ...current, identifier: event.target.value }))
              }
              placeholder="john.smith or student@example.com"
              autoComplete="username"
              value={form.identifier}
              type="text"
            />
          </label>

          <label className="block space-y-2">
            <span className="text-sm font-semibold text-slate-700">Tenant ID (optional)</span>
            <input
              className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-900 outline-none transition focus:border-sky-500 focus:bg-white"
              onChange={(event) =>
                setForm((current) => ({ ...current, companyId: event.target.value }))
              }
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
            type="submit"
            disabled={submitting || !form.identifier.trim()}
            className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-slate-950 px-4 py-3 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting ? 'Sending...' : 'Send reset link'}
            {!submitting ? <ArrowRight className="h-4 w-4" /> : null}
          </button>

          <p className="text-center text-xs text-slate-500">
            <Link href="/portal/student/login" className="font-semibold text-sky-700 hover:underline">
              Back to sign in
            </Link>
          </p>
        </form>
      )}
    </PortalShell>
  );
}
