'use client';

import Link from 'next/link';
import { useState } from 'react';
import { ArrowRight, MailCheck } from 'lucide-react';
import { authAPI } from '@/services/api';
import { getApiErrorMessage } from '@/services/apiUtils';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [recoveryLink, setRecoveryLink] = useState('');

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitting(true);
    setError('');
    setSuccess('');
    setRecoveryLink('');

    try {
      const response = await authAPI.requestPasswordReset({ email: email.trim() });
      setSuccess(response.data?.message || 'Recovery instructions have been prepared.');
      setRecoveryLink(response.data?.data?.recovery?.resetUrl || '');
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, 'Failed to start the recovery flow.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-slate-100 px-4 py-10">
      <div className="mx-auto max-w-2xl rounded-[2.25rem] border border-slate-200 bg-white p-8 shadow-[0_32px_96px_rgba(15,23,42,0.12)] sm:p-10">
        <div className="inline-flex items-center gap-2 rounded-full bg-slate-100 px-4 py-2 text-xs font-semibold uppercase tracking-[0.22em] text-slate-600">
          <MailCheck className="h-4 w-4" />
          Auth Recovery
        </div>
        <h1 className="mt-6 text-4xl font-light tracking-[-0.04em] text-slate-950">
          Reset your workspace password
        </h1>
        <p className="mt-4 text-base leading-7 text-slate-600">
          Enter the email tied to your account. We&apos;ll prepare a secure password reset flow
          without exposing tenant information.
        </p>

        <form className="mt-8 space-y-5" onSubmit={handleSubmit}>
          <label className="block space-y-3">
            <span className="text-sm font-semibold uppercase tracking-[0.05em] text-slate-700">
              Work Email
            </span>
            <input
              className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-5 py-4 text-base text-slate-900 outline-none transition focus:border-sky-700 focus:bg-white focus:ring-4 focus:ring-sky-700/10"
              onChange={(event) => setEmail(event.target.value)}
              placeholder="you@company.com"
              type="email"
              value={email}
            />
          </label>

          {error ? (
            <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
              {error}
            </div>
          ) : null}

          {success ? (
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
              <p>{success}</p>
              {recoveryLink ? (
                <Link className="mt-3 inline-flex font-semibold text-emerald-800 underline" href={recoveryLink}>
                  Open reset link
                </Link>
              ) : null}
            </div>
          ) : null}

          <button
            className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-slate-950 px-5 py-4 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60"
            disabled={submitting || !email.trim()}
            type="submit"
          >
            {submitting ? 'Preparing recovery...' : 'Send recovery link'}
            {!submitting ? <ArrowRight className="h-4 w-4" /> : null}
          </button>
        </form>

        <div className="mt-6 text-sm text-slate-500">
          <Link className="font-semibold text-sky-700 hover:text-sky-800" href="/login">
            Back to login
          </Link>
        </div>
      </div>
    </div>
  );
}
