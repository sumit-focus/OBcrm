'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';
import { ArrowRight, Building2, Filter, ShieldCheck, Workflow } from 'lucide-react';
import { SectionCard, SectionHeader } from '@/components/app/design-system';
import { StatusPill } from '@/components/app/shared';

type ActionConfig = {
  label: string;
  href?: string;
  onClick?: () => void;
  tone?: 'primary' | 'secondary';
};

type FilterChip = {
  label: string;
  value: ReactNode;
};

type OperationalWorkspaceHeaderProps = {
  eyebrow?: string;
  title: string;
  description: string;
  tenant: string;
  branch: string;
  role: string;
  filters?: FilterChip[];
  primaryAction?: ActionConfig | null;
  nextActionTitle: string;
  nextActionDescription: string;
};

function ActionButton({ action }: { action: ActionConfig }) {
  const className =
    action.tone === 'secondary'
      ? 'inline-flex items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50'
      : 'inline-flex items-center justify-center gap-2 rounded-2xl bg-slate-950 px-4 py-3 text-sm font-semibold text-white transition hover:bg-slate-800';

  if (action.href) {
    return (
      <Link className={className} href={action.href}>
        {action.label}
        <ArrowRight className="h-4 w-4" />
      </Link>
    );
  }

  return (
    <button className={className} onClick={action.onClick} type="button">
      {action.label}
      <ArrowRight className="h-4 w-4" />
    </button>
  );
}

export default function OperationalWorkspaceHeader({
  eyebrow = 'Operational Workspace',
  title,
  description,
  tenant,
  branch,
  role,
  filters = [],
  primaryAction = null,
  nextActionTitle,
  nextActionDescription,
}: OperationalWorkspaceHeaderProps) {
  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1.45fr)_minmax(320px,0.85fr)]">
      <SectionCard tone="accent">
        <SectionHeader eyebrow={eyebrow} title={title} description={description} />
        <div className="mt-6 flex flex-wrap gap-2">
          <StatusPill tone="completed">
            <Building2 className="mr-1 h-3.5 w-3.5" />
            Tenant: {tenant}
          </StatusPill>
          <StatusPill tone="pending">
            <Workflow className="mr-1 h-3.5 w-3.5" />
            Branch: {branch}
          </StatusPill>
          <StatusPill tone="due_today">
            <ShieldCheck className="mr-1 h-3.5 w-3.5" />
            Role: {role}
          </StatusPill>
          <StatusPill tone="draft">
            <Filter className="mr-1 h-3.5 w-3.5" />
            Filters: {filters.length || 1}
          </StatusPill>
        </div>
        <div className="mt-5 flex flex-wrap gap-3">
          {(filters.length ? filters : [{ label: 'Scope', value: 'All visible records' }]).map(
            (item) => (
              <div
                className="rounded-2xl border border-slate-200 bg-white/80 px-4 py-3 text-sm shadow-sm"
                key={item.label}
              >
                <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500">
                  {item.label}
                </p>
                <p className="mt-1 font-medium text-slate-900">{item.value}</p>
              </div>
            )
          )}
        </div>
      </SectionCard>

      <SectionCard>
        <SectionHeader
          eyebrow="Execution Guardrail"
          title="Primary And Next Action"
          description="Every workspace should make the next operational move explicit."
        />
        <div className="mt-6 space-y-4">
          <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-4">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">
              Primary Action
            </p>
            <div className="mt-3">
              {primaryAction ? (
                <ActionButton action={primaryAction} />
              ) : (
                <p className="text-sm text-slate-500">This workspace is currently read-focused.</p>
              )}
            </div>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white px-4 py-4">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">
              Next Action
            </p>
            <p className="mt-3 text-base font-semibold text-slate-950">{nextActionTitle}</p>
            <p className="mt-2 text-sm leading-6 text-slate-500">{nextActionDescription}</p>
          </div>
        </div>
      </SectionCard>
    </div>
  );
}
