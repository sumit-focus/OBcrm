'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';
import { LockKeyhole } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { hasFeatureAccess } from '@/services/access';

export default function TenantFeatureGate({
  featureKey,
  title,
  description,
  children,
  fallbackHref = '/tenant/dashboard',
  fallbackLabel = 'Open dashboard',
}: {
  featureKey: string;
  title: string;
  description: string;
  children: ReactNode;
  fallbackHref?: string;
  fallbackLabel?: string;
}) {
  const { user } = useAuth();

  if (hasFeatureAccess(user, featureKey)) {
    return <>{children}</>;
  }

  return (
    <div className="rounded-3xl border border-slate-200 bg-white p-8 shadow-sm">
      <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-100 text-amber-700">
        <LockKeyhole className="h-6 w-6" />
      </div>
      <h2 className="mt-6 text-2xl font-semibold text-slate-950">{title}</h2>
      <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-600">{description}</p>
      <div className="mt-6">
        <Link
          href={fallbackHref}
          className="inline-flex items-center rounded-2xl bg-slate-950 px-4 py-3 text-sm font-semibold text-white transition hover:bg-slate-800"
        >
          {fallbackLabel}
        </Link>
      </div>
    </div>
  );
}
