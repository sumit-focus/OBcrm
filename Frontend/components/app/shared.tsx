// @ts-nocheck
'use client';

import { AlertCircle, Inbox, Loader2, ShieldOff } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { cn } from '@/lib/utils';
import { useAuth } from '@/context/AuthContext';
import { hasPermission, hasRole, isPlatformOwner } from '@/lib/permissions';

export const LEAD_STAGES = [
  { key: 'new', label: 'New' },
  { key: 'contacted', label: 'Contacted' },
  { key: 'qualified', label: 'Qualified' },
  { key: 'counselling_scheduled', label: 'Counselling Scheduled' },
  { key: 'counselling_done', label: 'Counselling Done' },
  { key: 'application_started', label: 'Application Started' },
  { key: 'documents_pending', label: 'Documents Pending' },
  { key: 'application_submitted', label: 'Application Submitted' },
  { key: 'offer_received', label: 'Offer Received' },
  { key: 'visa_applied', label: 'Visa Applied' },
  { key: 'cold', label: 'Cold' },
  { key: 'enrolled', label: 'Enrolled' },
  { key: 'lost', label: 'Lost' },
];

export const STAGE_STYLES = {
  new: 'border-slate-200 bg-slate-100/90 text-slate-700',
  contacted: 'border-sky-200 bg-sky-50 text-sky-800',
  qualified: 'border-amber-200 bg-amber-50 text-amber-800',
  counselling_scheduled: 'border-sky-200 bg-sky-50 text-sky-800',
  counselling_done: 'border-slate-200 bg-slate-100/90 text-slate-700',
  application_started: 'border-amber-200 bg-amber-50 text-amber-800',
  documents_pending: 'border-amber-200 bg-amber-50 text-amber-800',
  application_submitted: 'border-sky-200 bg-sky-50 text-sky-800',
  offer_received: 'border-emerald-200 bg-emerald-50 text-emerald-800',
  visa_applied: 'border-sky-200 bg-sky-50 text-sky-800',
  enrolled: 'border-emerald-200 bg-emerald-50 text-emerald-800',
  lost: 'border-rose-200 bg-rose-50 text-rose-800',
  cold: 'border-slate-200 bg-slate-100/90 text-slate-700',
  hot: 'border-rose-200 bg-rose-50 text-rose-800',
  pending: 'border-amber-200 bg-amber-50 text-amber-800',
  due_today: 'border-sky-200 bg-sky-50 text-sky-800',
  overdue: 'border-rose-200 bg-rose-50 text-rose-800',
  completed: 'border-emerald-200 bg-emerald-50 text-emerald-800',
  converted: 'border-emerald-200 bg-emerald-50 text-emerald-800',
  converted_to_student: 'border-emerald-200 bg-emerald-50 text-emerald-800',
  closed_not_interested: 'border-slate-200 bg-slate-100/90 text-slate-700',
  no_response: 'border-amber-200 bg-amber-50 text-amber-800',
  sent: 'border-sky-200 bg-sky-50 text-sky-800',
  paid: 'border-emerald-200 bg-emerald-50 text-emerald-800',
  approved: 'border-emerald-200 bg-emerald-50 text-emerald-800',
  rejected: 'border-rose-200 bg-rose-50 text-rose-800',
  cancelled: 'border-slate-200 bg-slate-100/90 text-slate-700',
  draft: 'border-slate-200 bg-slate-100/90 text-slate-700',
  enquiry: 'border-slate-200 bg-slate-100/90 text-slate-700',
  counselling: 'border-sky-200 bg-sky-50 text-sky-800',
  docs: 'border-amber-200 bg-amber-50 text-amber-800',
  lodge: 'border-sky-200 bg-sky-50 text-sky-800',
  visa: 'border-sky-200 bg-sky-50 text-sky-800',
  conditional: 'border-amber-200 bg-amber-50 text-amber-800',
  final_offer: 'border-emerald-200 bg-emerald-50 text-emerald-800',
  cas: 'border-sky-200 bg-sky-50 text-sky-800',
  coe: 'border-sky-200 bg-sky-50 text-sky-800',
  submission: 'border-sky-200 bg-sky-50 text-sky-800',
  pal: 'border-slate-200 bg-slate-100/90 text-slate-700',
  review: 'border-slate-200 bg-slate-100/90 text-slate-700',
  reminder: 'border-amber-200 bg-amber-50 text-amber-800',
  approval: 'border-sky-200 bg-sky-50 text-sky-800',
  document: 'border-sky-200 bg-sky-50 text-sky-800',
  billing: 'border-amber-200 bg-amber-50 text-amber-800',
  system: 'border-slate-200 bg-slate-100/90 text-slate-700',
  crm: 'border-sky-200 bg-sky-50 text-sky-800',
  indigo: 'border-sky-200 bg-sky-50 text-sky-800',
  violet: 'border-slate-200 bg-slate-100/90 text-slate-700',
  teal: 'border-sky-200 bg-sky-50 text-sky-800',
  amber: 'border-amber-200 bg-amber-50 text-amber-800',
  rose: 'border-rose-200 bg-rose-50 text-rose-800',
  sky: 'border-sky-200 bg-sky-50 text-sky-800',
  slate: 'border-slate-200 bg-slate-100/90 text-slate-700',
};

export const CATEGORY_STYLES = {
  hot: 'border-rose-200 bg-rose-50 text-rose-800',
  warm: 'border-amber-200 bg-amber-50 text-amber-800',
  cold: 'border-slate-200 bg-slate-100/90 text-slate-700',
};

export const getLeadStageLabel = (status) =>
  LEAD_STAGES.find((stage) => stage.key === status)?.label ||
  String(status || '')
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (char) => char.toUpperCase());

export const formatDate = (value) => {
  if (!value) {
    return 'Not set';
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return 'Invalid date';
  }

  return date.toLocaleDateString();
};

export const formatDateTime = (value) => {
  if (!value) {
    return 'Not set';
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return 'Invalid date';
  }

  return date.toLocaleString();
};

export const formatCurrency = (amount, currency = 'USD') => {
  const numericAmount = Number(amount || 0);

  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency,
      maximumFractionDigits: 2,
    }).format(numericAmount);
  } catch (error) {
    return `${numericAmount.toFixed(2)} ${currency}`;
  }
};

export const formatRoleLabel = (role) =>
  String(role || '')
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (char) => char.toUpperCase());

export const getInitials = (value = '') =>
  String(value)
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('') || 'TE';

export const upsertById = (items, nextItem) => {
  const nextItems = Array.isArray(items) ? [...items] : [];
  const existingIndex = nextItems.findIndex((item) => item.id === nextItem.id);

  if (existingIndex >= 0) {
    nextItems[existingIndex] = {
      ...nextItems[existingIndex],
      ...nextItem,
    };
  } else {
    nextItems.unshift(nextItem);
  }

  return nextItems;
};

/**
 * @param {{ children: any; tone?: string; className?: string }} props
 */
export function StatusPill({ children, tone = 'new', className = '' }) {
  return (
    <span
      className={cn(
        'inline-flex items-center whitespace-nowrap rounded-full border px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.14em]',
        STAGE_STYLES[tone] || 'border-slate-200 bg-slate-100/90 text-slate-700',
        className
      )}
    >
      {children}
    </span>
  );
}

/**
 * @param {{ icon: any; label: any; value: any; helper?: any; accent?: string }} props
 */
export function MetricCard({
  icon: Icon,
  label,
  value,
  helper = '',
  accent = 'bg-slate-900',
}) {
  return (
    <div className="relative overflow-hidden rounded-[1.6rem] border border-slate-200/90 bg-white/96 p-5 shadow-[var(--ds-shadow-soft)]">
      <div className={cn('absolute inset-x-0 top-0 h-1.5', accent)} />
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="ds-stat-label">{label}</p>
          <p className="mt-3 text-[clamp(1.7rem,1.35rem+0.7vw,2.4rem)] font-semibold tracking-[-0.05em] text-slate-950">
            {value}
          </p>
          {helper ? (
            <p className="mt-2 text-sm text-slate-500">{helper}</p>
          ) : null}
        </div>
        <div
          className={cn(
            'flex h-12 w-12 items-center justify-center rounded-[1.1rem] text-white shadow-lg shadow-slate-200/70',
            accent
          )}
        >
          <Icon className="h-5 w-5" />
        </div>
      </div>
    </div>
  );
}

/**
 * @param {{ label?: string }} props
 */
export function LoadingState({ label = 'Loading workspace...' }: { label?: string }) {
  return (
    <div className="ds-empty-panel flex min-h-[280px] items-center justify-center">
      <div className="flex items-center gap-3 rounded-full border border-slate-200 bg-white px-5 py-3 text-slate-600 shadow-sm">
        <Loader2 className="h-5 w-5 animate-spin text-slate-700" />
        <span className="text-sm font-medium">{label}</span>
      </div>
    </div>
  );
}

/**
 * @param {{ message: any; onRetry?: (() => void) | null }} props
 */
export function ErrorState({
  message,
  onRetry = null,
}: {
  message: string;
  onRetry?: null | (() => void | Promise<void>);
}) {
  return (
    <div className="rounded-[1.75rem] border border-rose-200 bg-white p-6 shadow-[var(--ds-shadow-soft)]">
      <div className="flex items-start gap-3">
        <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-rose-50 text-rose-600">
          <AlertCircle className="h-5 w-5" />
        </div>
        <div>
          <p className="text-sm font-semibold text-rose-700">Something went wrong</p>
          <p className="mt-1 text-sm text-rose-600">{message}</p>
          {onRetry ? (
            <button
              className="ds-button mt-4 bg-rose-600 text-white hover:bg-rose-700"
              onClick={onRetry}
              type="button"
            >
              Try again
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}

/**
 * @param {{
 *   title: any;
 *   description: any;
 *   actionLabel?: any;
 *   onAction?: (() => void) | null;
 *   icon?: any;
 * }} props
 */
export function EmptyState({
  title,
  description,
  actionLabel = '',
  onAction = null,
  icon: Icon = Inbox,
}) {
  return (
    <div className="ds-empty-panel">
      <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-3xl border border-slate-200 bg-slate-50 text-slate-500 shadow-inner">
        <Icon className="h-6 w-6" />
      </div>
      <h3 className="mt-5 text-lg font-semibold text-slate-900">{title}</h3>
      <p className="mx-auto mt-2 max-w-lg text-sm leading-6 text-slate-500">
        {description}
      </p>
      {actionLabel && onAction ? (
        <button
          className="ds-button-primary mt-5"
          onClick={onAction}
          type="button"
        >
          {actionLabel}
        </button>
      ) : null}
    </div>
  );
}

// Renders its children only when the current user matches the supplied roles or holds the
// required permission. Otherwise it shows a denial state and (optionally) redirects after a
// short delay so that staff stumbling into a wrong URL don't see UI built for someone else.
//
// Usage:
//   <RequireRole roles={['counselor', 'counsellor']}>...</RequireRole>
//   <RequireRole permission={{ module: 'visa', action: 'view' }}>...</RequireRole>
//   <RequireRole roles={['visa_officer']} fallbackHref="/tenant/dashboard">...</RequireRole>
export function RequireRole({
  roles = [],
  permission = null,
  fallbackHref = null,
  children,
}: {
  roles?: string | string[];
  permission?: { module: string; action?: string } | null;
  fallbackHref?: string | null;
  children: any;
}) {
  const { user, isLoading } = useAuth() as { user: any; isLoading: boolean };
  const router = useRouter();

  const allowed = (() => {
    if (!user) return false;
    if (isPlatformOwner(user)) return true;
    const matchesRole = !roles || (Array.isArray(roles) ? roles.length === 0 : !roles)
      ? true
      : hasRole(user, roles as any);
    const matchesPermission = permission
      ? hasPermission(user, permission.module as any, (permission.action || 'view') as any)
      : true;
    return matchesRole && matchesPermission;
  })();

  useEffect(() => {
    if (!isLoading && !allowed && fallbackHref) {
      const timer = window.setTimeout(() => router.replace(fallbackHref), 1500);
      return () => window.clearTimeout(timer);
    }
    return undefined;
  }, [isLoading, allowed, fallbackHref, router]);

  if (isLoading) {
    return <LoadingState label="Checking access..." />;
  }
  if (!allowed) {
    return (
      <div className="ds-empty-panel">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-3xl border border-rose-200 bg-rose-50 text-rose-500 shadow-inner">
          <ShieldOff className="h-6 w-6" />
        </div>
        <h3 className="mt-5 text-lg font-semibold text-slate-900">Access denied</h3>
        <p className="mx-auto mt-2 max-w-lg text-sm leading-6 text-slate-500">
          You don't have permission to view this page. If you believe this is a mistake,
          contact your administrator.
        </p>
      </div>
    );
  }
  return children;
}
