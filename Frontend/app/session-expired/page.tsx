'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { ShieldAlert } from 'lucide-react';

export default function SessionExpiredPage() {
  const searchParams = useSearchParams();
  const reason = searchParams.get('reason') || 'Your session is no longer valid.';

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-slate-100 px-4 py-10">
      <div className="mx-auto max-w-2xl rounded-[2.25rem] border border-slate-200 bg-white p-8 shadow-[0_32px_96px_rgba(15,23,42,0.12)] sm:p-10">
        <div className="inline-flex items-center gap-2 rounded-full bg-amber-100 px-4 py-2 text-xs font-semibold uppercase tracking-[0.22em] text-amber-700">
          <ShieldAlert className="h-4 w-4" />
          Session Expired
        </div>
        <h1 className="mt-6 text-4xl font-light tracking-[-0.04em] text-slate-950">
          Sign back in to continue
        </h1>
        <p className="mt-4 text-base leading-7 text-slate-600">{reason}</p>

        <div className="mt-8 flex flex-wrap gap-3">
          <Link
            className="inline-flex items-center justify-center rounded-2xl bg-slate-950 px-5 py-4 text-sm font-semibold text-white transition hover:bg-slate-800"
            href="/login"
          >
            Return to login
          </Link>
          <Link
            className="inline-flex items-center justify-center rounded-2xl border border-slate-200 bg-white px-5 py-4 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
            href="/forgot-password"
          >
            Reset password
          </Link>
        </div>
      </div>
    </div>
  );
}
