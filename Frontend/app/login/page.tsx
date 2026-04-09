'use client';

import React, { useEffect, useState } from 'react';
import axios from 'axios';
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
    setSubmitting(true);
    setError('');

    console.log('LOGIN REQUEST START');

    try {
      const response = await authAPI.login({
        email: form.email.trim(),
        password: form.password,
      });

      console.log('LOGIN RESPONSE', response.data);

      const payload = response?.data?.data || {};
      const loggedInUser = payload?.user || null;

      await login(payload);
      router.replace(getDefaultWorkspacePath(loggedInUser));
    } catch (requestError: unknown) {
      if (axios.isAxiosError(requestError)) {
        console.error('LOGIN ERROR', requestError.response?.data || requestError.message);
      } else {
        console.error('LOGIN ERROR', requestError);
      }

      setError(getApiErrorMessage(requestError, 'Login failed. Please try again.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-slate-100 px-4 py-8 sm:py-12">
      <div className="mx-auto grid min-h-[calc(100vh-4rem)] max-w-7xl items-center gap-8 lg:grid-cols-[1.1fr_0.9fr]">
        <section className="hidden rounded-[2.5rem] border border-slate-200/60 bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 p-12 text-white shadow-[0_32px_96px_rgba(15,23,42,0.28)] lg:block">
          <div className="inline-flex items-center gap-3 rounded-full border border-white/20 bg-white/8 backdrop-blur-sm px-5 py-3 text-xs font-semibold uppercase tracking-[0.3em] text-slate-200">
            <Building2 className="h-5 w-5" />
            Trust Education CRM
          </div>
          <h1 className="mt-10 max-w-lg text-5xl font-light tracking-[-0.06em] leading-[1.1] text-white">
            Enterprise Education Management
          </h1>
          <p className="mt-6 max-w-xl text-lg leading-8 text-slate-300/90 font-light">
            Streamline your counselling workflow, student progression, and operational excellence with our trusted CRM platform.
          </p>
          <div className="mt-12 space-y-4">
            {[
              ['Complete Student Lifecycle', 'From lead acquisition to enrollment and beyond'],
              ['Multi-Tenant Architecture', 'Secure data isolation with unified oversight'],
              ['Role-Based Access Control', 'Precision permissions for every team member'],
              ['Real-Time Analytics', 'Actionable insights for strategic decisions'],
            ].map(([title, detail]) => (
              <div key={title} className="flex items-start gap-4 rounded-2xl border border-white/10 bg-white/5 backdrop-blur-sm p-5">
                <div className="mt-1 h-2 w-2 rounded-full bg-emerald-400" />
                <div>
                  <p className="text-base font-medium text-white">{title}</p>
                  <p className="mt-1 text-sm leading-6 text-slate-300/80">{detail}</p>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="mx-auto w-full max-w-lg rounded-[2.5rem] border border-slate-200/60 bg-white/95 backdrop-blur-sm p-10 shadow-[0_32px_96px_rgba(15,23,42,0.12)] sm:p-12">
          <div className="text-center mb-8">
            <div className="inline-flex items-center gap-3 rounded-full bg-slate-100 px-4 py-2 text-xs font-semibold uppercase tracking-[0.24em] text-slate-600">
              <KeyRound className="h-4 w-4" />
              Secure Portal
            </div>
            <h2 className="mt-6 text-4xl font-light tracking-[-0.04em] text-slate-900">
              Welcome Back
            </h2>
            <p className="mt-4 text-base leading-7 text-slate-600 font-light">
              Access your workspace with your company credentials
            </p>
          </div>

          <form className="mt-8 space-y-6" onSubmit={handleSubmit}>
            <label className="block space-y-3">
              <span className="text-sm font-semibold text-slate-700 uppercase tracking-[0.05em]">Email Address</span>
              <input
                autoComplete="email"
                className="w-full rounded-2xl border border-slate-200/60 bg-slate-50/50 px-5 py-4 text-base text-slate-900 outline-none transition-all duration-200 focus:border-[#113a63] focus:bg-white focus:ring-4 focus:ring-[#113a63]/10 placeholder:text-slate-400"
                name="email"
                onChange={handleChange}
                placeholder="Enter your work email"
                type="email"
                value={form.email}
              />
            </label>

            <label className="block space-y-3">
              <span className="text-sm font-semibold text-slate-700 uppercase tracking-[0.05em]">Password</span>
              <input
                autoComplete="current-password"
                className="w-full rounded-2xl border border-slate-200/60 bg-slate-50/50 px-5 py-4 text-base text-slate-900 outline-none transition-all duration-200 focus:border-[#113a63] focus:bg-white focus:ring-4 focus:ring-[#113a63]/10 placeholder:text-slate-400"
                name="password"
                onChange={handleChange}
                placeholder="Enter your secure password"
                type="password"
                value={form.password}
              />
            </label>

            {error ? (
              <div className="flex items-start gap-4 rounded-2xl border border-rose-200/60 bg-rose-50/80 backdrop-blur-sm px-5 py-4 text-sm text-rose-800 shadow-sm">
                <AlertCircle className="mt-0.5 h-5 w-5 flex-shrink-0 text-rose-600" />
                <div>
                  <p className="font-semibold text-rose-900">Authentication Failed</p>
                  <p className="mt-1 text-rose-700">{error}</p>
                </div>
              </div>
            ) : null}

            <button
              className="inline-flex w-full items-center justify-center gap-3 rounded-2xl bg-gradient-to-r from-slate-900 to-slate-800 px-6 py-4 text-base font-semibold text-white shadow-lg transition-all duration-200 hover:from-slate-800 hover:to-slate-700 hover:shadow-xl focus:outline-none focus:ring-4 focus:ring-slate-500/20 disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:from-slate-900 disabled:hover:to-slate-800"
              disabled={submitting || !form.email.trim() || !form.password}
              type="submit"
            >
              {submitting ? (
                <>
                  <div className="h-5 w-5 animate-spin rounded-full border-2 border-white/30 border-t-white" />
                  Authenticating...
                </>
              ) : (
                <>
                  Access Workspace
                  <ArrowRight className="h-5 w-5" />
                </>
              )}
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}
