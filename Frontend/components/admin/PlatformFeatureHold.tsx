'use client';

import Link from 'next/link';
import { EmptyState, StatusPill } from '@/components/app/shared';

interface PlatformFeatureHoldProps {
  description: string;
  icon?: any;
  primaryHref?: string;
  primaryLabel?: string;
  secondaryHref?: string;
  secondaryLabel?: string;
  title: string;
}

export default function PlatformFeatureHold({
  description,
  icon,
  primaryHref = '/platform/dashboard',
  primaryLabel = 'Back to dashboard',
  secondaryHref = '/platform/tenants',
  secondaryLabel = 'Open tenants',
  title,
}: PlatformFeatureHoldProps) {
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-2">
        <StatusPill tone="pending">Release hold</StatusPill>
        <StatusPill tone="draft">Not exposed in live navigation</StatusPill>
      </div>

      <EmptyState
        icon={icon}
        title={title}
        description={description}
      />

      <div className="flex flex-wrap gap-3">
        <Link
          href={primaryHref}
          className="inline-flex items-center rounded-2xl bg-slate-950 px-4 py-3 text-sm font-semibold text-white transition hover:bg-slate-800"
        >
          {primaryLabel}
        </Link>
        <Link
          href={secondaryHref}
          className="inline-flex items-center rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
        >
          {secondaryLabel}
        </Link>
      </div>
    </div>
  );
}
