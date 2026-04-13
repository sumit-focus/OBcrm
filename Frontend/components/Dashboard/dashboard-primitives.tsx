'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { ArrowRight } from 'lucide-react';
import { EmptyState, StatusPill } from '@/components/app/shared';
import { cn } from '@/lib/utils';

type DashboardTone =
  | 'slate'
  | 'sky'
  | 'teal'
  | 'emerald'
  | 'violet'
  | 'indigo'
  | 'amber'
  | 'rose';

type HeroMetric = {
  label: ReactNode;
  value: ReactNode;
  helper?: ReactNode;
};

type DashboardHeroProps = {
  eyebrow?: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  metrics?: HeroMetric[];
  actions?: ReactNode;
  aside?: ReactNode;
  className?: string;
};

type DashboardKpiCardProps = {
  label: ReactNode;
  value: ReactNode;
  helper?: ReactNode;
  note?: ReactNode;
  trend?: ReactNode;
  badge?: ReactNode;
  icon: LucideIcon;
  tone?: DashboardTone;
  href?: string;
  className?: string;
};

type DashboardPanelProps = {
  eyebrow?: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  className?: string;
  contentClassName?: string;
};

type TimelineItem = {
  id: string;
  title: ReactNode;
  description?: ReactNode;
  timestamp?: ReactNode;
  tone?: string;
  href?: string;
  badge?: ReactNode;
};

type DashboardTimelineProps = {
  items?: TimelineItem[];
  emptyTitle: ReactNode;
  emptyDescription: ReactNode;
};

type BarItem = {
  label: ReactNode;
  value: number;
  helper?: ReactNode;
  tone?: DashboardTone;
  badge?: ReactNode;
};

type DashboardBarListProps = {
  items?: BarItem[];
  emptyTitle: ReactNode;
  emptyDescription: ReactNode;
  maxValue?: number;
};

const toneStyles: Record<
  DashboardTone,
  {
    border: string;
    icon: string;
    glow: string;
    stripe: string;
    bar: string;
  }
> = {
  slate: {
    border: 'border-slate-200/90',
    icon: 'bg-slate-950 text-white',
    glow: 'bg-slate-50/60',
    stripe: 'bg-slate-950',
    bar: 'bg-slate-900',
  },
  sky: {
    border: 'border-sky-100',
    icon: 'bg-sky-700 text-white',
    glow: 'bg-sky-50/60',
    stripe: 'bg-sky-700',
    bar: 'bg-sky-500',
  },
  teal: {
    border: 'border-teal-100',
    icon: 'bg-teal-700 text-white',
    glow: 'bg-emerald-50/55',
    stripe: 'bg-teal-700',
    bar: 'bg-teal-500',
  },
  emerald: {
    border: 'border-emerald-100',
    icon: 'bg-emerald-700 text-white',
    glow: 'bg-emerald-50/60',
    stripe: 'bg-emerald-700',
    bar: 'bg-emerald-500',
  },
  violet: {
    border: 'border-violet-100',
    icon: 'bg-indigo-700 text-white',
    glow: 'bg-indigo-50/60',
    stripe: 'bg-indigo-700',
    bar: 'bg-indigo-600',
  },
  indigo: {
    border: 'border-indigo-100',
    icon: 'bg-indigo-700 text-white',
    glow: 'bg-indigo-50/60',
    stripe: 'bg-indigo-700',
    bar: 'bg-indigo-500',
  },
  amber: {
    border: 'border-amber-100',
    icon: 'bg-amber-600 text-white',
    glow: 'bg-amber-50/70',
    stripe: 'bg-amber-600',
    bar: 'bg-amber-500',
  },
  rose: {
    border: 'border-rose-100',
    icon: 'bg-rose-700 text-white',
    glow: 'bg-rose-50/65',
    stripe: 'bg-rose-700',
    bar: 'bg-rose-500',
  },
};

function MaybeLink({
  href,
  children,
  className,
}: {
  href?: string;
  children: ReactNode;
  className?: string;
}) {
  if (!href) {
    return <div className={className}>{children}</div>;
  }

  return (
    <Link href={href} className={className}>
      {children}
    </Link>
  );
}

export function DashboardHero({
  eyebrow,
  title,
  description,
  metrics = [],
  actions,
  aside,
  className,
}: DashboardHeroProps) {
  return (
    <section
      className={cn(
        'relative overflow-hidden rounded-[2rem] border border-slate-200/90 bg-white/96 p-5 shadow-[var(--ds-shadow-soft)] sm:p-6 xl:p-7',
        className
      )}
    >
      <div className="absolute inset-x-0 top-0 h-24 bg-[linear-gradient(180deg,rgba(15,23,42,0.04),transparent)]" />
      <div className="relative flex flex-col gap-6 xl:flex-row xl:items-start xl:justify-between">
        <div className="min-w-0 flex-1">
          {eyebrow ? (
            <p className="text-[0.72rem] font-semibold uppercase tracking-[0.28em] text-slate-500">
              {eyebrow}
            </p>
          ) : null}
          <h1 className="mt-3 text-[clamp(1.9rem,1.45rem+1.3vw,3rem)] font-semibold tracking-[-0.045em] text-slate-950">
            {title}
          </h1>
          {description ? (
            <p className="mt-3 max-w-4xl text-sm leading-6 text-slate-600 sm:text-[0.95rem]">
              {description}
            </p>
          ) : null}
          {actions ? <div className="mt-5 flex flex-wrap gap-3">{actions}</div> : null}
          {metrics.length ? (
            <div className="mt-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {metrics.map((metric) => (
                <div
                  key={String(metric.label)}
                  className="rounded-[1.4rem] border border-slate-200/90 bg-slate-50/80 px-4 py-4 shadow-sm"
                >
                  <p className="text-[0.68rem] font-semibold uppercase tracking-[0.2em] text-slate-500">
                    {metric.label}
                  </p>
                  <p className="mt-2 text-2xl font-semibold tracking-[-0.04em] text-slate-950">
                    {metric.value}
                  </p>
                  {metric.helper ? (
                    <p className="mt-2 text-xs leading-5 text-slate-500">{metric.helper}</p>
                  ) : null}
                </div>
              ))}
            </div>
          ) : null}
        </div>
        {aside ? <div className="w-full xl:max-w-[360px]">{aside}</div> : null}
      </div>
    </section>
  );
}

export function DashboardKpiCard({
  label,
  value,
  helper,
  note,
  trend,
  badge,
  icon: Icon,
  tone = 'slate',
  href,
  className,
}: DashboardKpiCardProps) {
  const styles = toneStyles[tone];

  return (
    <MaybeLink
      href={href}
      className={cn(
        'group relative block overflow-hidden rounded-[1.6rem] border bg-white/96 p-4 shadow-[var(--ds-shadow-soft)] transition duration-200 hover:-translate-y-0.5 hover:shadow-[var(--ds-shadow-medium)]',
        styles.border,
        className
      )}
    >
      <div className={cn('absolute inset-x-0 top-0 h-1.5', styles.stripe)} />
      <div className={cn('absolute inset-0', styles.glow)} />
      <div className="relative flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-[0.68rem] font-semibold uppercase tracking-[0.22em] text-slate-500">
            {label}
          </p>
          <div className="mt-3 flex items-end gap-3">
            <p className="truncate text-[clamp(1.7rem,1.35rem+0.8vw,2.45rem)] font-semibold tracking-[-0.05em] text-slate-950">
              {value}
            </p>
            {badge ? <div className="pb-1">{badge}</div> : null}
          </div>
          {helper ? <p className="mt-2 text-sm text-slate-600">{helper}</p> : null}
        </div>
        <div
          className={cn(
            'flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-[1.1rem] shadow-lg shadow-slate-200/80',
            styles.icon
          )}
        >
          <Icon className="h-5 w-5" />
        </div>
      </div>
      {(trend || note || href) && (
        <div className="relative mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100/90 pt-4">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            {trend ? (
              <span className="inline-flex rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-700">
                {trend}
              </span>
            ) : null}
            {note ? <span className="text-xs text-slate-500">{note}</span> : null}
          </div>
          {href ? (
            <span className="inline-flex items-center gap-1 text-xs font-semibold uppercase tracking-[0.16em] text-slate-600 transition group-hover:text-slate-950">
              Open
              <ArrowRight className="h-3.5 w-3.5" />
            </span>
          ) : null}
        </div>
      )}
    </MaybeLink>
  );
}

export function DashboardPanel({
  eyebrow,
  title,
  description,
  actions,
  children,
  footer,
  className,
  contentClassName,
}: DashboardPanelProps) {
  return (
    <section
      className={cn(
        'overflow-hidden rounded-[1.8rem] border border-slate-200/90 bg-white/96 shadow-[var(--ds-shadow-soft)]',
        className
      )}
    >
      <div className="border-b border-slate-100/90 px-5 py-5 sm:px-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0">
            {eyebrow ? (
              <p className="text-[0.68rem] font-semibold uppercase tracking-[0.22em] text-sky-700">
                {eyebrow}
              </p>
            ) : null}
            <h2 className="mt-2 text-[1.1rem] font-semibold tracking-[-0.03em] text-slate-950">
              {title}
            </h2>
            {description ? (
              <p className="mt-2 text-sm leading-6 text-slate-500">{description}</p>
            ) : null}
          </div>
          {actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}
        </div>
      </div>
      <div className={cn('px-5 py-5 sm:px-6', contentClassName)}>{children}</div>
      {footer ? (
        <div className="border-t border-slate-100/90 px-5 py-4 sm:px-6">{footer}</div>
      ) : null}
    </section>
  );
}

export function DashboardTimeline({
  items = [],
  emptyTitle,
  emptyDescription,
}: DashboardTimelineProps) {
  if (!items.length) {
    return (
      <EmptyState
        title={emptyTitle}
        description={emptyDescription}
      />
    );
  }

  return (
    <div className="space-y-4">
      {items.map((item, index) => {
        const body = (
          <div className="relative flex gap-4 rounded-[1.35rem] border border-slate-200 bg-white p-4 shadow-sm">
            <div className="relative flex flex-col items-center">
              <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-slate-950 text-xs font-semibold text-white">
                {index + 1}
              </span>
              {index < items.length - 1 ? (
                <span className="mt-2 h-full w-px bg-slate-200" />
              ) : null}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-950">{item.title}</p>
                  {item.description ? (
                    <p className="mt-1 text-sm leading-6 text-slate-600">{item.description}</p>
                  ) : null}
                </div>
                {item.badge ? (
                  <div>{item.badge}</div>
                ) : item.tone ? (
                  <StatusPill tone={item.tone}>{item.tone.replace(/_/g, ' ')}</StatusPill>
                ) : null}
              </div>
              {item.timestamp ? (
                <p className="mt-3 text-xs font-medium uppercase tracking-[0.16em] text-slate-400">
                  {item.timestamp}
                </p>
              ) : null}
            </div>
          </div>
        );

        return item.href ? (
          <Link key={item.id} href={item.href} className="block">
            {body}
          </Link>
        ) : (
          <div key={item.id}>{body}</div>
        );
      })}
    </div>
  );
}

export function DashboardBarList({
  items = [],
  emptyTitle,
  emptyDescription,
  maxValue,
}: DashboardBarListProps) {
  if (!items.length) {
    return (
      <EmptyState
        title={emptyTitle}
        description={emptyDescription}
      />
    );
  }

  const safeMax = Math.max(
    maxValue || 0,
    ...items.map((item) => (Number.isFinite(item.value) ? item.value : 0)),
    1
  );

  return (
    <div className="space-y-4">
      {items.map((item) => {
        const tone = toneStyles[item.tone || 'slate'];
        const width = Math.min(100, Math.round((item.value / safeMax) * 100));

        return (
          <div key={`${item.label}-${item.value}`} className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-slate-900">{item.label}</p>
                {item.helper ? (
                  <p className="mt-1 text-xs text-slate-500">{item.helper}</p>
                ) : null}
              </div>
              <div className="flex items-center gap-2">
                {item.badge}
                <span className="text-sm font-semibold text-slate-950">{item.value}</span>
              </div>
            </div>
            <div className="h-2.5 overflow-hidden rounded-full bg-slate-100">
              <div
                className={cn('h-full rounded-full transition-[width]', tone.bar)}
                style={{ width: `${Math.max(width, item.value > 0 ? 8 : 0)}%` }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function DashboardSkeletonPage() {
  return (
    <div className="space-y-6 animate-pulse">
      <div className="h-56 rounded-[2rem] bg-white/80 shadow-[var(--ds-shadow-soft)]" />
      <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, index) => (
          <div
            key={`kpi-skeleton-${index}`}
            className="h-44 rounded-[1.7rem] bg-white/80 shadow-[var(--ds-shadow-soft)]"
          />
        ))}
      </div>
      <div className="grid gap-6 xl:grid-cols-[1.3fr_0.7fr]">
        <div className="h-[420px] rounded-[1.8rem] bg-white/80 shadow-[var(--ds-shadow-soft)]" />
        <div className="h-[420px] rounded-[1.8rem] bg-white/80 shadow-[var(--ds-shadow-soft)]" />
      </div>
    </div>
  );
}
