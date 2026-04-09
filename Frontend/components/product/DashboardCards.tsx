'use client';

import type { LucideIcon } from 'lucide-react';
import { DashboardKpiCard } from '@/components/Dashboard/dashboard-primitives';

export type DashboardCardItem = {
  label: React.ReactNode;
  value: React.ReactNode;
  helper?: React.ReactNode;
  note?: React.ReactNode;
  trend?: React.ReactNode;
  badge?: React.ReactNode;
  icon: LucideIcon;
  tone?: 'slate' | 'sky' | 'teal' | 'emerald' | 'violet' | 'indigo' | 'amber' | 'rose';
  href?: string;
};

export default function DashboardCards({
  items,
  className = '',
}: {
  items: DashboardCardItem[];
  className?: string;
}) {
  return (
    <div className={`grid gap-4 md:grid-cols-2 xl:grid-cols-4 ${className}`.trim()}>
      {items.map((item) => (
        <DashboardKpiCard key={String(item.label)} {...item} />
      ))}
    </div>
  );
}
