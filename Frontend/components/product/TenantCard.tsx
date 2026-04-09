'use client';

import Link from 'next/link';
import { Building2, CheckCircle2 } from 'lucide-react';
import { StatusPill } from '@/components/app/shared';
import { cn } from '@/lib/utils';

type TenantCardProps = {
  tenant: any;
  selected?: boolean;
  onSelect?: () => void;
  actions?: React.ReactNode;
  compact?: boolean;
};

const toneForStatus = (status: string) => {
  const normalized = String(status || '').toLowerCase();
  if (['active', 'paid'].includes(normalized)) return 'completed';
  if (['trial', 'pending'].includes(normalized)) return 'due_today';
  return 'overdue';
};

export default function TenantCard({
  tenant,
  selected = false,
  onSelect,
  actions,
  compact = false,
}: TenantCardProps) {
  const brandPrimary = tenant?.primaryColor || tenant?.branding?.primaryColor || '#113a63';
  const brandSecondary = tenant?.secondaryColor || tenant?.branding?.secondaryColor || '#0f172a';
  const brandAccent = tenant?.accentColor || tenant?.branding?.accentColor || '#c49b2a';

  return (
    <article
      className={cn(
        'overflow-hidden rounded-[1.9rem] border bg-white shadow-[0_24px_80px_rgba(15,23,42,0.08)] transition duration-200 hover:-translate-y-0.5 hover:shadow-[0_30px_96px_rgba(15,23,42,0.12)]',
        selected ? 'border-slate-900' : 'border-slate-200/90'
      )}
    >
      <div
        className="relative px-5 py-5 text-white"
        style={{
          background: `linear-gradient(135deg, ${brandSecondary} 0%, ${brandPrimary} 62%, ${brandAccent} 100%)`,
        }}
      >
        <div className="absolute right-0 top-0 h-24 w-24 rounded-full bg-white/10 blur-3xl" />
        <div className="relative flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            {onSelect ? (
              <button
                type="button"
                onClick={onSelect}
                className={cn(
                  'inline-flex h-10 w-10 items-center justify-center rounded-2xl border transition',
                  selected ? 'border-white/30 bg-white/20' : 'border-white/20 bg-white/10'
                )}
              >
                <CheckCircle2 className="h-4 w-4" />
              </button>
            ) : (
              <div className="inline-flex h-10 w-10 items-center justify-center rounded-2xl border border-white/20 bg-white/10">
                <Building2 className="h-4 w-4" />
              </div>
            )}
            <div className="min-w-0">
              <p className="truncate text-[0.72rem] font-semibold uppercase tracking-[0.22em] text-white/70">
                Multi-tenant workspace
              </p>
              <h3 className="truncate text-xl font-semibold">{tenant?.name || 'Unnamed tenant'}</h3>
              <p className="truncate text-sm text-white/75">
                {tenant?.plan || 'Custom'} plan / {tenant?.billingStatus || 'billing pending'}
              </p>
            </div>
          </div>
          <StatusPill tone={toneForStatus(tenant?.status || tenant?.billingStatus)}>
            {tenant?.status || 'active'}
          </StatusPill>
        </div>
      </div>

      <div className="space-y-4 p-5">
        <div className={cn('grid gap-3', compact ? 'grid-cols-2' : 'grid-cols-3')}>
          <div className="rounded-2xl bg-slate-50 p-4">
            <p className="text-[0.68rem] font-semibold uppercase tracking-[0.2em] text-slate-500">Users</p>
            <p className="mt-2 text-2xl font-semibold text-slate-950">{tenant?.usersCount || 0}</p>
          </div>
          <div className="rounded-2xl bg-slate-50 p-4">
            <p className="text-[0.68rem] font-semibold uppercase tracking-[0.2em] text-slate-500">Branches</p>
            <p className="mt-2 text-2xl font-semibold text-slate-950">{tenant?.branchCount || 0}</p>
          </div>
          {!compact ? (
            <div className="rounded-2xl bg-slate-50 p-4">
              <p className="text-[0.68rem] font-semibold uppercase tracking-[0.2em] text-slate-500">Health</p>
              <p className="mt-2 text-2xl font-semibold text-slate-950">{tenant?.healthScore || 0}</p>
            </div>
          ) : null}
        </div>

        <div className="space-y-2">
          <div className="flex flex-wrap gap-2">
            {(tenant?.countries || []).slice(0, 4).map((country: string) => (
              <StatusPill key={country} tone="pending">
                {country}
              </StatusPill>
            ))}
            {tenant?.moduleCount ? <StatusPill tone="indigo">{tenant.moduleCount} modules</StatusPill> : null}
          </div>
          {tenant?.warnings?.length ? (
            <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
              {tenant.warnings.slice(0, 2).join(' • ')}
            </div>
          ) : (
            <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-500">
              Branding, feature flags, and isolation controls are ready for enterprise handoff.
            </div>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          <Link
            href={`/platform/tenants/${tenant?.id || tenant?._id}`}
            className="rounded-2xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
          >
            Open workspace
          </Link>
          {actions}
        </div>
      </div>
    </article>
  );
}
