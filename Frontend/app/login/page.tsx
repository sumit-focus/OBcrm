'use client';

import React, { useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  AlertCircle,
  ArrowRight,
  Building2,
  Eye,
  EyeOff,
  KeyRound,
  ShieldCheck,
} from 'lucide-react';
import PortalShell from '@/components/portal/PortalShell';
import { useAuth } from '@/context/AuthContext';
import { authAPI, publicAPI } from '@/services/api';
import { getApiErrorMessage } from '@/services/apiUtils';
import { normalizeBranding } from '@/services/branding';

const STORAGE_KEY = 'trust-education-login-preferences';

const initialForm = {
  email: '',
  password: '',
  companyId: '',
};

type SavedLoginPreferences = {
  email?: string;
  companyId?: string;
  remember?: boolean;
};

export default function LoginPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { isAuthenticated, isLoading, login, user } = useAuth();

  const presetCompanyId = useMemo(
    () => searchParams.get('companyId') || '',
    [searchParams]
  );
  const presetEmail = useMemo(
    () => searchParams.get('email') || '',
    [searchParams]
  );

  const [form, setForm] = useState({
    ...initialForm,
    email: presetEmail,
    companyId: presetCompanyId,
  });

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [branding, setBranding] = useState<any>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [rememberLogin, setRememberLogin] = useState(true);

  const normalizedCompanyId = useMemo(
    () => form.companyId.trim(),
    [form.companyId]
  );

  const showInactiveWorkspaceState =
    Boolean(normalizedCompanyId) && /company is inactive/i.test(error);

  useEffect(() => {
    try {
      const raw =
        typeof window !== 'undefined'
          ? window.localStorage.getItem(STORAGE_KEY)
          : null;

      if (!raw) return;

      const saved: SavedLoginPreferences = JSON.parse(raw);

      setRememberLogin(Boolean(saved.remember));

      setForm((current) => ({
        ...current,
        email: current.email || saved.email || presetEmail,
        companyId: current.companyId || saved.companyId || presetCompanyId,
      }));
    } catch {
      // ignore bad local storage
    }
  }, [presetCompanyId, presetEmail]);

  useEffect(() => {
    if (!isLoading && isAuthenticated && user) {
      if (user.role === 'super_admin') {
        router.replace('/platform/dashboard');
      } else {
        router.replace('/tenant/dashboard');
      }
    }
  }, [isAuthenticated, isLoading, router, user]);

  useEffect(() => {
    if (!presetCompanyId && !presetEmail) {
      return;
    }

    setForm((current) => ({
      ...current,
      email: current.email || presetEmail,
      companyId: current.companyId || presetCompanyId,
    }));
  }, [presetCompanyId, presetEmail]);

  useEffect(() => {
    if (!/^[a-f\d]{24}$/i.test(normalizedCompanyId)) {
      setBranding(null);
      return;
    }

    let active = true;

    publicAPI
      .getBranding({ companyId: normalizedCompanyId })
      .then((response) => {
        if (!active) return;
        setBranding(normalizeBranding(response.data?.data?.branding || {}));
      })
      .catch(() => {
        if (active) setBranding(null);
      });

    return () => {
      active = false;
    };
  }, [normalizedCompanyId]);

  const handleChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = event.target;

    setForm((current) => ({
      ...current,
      [name]: value,
    }));
  };

  const persistLoginPreferences = () => {
    if (typeof window === 'undefined') return;

    if (!rememberLogin) {
      window.localStorage.removeItem(STORAGE_KEY);
      return;
    }

    const payload: SavedLoginPreferences = {
      email: form.email.trim(),
      companyId: normalizedCompanyId,
      remember: true,
    };

    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitting(true);
    setError('');

    try {
      const response = await authAPI.login({
        email: form.email.trim(),
        password: form.password,
        ...(normalizedCompanyId ? { companyId: normalizedCompanyId } : {}),
      });

      const payload = response?.data?.data || {};
      const authenticatedUser = await login(payload);

      persistLoginPreferences();

      const role =
        authenticatedUser?.role ||
        payload?.user?.role ||
        payload?.role;

      if (role === 'super_admin') {
        router.push('/platform/dashboard');
      } else {
        router.push('/tenant/dashboard');
      }
    } catch (requestError: unknown) {
      if (axios.isAxiosError(requestError)) {
        console.error(requestError.response?.data || requestError.message);
      } else {
        console.error(requestError);
      }

      setError(
        getApiErrorMessage(requestError, 'Login failed. Please try again.')
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <PortalShell
      branding={branding}
      eyebrow="Secure Workspace Login"
      title="Run the tenant workspace with confidence"
      description="Access your live operating workspace for counselling, applications, documents, billing, and tenant-safe execution."
      aside={
        <div className="grid gap-4 sm:grid-cols-2">
          {[
            [
              'Tenant-safe authentication',
              'Every session stays scoped to the correct company and workspace boundary.',
            ],
            [
              'Invite-aware sign-in',
              'Tenant-specific invite links can preselect the exact tenant context when duplicate emails exist.',
            ],
            [
              'HttpOnly session cookies',
              'Authentication stays server-backed and works with secure tenant redirects.',
            ],
            [
              'Operational routing',
              'Once signed in, you land in the correct tenant or platform workspace automatically.',
            ],
          ].map(([title, detail]) => (
            <div
              key={title}
              className="rounded-[1.4rem] border border-white/10 bg-white/8 p-4"
            >
              <p className="text-sm font-semibold text-white">{title}</p>
              <p className="mt-2 text-sm leading-6 text-slate-100/80">
                {detail}
              </p>
            </div>
          ))}
        </div>
      }
    >
      <div className="inline-flex items-center gap-2 rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold uppercase tracking-[0.22em] text-slate-600">
        <KeyRound className="h-4 w-4" />
        Workspace Access
      </div>

      <form className="mt-6 space-y-5" onSubmit={handleSubmit}>
        {branding ? (
          <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-4 text-sm text-slate-600">
            <div className="flex items-start gap-3">
              <Building2 className="mt-0.5 h-4 w-4 flex-shrink-0 text-slate-500" />
              <div>
                <p className="font-semibold text-slate-900">
                  Tenant workspace detected: {branding.companyName}
                </p>
                <p className="mt-1 leading-6">
                  This login session will be scoped to the tenant from your
                  invite or tenant-specific access link.
                </p>
              </div>
            </div>
          </div>
        ) : null}

        <label className="block space-y-2">
          <span className="text-sm font-semibold text-slate-700">Email</span>
          <input
            autoComplete="username"
            className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-900 outline-none transition focus:border-sky-500 focus:bg-white"
            name="email"
            onChange={handleChange}
            placeholder="you@company.com"
            type="email"
            value={form.email}
          />
        </label>

        <label className="block space-y-2">
          <span className="text-sm font-semibold text-slate-700">Password</span>
          <div className="relative">
            <input
              autoComplete="current-password"
              className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 pr-12 text-sm text-slate-900 outline-none transition focus:border-sky-500 focus:bg-white"
              name="password"
              onChange={handleChange}
              placeholder="Enter your secure password"
              type={showPassword ? 'text' : 'password'}
              value={form.password}
            />
            <button
              type="button"
              onClick={() => setShowPassword((current) => !current)}
              className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-1 text-slate-500 transition hover:bg-slate-100 hover:text-slate-700"
              aria-label={showPassword ? 'Hide password' : 'Show password'}
            >
              {showPassword ? (
                <EyeOff className="h-4 w-4" />
              ) : (
                <Eye className="h-4 w-4" />
              )}
            </button>
          </div>
        </label>

        <label className="block space-y-2">
          <span className="text-sm font-semibold text-slate-700">
            Tenant ID (optional)
          </span>
          <input
            autoComplete="organization"
            className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-900 outline-none transition focus:border-sky-500 focus:bg-white"
            name="companyId"
            onChange={handleChange}
            placeholder="Paste companyId if your invite prefilled it"
            value={form.companyId}
          />
        </label>

        <label className="flex items-center gap-3 text-sm text-slate-600">
          <input
            checked={rememberLogin}
            onChange={(event) => setRememberLogin(event.target.checked)}
            type="checkbox"
            className="h-4 w-4 rounded border-slate-300 text-sky-600 focus:ring-sky-500"
          />
          <span>Remember email and workspace on this device</span>
        </label>

        {error ? (
          <div className="flex items-start gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            <AlertCircle className="mt-0.5 h-4 w-4 flex-shrink-0" />
            <span>{error}</span>
          </div>
        ) : null}

        {showInactiveWorkspaceState ? (
          <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-4 text-sm text-amber-900">
            <p className="font-semibold">
              {branding?.companyName || 'This tenant workspace'} is waiting for
              activation
            </p>
            <p className="mt-2 leading-6">
              Your account may already be set up, but dashboard access is still
              blocked until the platform owner activates this workspace. If you
              reached this page from an invite, keep this tenant-specific login
              link and try again after activation.
            </p>
            <p className="mt-2 leading-6">
              Need help? Contact{' '}
              <span className="font-semibold">
                {branding?.supportEmail || 'your platform support team'}
              </span>
              .
            </p>
          </div>
        ) : null}

        {normalizedCompanyId ? (
          <div className="flex items-start gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
            <ShieldCheck className="mt-0.5 h-4 w-4 flex-shrink-0" />
            <span>
              Tenant-specific sign-in is enabled for this session. If the same
              email exists in more than one tenant, the login will stay pinned
              to this tenant only.
            </span>
          </div>
        ) : null}

        <button
          className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-slate-950 px-4 py-3 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60"
          disabled={submitting || !form.email.trim() || !form.password}
          type="submit"
        >
          {submitting ? 'Authenticating...' : 'Access workspace'}
          {!submitting ? <ArrowRight className="h-4 w-4" /> : null}
        </button>

        <div className="flex items-center justify-between gap-3 text-sm text-slate-500">
          <span>Need access recovery?</span>
          <Link
            className="font-semibold text-sky-700 hover:text-sky-800"
            href="/forgot-password"
          >
            Forgot password
          </Link>
        </div>
      </form>
    </PortalShell>
  );
}