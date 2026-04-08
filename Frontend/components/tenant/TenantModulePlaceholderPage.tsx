'use client';

import Link from 'next/link';
import { ArrowRight, Inbox } from 'lucide-react';
import AppShell from '@/components/app/app-shell';
import { EmptyState } from '@/components/app/shared';

type TenantModulePlaceholderPageProps = {
  title: string;
  description: string;
  ctaHref?: string;
  ctaLabel?: string;
  note?: string;
};

export default function TenantModulePlaceholderPage({
  title,
  description,
  ctaHref = '',
  ctaLabel = '',
  note = 'This page is connected in the tenant workspace and ready for safe feature rollout without breaking existing flows.',
}: TenantModulePlaceholderPageProps) {
  return (
    <AppShell title={title} description={description}>
      <section className="rounded-[1.75rem] border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-col gap-6">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-sky-600">
              Tenant Module
            </p>
            <h2 className="mt-2 text-2xl font-semibold text-slate-950">{title}</h2>
            <p className="mt-3 max-w-3xl text-sm leading-6 text-slate-500">{note}</p>
          </div>

          <div className="rounded-[1.5rem] border border-dashed border-slate-200 bg-slate-50 p-6">
            <EmptyState
              icon={Inbox}
              title={`${title} is ready for frontend expansion`}
              description="This route is production-safe, uses the existing tenant layout, and will not call unsupported backend modules until the real contract is ready."
            />
          </div>

          {ctaHref && ctaLabel ? (
            <div>
              <Link
                href={ctaHref}
                className="inline-flex items-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
              >
                {ctaLabel}
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          ) : null}
        </div>
      </section>
    </AppShell>
  );
}
