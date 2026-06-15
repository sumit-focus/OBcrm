'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AlertCircle, ArrowRight, ShieldCheck } from 'lucide-react';
import PortalShell from '@/components/portal/PortalShell';
import { portalAPI } from '@/services/api';
import { getApiErrorMessage } from '@/services/apiUtils';

export default function StudentPortalChangePasswordPage() {
  const router = useRouter();
  const [form, setForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');

    if (form.newPassword.length < 8) {
      setError('New password must be at least 8 characters.');
      return;
    }

    if (form.newPassword === form.currentPassword) {
      setError('New password must be different from the current password.');
      return;
    }

    if (form.newPassword !== form.confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setSubmitting(true);

    try {
      await portalAPI.changeStudentPassword({
        currentPassword: form.currentPassword,
        newPassword: form.newPassword,
      });
      setDone(true);
      setTimeout(() => router.replace('/portal/student'), 1500);
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, 'Failed to change password.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <PortalShell
      eyebrow="Student Portal"
      title="Change your password"
      description="Choose a password that is unique to your portal account — at least 8 characters with letters and digits."
    >
      {done ? (
        <div className="flex items-start gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          <ShieldCheck className="mt-0.5 h-4 w-4 flex-shrink-0" />
          <span>Password updated. Redirecting you back to the portal...</span>
        </div>
      ) : (
        <form className="space-y-5" onSubmit={handleSubmit}>
          <label className="block space-y-2">
            <span className="text-sm font-semibold text-slate-700">Current password</span>
            <input
              className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-900 outline-none transition focus:border-sky-500 focus:bg-white"
              onChange={(event) =>
                setForm((current) => ({ ...current, currentPassword: event.target.value }))
              }
              type="password"
              autoComplete="current-password"
              value={form.currentPassword}
            />
          </label>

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
            disabled={
              submitting ||
              !form.currentPassword ||
              !form.newPassword ||
              !form.confirmPassword
            }
            className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-slate-950 px-4 py-3 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting ? 'Saving...' : 'Update password'}
            {!submitting ? <ArrowRight className="h-4 w-4" /> : null}
          </button>

          <p className="text-center text-xs text-slate-500">
            <Link href="/portal/student" className="font-semibold text-sky-700 hover:underline">
              Cancel and return to portal
            </Link>
          </p>
        </form>
      )}
    </PortalShell>
  );
}
