'use client';

import Link from 'next/link';
import AppShell from '@/components/app/app-shell';

export default function AdminPage() {
  return (
    <AppShell
      title="Admin Dashboard"
      description="Platform administration and tenant management."
    >
      <div className="space-y-6">
        <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
          <h1 className="text-2xl font-bold text-slate-900">Admin Console</h1>
          <p className="mt-2 text-slate-600">
            Manage tenants, billing, and platform settings.
          </p>
          <div className="mt-6 flex gap-4">
            <Link
              href="/platform/tenants"
              className="rounded-xl border border-slate-200 px-6 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
            >
              Manage Tenants
            </Link>
            <Link
              href="/platform/billing"
              className="rounded-xl border border-slate-200 px-6 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
            >
              Billing
            </Link>
          </div>
        </div>
      </div>
    </AppShell>
  );
}

