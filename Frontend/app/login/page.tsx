'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AlertCircle, ArrowRight, Building2, KeyRound } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { authAPI } from '@/services/api';
import { getApiErrorMessage } from '@/services/apiUtils';
import { getDefaultWorkspacePath } from '@/apps/shared/routing';

const initialForm = {
  email: '',
  password: '',
};

export default function LoginPage() {
  const router = useRouter();
  const { isAuthenticated, isLoading, login, user } = useAuth();
  const [form, setForm] = useState(initialForm);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isLoading && isAuthenticated) {
      router.replace(getDefaultWorkspacePath(user));
    }
  }, [isAuthenticated, isLoading, router, user]);

  const handleChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = event.target;
    setForm((current) => ({
      ...current,
      [name]: value,
    }));
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!form.email.trim() || !form.password) {
      setError('Email and password are required to continue.');
      return;
    }

    setSubmitting(true);
    setError('');

    try {
      const response = await authAPI.login({
        email: form.email.trim(),
        password: form.password,
      });
      const payload = response?.data?.data || {};
      const nextUser = payload?.user || null;

      await login(payload);
      router.replace(getDefaultWorkspacePath(nextUser));
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, 'Login failed. Please try again.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[radial-gradient(circle_at_top,rgba(15,23,42,0.06),transparent_35%),linear-gradient(180deg,#f8fafc_0%,#e2e8f0_100%)] px-4 py-10">
      <div className="mx-auto grid min-h-[calc(100vh-5rem)] max-w-6xl items-center gap-8 lg:grid-cols-[1.05fr_0.95fr]">
        <section className="hidden rounded-[2rem] border border-slate-200 bg-[linear-gradient(160deg,#0f172a_0%,#1e293b_55%,#0f766e_100%)] p-10 text-white shadow-[0_28px_80px_rgba(15,23,42,0.22)] lg:block">
          <div className="inline-flex items-center gap-3 rounded-full border border-white/15 bg-white/5 px-4 py-2 text-xs font-semibold uppercase tracking-[0.24em] text-slate-100/90">
            <Building2 className="h-4 w-4" />
            Trust Education CRM
          </div>
          <h1 className="mt-8 max-w-lg text-4xl font-semibold tracking-[-0.04em]">
            One workspace for leads, follow-ups, students, applications, and tenant operations.
          </h1>
          <p className="mt-5 max-w-xl text-sm leading-7 text-slate-200/85">
            Sign in to continue managing counselling workflow, student progression, application handling,
            and operational visibility inside the right tenant or platform workspace.
          </p>
          <div className="mt-10 grid gap-4 sm:grid-cols-2">
            {[
              ['Lead to student flow', 'Move intake into counselling, conversion, and application stages.'],
              ['Role-safe visibility', 'Each user lands in the right workspace with scoped access.'],
              ['Tenant-safe operations', 'Data stays isolated while dashboards remain connected.'],
              ['Daily execution', 'Follow-up pressure, queues, and alerts remain visible after sign-in.'],
            ].map(([title, detail]) => (
              <div key={title} className="rounded-[1.5rem] border border-white/10 bg-white/5 p-4">
                <p className="text-sm font-semibold text-white">{title}</p>
                <p className="mt-2 text-sm leading-6 text-slate-200/80">{detail}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="mx-auto w-full max-w-md rounded-[2rem] border border-slate-200 bg-white p-8 shadow-[0_24px_70px_rgba(15,23,42,0.12)] sm:p-10">
          <div className="inline-flex items-center gap-2 rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold uppercase tracking-[0.22em] text-slate-600">
            <KeyRound className="h-4 w-4" />
            Secure Login
          </div>
          <h2 className="mt-6 text-3xl font-semibold tracking-[-0.04em] text-slate-950">
            Sign in
          </h2>
          <p className="mt-3 text-sm leading-6 text-slate-500">
            Use your assigned workspace email and password. You&apos;ll be redirected to the correct tenant or platform console after authentication.
          </p>

          <form className="mt-8 space-y-5" onSubmit={handleSubmit}>
            <label className="block space-y-2">
              <span className="text-sm font-semibold text-slate-700">Email</span>
              <input
                autoComplete="email"
                className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-900 outline-none transition focus:border-teal-500 focus:bg-white"
                name="email"
                onChange={handleChange}
                placeholder="you@company.com"
                type="email"
                value={form.email}
              />
            </label>

            <label className="block space-y-2">
              <span className="text-sm font-semibold text-slate-700">Password</span>
              <input
                autoComplete="current-password"
                className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-900 outline-none transition focus:border-teal-500 focus:bg-white"
                name="password"
                onChange={handleChange}
                placeholder="Enter your password"
                type="password"
                value={form.password}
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
              disabled={submitting}
              type="submit"
            >
              {submitting ? 'Signing in...' : 'Continue to workspace'}
              {!submitting ? <ArrowRight className="h-4 w-4" /> : null}
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}
