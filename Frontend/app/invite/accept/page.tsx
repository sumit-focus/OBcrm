'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Clock3,
  KeyRound,
  LifeBuoy,
  ShieldCheck,
} from 'lucide-react';
import PortalShell from '@/components/portal/PortalShell';
import { useAuth } from '@/context/AuthContext';
import { authAPI, publicAPI } from '@/services/api';
import { getApiErrorMessage } from '@/services/apiUtils';
import { normalizeBranding } from '@/services/branding';
import { getDefaultWorkspacePath } from '@/apps/shared/routing';

type InviteIssue = {
  state: string;
  message: string;
  companyId?: string;
  tenantName?: string;
  supportEmail?: string;
  loginUrl?: string;
  expiresAt?: string;
  usedAt?: string;
  workspaceState?: string;
  workspaceIsActive?: boolean;
  pauseReason?: string;
  branding?: Record<string, unknown> | null;
};

type ActivationState = {
  requiresActivation: boolean;
  companyId?: string;
  tenantName?: string;
  supportEmail?: string;
  loginUrl?: string;
  workspaceState?: string;
  pauseReason?: string;
};

const buildInviteIssue = (
  requestError: unknown,
  fallback: string,
  overrides: Partial<InviteIssue> = {}
): InviteIssue => {
  const payload =
    typeof requestError === 'object' && requestError !== null
      ? ((requestError as any)?.response?.data?.error as Record<string, any>) || {}
      : {};

  return {
    state: String(payload.state || overrides.state || 'invalid'),
    message: getApiErrorMessage(requestError, fallback),
    companyId: payload.companyId || overrides.companyId,
    tenantName: payload.tenantName || overrides.tenantName,
    supportEmail: payload.supportEmail || overrides.supportEmail,
    loginUrl: payload.loginUrl || overrides.loginUrl,
    expiresAt: payload.expiresAt || overrides.expiresAt,
    usedAt: payload.usedAt || overrides.usedAt,
    workspaceState: payload.workspaceState || overrides.workspaceState,
    workspaceIsActive:
      typeof payload.workspaceIsActive === 'boolean'
        ? payload.workspaceIsActive
        : overrides.workspaceIsActive,
    pauseReason: payload.pauseReason || overrides.pauseReason,
    branding: payload.branding || overrides.branding || null,
  };
};

const getIssueHeadline = (issue: InviteIssue) => {
  if (issue.state === 'expired') {
    return 'This invite has expired';
  }

  if (issue.state === 'used') {
    return 'This invite was already used';
  }

  if (issue.state === 'replaced') {
    return 'A newer invite has already been issued';
  }

  return 'This invite cannot be activated';
};

export default function AcceptInvitePage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { isAuthenticated, isLoading, login, user } = useAuth();
  const tokenFromUrl = useMemo(() => searchParams.get('token') || '', [searchParams]);
  const companyIdFromUrl = useMemo(() => searchParams.get('companyId') || '', [searchParams]);
  const [token, setToken] = useState(tokenFromUrl);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loadingInvite, setLoadingInvite] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [inviteIssue, setInviteIssue] = useState<InviteIssue | null>(null);
  const [activationState, setActivationState] = useState<ActivationState | null>(null);
  const [inviteContext, setInviteContext] = useState<any>(null);
  const [branding, setBranding] = useState<any>(null);

  const supportEmail =
    inviteContext?.supportEmail ||
    activationState?.supportEmail ||
    inviteIssue?.supportEmail ||
    branding?.supportEmail ||
    'your platform support team';

  const loginHref = useMemo(() => {
    if (activationState?.loginUrl) {
      return activationState.loginUrl;
    }

    if (inviteIssue?.loginUrl) {
      return inviteIssue.loginUrl;
    }

    if (inviteContext?.companyId) {
      return `/login?companyId=${encodeURIComponent(inviteContext.companyId)}`;
    }

    if (inviteIssue?.companyId) {
      return `/login?companyId=${encodeURIComponent(inviteIssue.companyId)}`;
    }

    if (companyIdFromUrl) {
      return `/login?companyId=${encodeURIComponent(companyIdFromUrl)}`;
    }

    return '/login';
  }, [
    activationState?.loginUrl,
    companyIdFromUrl,
    inviteContext?.companyId,
    inviteIssue?.companyId,
    inviteIssue?.loginUrl,
  ]);

  useEffect(() => {
    if (!isLoading && isAuthenticated) {
      router.replace(getDefaultWorkspacePath(user));
    }
  }, [isAuthenticated, isLoading, router, user]);

  useEffect(() => {
    setToken(tokenFromUrl);
  }, [tokenFromUrl]);

  useEffect(() => {
    if (!/^[a-f\d]{24}$/i.test(companyIdFromUrl)) {
      return;
    }

    let active = true;

    publicAPI
      .getBranding({ companyId: companyIdFromUrl })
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
  }, [companyIdFromUrl]);

  useEffect(() => {
    if (!token.trim()) {
      setLoadingInvite(false);
      setInviteContext(null);
      setInviteIssue({
        state: 'invalid',
        message: 'The invite link is missing its activation token.',
        companyId: companyIdFromUrl || undefined,
      });
      return;
    }

    let active = true;
    setLoadingInvite(true);
    setFormError('');
    setInviteIssue(null);
    setActivationState(null);

    authAPI
      .validateInvite({ token: token.trim() })
      .then((response) => {
        if (!active) {
          return;
        }

        const payload = response.data?.data || null;
        setInviteContext(payload);
        setBranding(normalizeBranding(payload?.branding || {}));
      })
      .catch((requestError) => {
        if (!active) {
          return;
        }

        const issue = buildInviteIssue(
          requestError,
          'This invite link is invalid or has expired.',
          {
            companyId: companyIdFromUrl || undefined,
          }
        );

        setInviteContext(null);
        setInviteIssue(issue);
        if (issue.branding) {
          setBranding(normalizeBranding(issue.branding));
        }
      })
      .finally(() => {
        if (active) {
          setLoadingInvite(false);
        }
      });

    return () => {
      active = false;
    };
  }, [companyIdFromUrl, token]);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError('');
    setInviteIssue(null);
    setActivationState(null);

    if (!token.trim()) {
      setFormError('The invite token is missing.');
      return;
    }

    if (!password || !confirmPassword) {
      setFormError('Password and confirmation are required.');
      return;
    }

    if (password !== confirmPassword) {
      setFormError('Passwords do not match.');
      return;
    }

    setSubmitting(true);

    try {
      const response = await authAPI.acceptInvite({
        token: token.trim(),
        password,
      });
      const payload = response.data?.data || {};

      if (payload.requiresActivation) {
        setActivationState(payload);
        setPassword('');
        setConfirmPassword('');
        return;
      }

      const authenticatedUser = await login(payload);
      router.replace(payload.redirectPath || getDefaultWorkspacePath(authenticatedUser));
    } catch (requestError) {
      const issue = buildInviteIssue(
        requestError,
        'Failed to activate the tenant admin invite.',
        {
          companyId: inviteContext?.companyId || companyIdFromUrl || undefined,
          tenantName: inviteContext?.tenantName,
          supportEmail: inviteContext?.supportEmail,
          loginUrl: inviteContext?.loginUrl,
          workspaceState: inviteContext?.workspaceState,
          workspaceIsActive: inviteContext?.workspaceIsActive,
          pauseReason: inviteContext?.pauseReason,
          branding: inviteContext?.branding,
        }
      );

      if (['expired', 'used', 'replaced', 'invalid'].includes(issue.state)) {
        setInviteContext(null);
        setInviteIssue(issue);
      } else {
        setFormError(issue.message);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <PortalShell
      branding={branding}
      eyebrow="Tenant Admin Invite"
      title="Activate your tenant workspace"
      description="Set a secure password, confirm the tenant identity, and continue into the correct workspace without crossing tenant boundaries."
      aside={
        <div className="grid gap-4 sm:grid-cols-2">
          {[
            ['One-time secure invite', 'This activation link is token-based, expires automatically, and cannot be reused after acceptance.'],
            ['Correct tenant routing', 'The invite is bound to the tenant and logs you into the right workspace after activation.'],
            ['Recovery guidance built in', 'Expired, used, replaced, and invalid invites now point you to the right next step instead of a dead end.'],
            ['Workspace activation clarity', 'If the workspace is still inactive, you can set your password safely and wait for platform activation.'],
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
        <KeyRound className="h-4 w-4" />
        Activation Flow
      </div>

      {loadingInvite ? (
        <div className="mt-6 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-5 text-sm text-slate-600">
          Validating your invite link...
        </div>
      ) : null}

      {!loadingInvite && inviteIssue ? (
        <div className="mt-6 space-y-4">
          <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-4 text-sm text-rose-700">
            <div className="flex items-start gap-3">
              <AlertCircle className="mt-0.5 h-4 w-4 flex-shrink-0" />
              <div>
                <p className="font-semibold text-rose-900">{getIssueHeadline(inviteIssue)}</p>
                <p className="mt-2 leading-6">{inviteIssue.message}</p>
                {inviteIssue.expiresAt ? (
                  <p className="mt-2 leading-6">
                    Expired on {new Date(inviteIssue.expiresAt).toLocaleString()}.
                  </p>
                ) : null}
                {inviteIssue.usedAt ? (
                  <p className="mt-2 leading-6">
                    Activated on {new Date(inviteIssue.usedAt).toLocaleString()}.
                  </p>
                ) : null}
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-4 text-sm text-slate-600">
            <p className="font-semibold text-slate-900">Recommended next step</p>
            <p className="mt-2 leading-6">
              {inviteIssue.state === 'used'
                ? 'Sign in with the tenant-specific login link. If you no longer remember your password, use password recovery instead of the activation link.'
                : inviteIssue.state === 'replaced'
                  ? 'Use the newest invite email from your platform owner. Older invite links are intentionally retired when a new secure invite is issued.'
                  : 'Return to the tenant login page and contact support for a fresh invite if you still need first-time access.'}
            </p>
            {inviteIssue.workspaceState === 'awaiting_activation' ? (
              <div className="mt-4 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-amber-800">
                <div className="flex items-start gap-3">
                  <Clock3 className="mt-0.5 h-4 w-4 flex-shrink-0" />
                  <span>
                    This workspace is still waiting for platform activation. Even with a fresh invite,
                    dashboard access will begin only after the platform owner activates the tenant.
                  </span>
                </div>
              </div>
            ) : null}
            <div className="mt-4 flex flex-wrap gap-3">
              <Link
                className="inline-flex items-center gap-2 rounded-2xl bg-slate-950 px-4 py-3 text-sm font-semibold text-white transition hover:bg-slate-800"
                href={loginHref}
              >
                Go to login
                <ArrowRight className="h-4 w-4" />
              </Link>
              {inviteIssue.state === 'used' ? (
                <Link
                  className="inline-flex items-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-100"
                  href="/forgot-password"
                >
                  Recover password
                </Link>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}

      {!loadingInvite && !inviteIssue && inviteContext ? (
        <form className="mt-6 space-y-5" onSubmit={handleSubmit}>
          <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-4 text-sm text-slate-600">
            <div className="flex items-start gap-3">
              <ShieldCheck className="mt-0.5 h-4 w-4 flex-shrink-0 text-slate-500" />
              <div>
                <p className="font-semibold text-slate-900">
                  Activating {inviteContext.tenantName}
                </p>
                <p className="mt-1 leading-6">
                  Role: <span className="font-semibold">{inviteContext.role}</span>
                  {' '}| Email: <span className="font-semibold">{inviteContext.email}</span>
                </p>
                <p className="mt-1 leading-6">
                  Invite expires on{' '}
                  <span className="font-semibold">
                    {new Date(inviteContext.expiresAt).toLocaleString()}
                  </span>
                </p>
              </div>
            </div>
          </div>

          {!inviteContext.workspaceIsActive ? (
            <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-4 text-sm text-amber-900">
              <div className="flex items-start gap-3">
                <Clock3 className="mt-0.5 h-4 w-4 flex-shrink-0" />
                <div>
                  <p className="font-semibold">This workspace is waiting for activation</p>
                  <p className="mt-2 leading-6">
                    You can still set your password now so your first login is ready. Dashboard
                    access will begin once the platform owner activates the workspace.
                  </p>
                  {inviteContext.pauseReason ? (
                    <p className="mt-2 leading-6">
                      Current workspace note: <span className="font-semibold">{inviteContext.pauseReason}</span>
                    </p>
                  ) : null}
                </div>
              </div>
            </div>
          ) : null}

          {activationState ? (
            <div className="space-y-4">
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-4 text-sm text-emerald-800">
                <div className="flex items-start gap-3">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 flex-shrink-0" />
                  <div>
                    <p className="font-semibold text-emerald-900">Password saved successfully</p>
                    <p className="mt-2 leading-6">
                      {activationState.tenantName || inviteContext.tenantName} is still waiting for
                      platform activation, so no dashboard session was created yet.
                    </p>
                    {activationState.pauseReason ? (
                      <p className="mt-2 leading-6">
                        Workspace note: <span className="font-semibold">{activationState.pauseReason}</span>
                      </p>
                    ) : null}
                  </div>
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-4 text-sm text-slate-600">
                <p className="font-semibold text-slate-900">What happens next</p>
                <p className="mt-2 leading-6">
                  Your account is ready. Once the platform owner activates the workspace, return to
                  the tenant-specific login page and sign in with the password you just created.
                </p>
                <div className="mt-4 flex flex-wrap gap-3">
                  <Link
                    className="inline-flex items-center gap-2 rounded-2xl bg-slate-950 px-4 py-3 text-sm font-semibold text-white transition hover:bg-slate-800"
                    href={loginHref}
                  >
                    Tenant login
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </div>
              </div>
            </div>
          ) : (
            <>
              <label className="block space-y-2">
                <span className="text-sm font-semibold text-slate-700">Create password</span>
                <input
                  className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-900 outline-none transition focus:border-sky-500 focus:bg-white"
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="Create a strong password"
                  type="password"
                  value={password}
                />
              </label>

              <label className="block space-y-2">
                <span className="text-sm font-semibold text-slate-700">Confirm password</span>
                <input
                  className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-900 outline-none transition focus:border-sky-500 focus:bg-white"
                  onChange={(event) => setConfirmPassword(event.target.value)}
                  placeholder="Repeat the password"
                  type="password"
                  value={confirmPassword}
                />
              </label>

              {formError ? (
                <div className="flex items-start gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-4 text-sm text-rose-700">
                  <AlertCircle className="mt-0.5 h-4 w-4 flex-shrink-0" />
                  <span>{formError}</span>
                </div>
              ) : null}

              <button
                className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-slate-950 px-4 py-3 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60"
                disabled={submitting || !password || !confirmPassword}
                type="submit"
              >
                {submitting ? 'Activating workspace...' : 'Set password and continue'}
                {!submitting ? <ArrowRight className="h-4 w-4" /> : null}
              </button>
            </>
          )}

          <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-4 text-sm text-slate-600">
            <div className="flex items-start gap-3">
              <LifeBuoy className="mt-0.5 h-4 w-4 flex-shrink-0 text-slate-500" />
              <span>
                Need help? Contact <span className="font-semibold text-slate-900">{supportEmail}</span>.
                You can also return to <Link className="font-semibold text-sky-700 hover:text-sky-800" href={loginHref}>tenant login</Link> if you already have access.
              </span>
            </div>
          </div>
        </form>
      ) : null}
    </PortalShell>
  );
}
