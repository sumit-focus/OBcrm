'use client';

import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

export function FormSection({
  eyebrow,
  title,
  description,
  children,
  className = '',
}: {
  eyebrow?: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={cn('rounded-[1.9rem] border border-slate-200/90 bg-white/95 p-6 shadow-[0_24px_80px_rgba(15,23,42,0.08)]', className)}>
      {eyebrow ? <p className="text-[0.68rem] font-semibold uppercase tracking-[0.22em] text-sky-700">{eyebrow}</p> : null}
      <h3 className="mt-2 text-xl font-semibold text-slate-950">{title}</h3>
      {description ? <p className="mt-2 text-sm leading-6 text-slate-500">{description}</p> : null}
      <div className="mt-6 space-y-5">{children}</div>
    </section>
  );
}

export function FormField({
  label,
  hint,
  error,
  required = false,
  children,
}: {
  label: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  required?: boolean;
  children: ReactNode;
}) {
  return (
    <label className="block space-y-2">
      <span className="text-sm font-semibold text-slate-700">
        {label}
        {required ? <span className="ml-1 text-rose-500">*</span> : null}
      </span>
      {children}
      {hint ? <span className="block text-xs text-slate-500">{hint}</span> : null}
      {error ? <span className="block text-xs text-rose-500">{error}</span> : null}
    </label>
  );
}

export function FormFeedback({
  tone = 'default',
  title,
  message,
}: {
  tone?: 'default' | 'error' | 'success';
  title: ReactNode;
  message: ReactNode;
}) {
  const toneClassName =
    tone === 'error'
      ? 'border-rose-200 bg-rose-50 text-rose-800'
      : tone === 'success'
        ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
        : 'border-slate-200 bg-slate-50 text-slate-700';

  return (
    <div className={cn('rounded-2xl border px-4 py-3 text-sm', toneClassName)}>
      <p className="font-semibold">{title}</p>
      <p className="mt-1">{message}</p>
    </div>
  );
}

export function FormActions({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-wrap justify-end gap-3 border-t border-slate-100 pt-5">
      {children}
    </div>
  );
}
