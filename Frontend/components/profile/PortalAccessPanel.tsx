'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  Copy,
  KeyRound,
  MailCheck,
  MailWarning,
  RefreshCcw,
  ShieldCheck,
  ShieldOff,
} from 'lucide-react';
import { portalAPI } from '@/services/api';
import { getApiErrorMessage } from '@/services/apiUtils';

interface Props {
  studentId: string;
  studentEmail?: string;
}

type Status = {
  hasAccess: boolean;
  credentialId?: string;
  username?: string;
  email?: string;
  isActive?: boolean;
  isDisabled?: boolean;
  isLocked?: boolean;
  mustChangePassword?: boolean;
  lastLoginAt?: string | null;
  credentialsSentAt?: string | null;
  passwordChangedAt?: string | null;
  disabledAt?: string | null;
  createdAt?: string | null;
};

type Issued = {
  username: string;
  password: string;
  email: string;
  emailDelivered: boolean;
  emailError?: string | null;
};

const formatDate = (value?: string | null) =>
  value ? new Date(value).toLocaleString() : '—';

const PortalAccessPanel: React.FC<Props> = ({ studentId, studentEmail }) => {
  const [status, setStatus] = useState<Status | null>(null);
  const [loadingStatus, setLoadingStatus] = useState(true);
  const [issued, setIssued] = useState<Issued | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState<'username' | 'password' | null>(null);

  const loadStatus = useCallback(async () => {
    setLoadingStatus(true);
    try {
      const response = await portalAPI.getStudentAccess(studentId);
      setStatus(response?.data?.data || response?.data || { hasAccess: false });
    } catch {
      setStatus({ hasAccess: false });
    } finally {
      setLoadingStatus(false);
    }
  }, [studentId]);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  const generate = async () => {
    if (submitting) return;
    setSubmitting(true);
    setError('');
    try {
      const response = await portalAPI.generateStudentAccess(studentId, {});
      const payload = response?.data?.data || response?.data || {};
      setIssued({
        username: payload.username,
        password: payload.password,
        email: payload.email,
        emailDelivered: Boolean(payload.emailDelivered),
        emailError: payload.emailError || null,
      });
      await loadStatus();
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, 'Failed to generate portal credentials.'));
    } finally {
      setSubmitting(false);
    }
  };

  const setEnabled = async (enabled: boolean) => {
    if (submitting) return;
    setSubmitting(true);
    setError('');
    try {
      await portalAPI.setStudentAccessEnabled(studentId, enabled);
      await loadStatus();
    } catch (requestError) {
      setError(
        getApiErrorMessage(
          requestError,
          enabled ? 'Failed to restore access.' : 'Failed to disable access.'
        )
      );
    } finally {
      setSubmitting(false);
    }
  };

  const copy = async (value: string, which: 'username' | 'password') => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(which);
      setTimeout(() => setCopied((current) => (current === which ? null : current)), 1500);
    } catch {
      /* clipboard denied — values are still visible */
    }
  };

  const renderStatusSummary = () => {
    if (!status?.hasAccess) return null;

    const stateBadge = status.isDisabled
      ? { label: 'Disabled', tone: 'rose' }
      : status.isLocked
        ? { label: 'Locked', tone: 'amber' }
        : status.mustChangePassword
          ? { label: 'Awaiting password change', tone: 'amber' }
          : { label: 'Active', tone: 'emerald' };

    const toneClasses: Record<string, string> = {
      emerald: 'border-emerald-200 bg-emerald-50 text-emerald-800',
      amber: 'border-amber-200 bg-amber-50 text-amber-800',
      rose: 'border-rose-200 bg-rose-50 text-rose-800',
    };

    return (
      <div className="space-y-2 text-sm">
        <div
          className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-semibold ${toneClasses[stateBadge.tone]}`}
        >
          <ShieldCheck className="h-3.5 w-3.5" />
          {stateBadge.label}
        </div>
        <div className="rounded-[1.1rem] border border-slate-200 bg-slate-50 px-3 py-3 text-xs leading-5">
          <div className="flex justify-between gap-2">
            <span className="font-semibold text-slate-500">Username</span>
            <span className="font-mono text-slate-900">{status.username || '—'}</span>
          </div>
          <div className="mt-1 flex justify-between gap-2">
            <span className="font-semibold text-slate-500">Email</span>
            <span className="truncate text-slate-900">{status.email || '—'}</span>
          </div>
          <div className="mt-1 flex justify-between gap-2">
            <span className="font-semibold text-slate-500">Last login</span>
            <span className="text-slate-900">{formatDate(status.lastLoginAt)}</span>
          </div>
          <div className="mt-1 flex justify-between gap-2">
            <span className="font-semibold text-slate-500">Credentials sent</span>
            <span className="text-slate-900">{formatDate(status.credentialsSentAt)}</span>
          </div>
          <div className="mt-1 flex justify-between gap-2">
            <span className="font-semibold text-slate-500">Password changed</span>
            <span className="text-slate-900">{formatDate(status.passwordChangedAt)}</span>
          </div>
        </div>
      </div>
    );
  };

  return (
    <section className="ds-surface">
      <p className="text-[0.68rem] font-semibold uppercase tracking-[0.22em] text-slate-500">
        Portal Access
      </p>

      {loadingStatus ? (
        <p className="mt-4 text-xs text-slate-500">Loading current status...</p>
      ) : null}

      {!loadingStatus && issued ? (
        <div className="mt-4 space-y-3">
          <div className="rounded-[1.1rem] border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
            <div className="flex items-center gap-2 font-semibold">
              <ShieldCheck className="h-4 w-4" />
              Credentials issued
            </div>
            <p className="mt-1 text-xs leading-5">
              Copy these now — the password cannot be retrieved later.
            </p>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between gap-3 rounded-[1.1rem] border border-slate-200 bg-slate-50 px-3 py-2 text-sm">
              <div className="min-w-0">
                <p className="text-[0.65rem] font-semibold uppercase tracking-[0.22em] text-slate-500">
                  Username
                </p>
                <p className="truncate font-mono text-slate-900">{issued.username}</p>
              </div>
              <button
                type="button"
                onClick={() => copy(issued.username, 'username')}
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-semibold text-slate-700 hover:border-slate-300"
              >
                <Copy className="h-3.5 w-3.5" />
                {copied === 'username' ? 'Copied' : 'Copy'}
              </button>
            </div>

            <div className="flex items-center justify-between gap-3 rounded-[1.1rem] border border-slate-200 bg-slate-50 px-3 py-2 text-sm">
              <div className="min-w-0">
                <p className="text-[0.65rem] font-semibold uppercase tracking-[0.22em] text-slate-500">
                  Temporary password
                </p>
                <p className="truncate font-mono text-slate-900">{issued.password}</p>
              </div>
              <button
                type="button"
                onClick={() => copy(issued.password, 'password')}
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-semibold text-slate-700 hover:border-slate-300"
              >
                <Copy className="h-3.5 w-3.5" />
                {copied === 'password' ? 'Copied' : 'Copy'}
              </button>
            </div>
          </div>

          <div
            className={`flex items-start gap-2 rounded-[1.1rem] border px-3 py-2 text-xs ${
              issued.emailDelivered
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                : 'border-amber-200 bg-amber-50 text-amber-800'
            }`}
          >
            {issued.emailDelivered ? (
              <MailCheck className="mt-0.5 h-4 w-4 flex-shrink-0" />
            ) : (
              <MailWarning className="mt-0.5 h-4 w-4 flex-shrink-0" />
            )}
            <span>
              {issued.emailDelivered
                ? `Emailed to ${issued.email}.`
                : `Could not email ${issued.email}${issued.emailError ? `: ${issued.emailError}` : '.'} Share manually using the values above.`}
            </span>
          </div>

          <button
            type="button"
            onClick={() => {
              setIssued(null);
              setError('');
            }}
            className="w-full rounded-[1.1rem] border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:border-slate-300"
          >
            Done
          </button>
        </div>
      ) : null}

      {!loadingStatus && !issued ? (
        <div className="mt-4 space-y-3">
          {status?.hasAccess ? renderStatusSummary() : null}

          {!status?.hasAccess ? (
            <p className="text-sm leading-6 text-slate-600">
              Generate a username and temporary password for this student and email them to
              <strong className="ml-1 text-slate-900">
                {studentEmail || 'their email on file'}
              </strong>
              .
            </p>
          ) : null}

          <div className="space-y-2">
            <button
              type="button"
              onClick={generate}
              disabled={submitting}
              className="inline-flex w-full items-center justify-center gap-2 rounded-[1.1rem] bg-slate-950 px-4 py-3 text-sm font-semibold text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {status?.hasAccess ? (
                <RefreshCcw className="h-4 w-4" />
              ) : (
                <KeyRound className="h-4 w-4" />
              )}
              {submitting
                ? 'Working...'
                : status?.hasAccess
                  ? 'Re-issue credentials'
                  : 'Generate portal credentials'}
            </button>

            {status?.hasAccess ? (
              status.isDisabled ? (
                <button
                  type="button"
                  onClick={() => setEnabled(true)}
                  disabled={submitting}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-[1.1rem] border border-emerald-200 bg-emerald-50 px-4 py-2 text-sm font-semibold text-emerald-800 hover:border-emerald-300 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <ShieldCheck className="h-4 w-4" />
                  Restore access
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setEnabled(false)}
                  disabled={submitting}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-[1.1rem] border border-rose-200 bg-rose-50 px-4 py-2 text-sm font-semibold text-rose-800 hover:border-rose-300 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <ShieldOff className="h-4 w-4" />
                  Disable access
                </button>
              )
            ) : null}
          </div>

          {error ? (
            <p className="text-xs text-rose-600">{error}</p>
          ) : (
            <p className="text-xs text-slate-500">
              {status?.hasAccess
                ? 'Re-issuing replaces the existing password. Disabling blocks login without deleting the audit trail.'
                : 'Re-generating later will replace the existing password.'}
            </p>
          )}
        </div>
      ) : null}
    </section>
  );
};

export default PortalAccessPanel;
