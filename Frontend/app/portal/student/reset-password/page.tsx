'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { AlertCircle, ArrowRight, ShieldCheck } from 'lucide-react';
import PortalShell from '@/components/portal/PortalShell';
import { portalAPI } from '@/services/api';
import { getApiErrorMessage } from '@/services/apiUtils';

export default function StudentPortalResetPasswordPage() {
  const router = useRouter();
  const params = useSearchParams();
  const token = params?.get('token') || '';

  const [form, setForm] = useState({ newPassword: '', confirmPassword: '' });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');

    if (!token) {
      setError('Reset link is missing the token. Please use the link from your email.');
      return;
    }

    if (form.newPassword.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }

    if (form.newPassword !== form.confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setSubmitting(true);

    try {
      await portalAPI.resetStudentPassword({
        token,
        newPassword: form.newPassword,
      });
      setDone(true);
      setTimeout(() => router.replace('/portal/student/login'), 2500);
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, 'Failed to reset password.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <PortalShell
      eyebrow="Student Portal"
      title="Choose a new password"
      description="Pick a strong password — at least 8 characters with letters and digits. After saving you will need to sign in again."
    >
      {done ? (
        <div className="space-y-4">
          <div className="flex items-start gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
            <ShieldCheck className="mt-0.5 h-4 w-4 flex-shrink-0" />
            <span>Password updated. Redirecting you to sign in...</span>
          </div>
        </div>
      ) : (
        <form className="space-y-5" onSubmit={handleSubmit}>
          {!token ? (
            <div className="flex items-start gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
              <AlertCircle className="mt-0.5 h-4 w-4 flex-shrink-0" />
              <span>
                This page expects a reset token in the URL. Please open the link from your email,
                or <Link href="/portal/student/forgot-password" className="underline">request a new one</Link>.
              </span>
            </div>
          ) : null}

          <label className="block space-y-2">
            <span className="text-sm font-semibold text-slate-700">New password</span>
            <input
              className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-900 outline-none transition focus:border-sky-500 focus:bg-white"
              onChange={(event) =>
                setForm((current) => ({ ...current, newPassword: event.target.value }))
              }
              type="password"
              autoComplete="new-password"
              minLength={8}
              value={form.newPassword}
            />
          </label>

          <label className="block space-y-2">
            <span className="text-sm font-semibold text-slate-700">Confirm new password</span>
            <input
              className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-900 outline-none transition focus:border-sky-500 focus:bg-white"
              onChange={(event) =>
                setForm((current) => ({ ...current, confirmPassword: event.target.value }))
              }
              type="password"
              autoComplete="new-password"
              minLength={8}
              value={form.confirmPassword}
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
            disabled={submitting || !token || !form.newPassword || !form.confirmPassword}
            className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-slate-950 px-4 py-3 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting ? 'Saving...' : 'Set new password'}
            {!submitting ? <ArrowRight className="h-4 w-4" /> : null}
          </button>
        </form>
      )}
    </PortalShell>
  );
}
