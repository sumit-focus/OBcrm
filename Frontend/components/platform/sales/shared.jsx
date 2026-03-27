'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { BarChart3, CalendarClock, KanbanSquare, ListFilter, Settings2 } from 'lucide-react';
import { SectionCard } from '@/components/app/design-system';
import { StatusPill, formatCurrency, formatDateTime } from '@/components/app/shared';

export const inputClassName =
  'w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-900 outline-none transition focus:border-teal-500 focus:bg-white';

export const textareaClassName = `${inputClassName} min-h-[120px] resize-y`;

export const SALES_NAV_ITEMS = [
  {
    href: '/platform/sales/dashboard',
    label: 'Dashboard',
    icon: BarChart3,
  },
  {
    href: '/platform/sales/pipeline',
    label: 'Pipeline',
    icon: KanbanSquare,
  },
  {
    href: '/platform/sales/lookup',
    label: 'Lookup',
    icon: ListFilter,
  },
  {
    href: '/platform/sales/accounts',
    label: 'Accounts',
    icon: CalendarClock,
  },
  {
    href: '/platform/sales/settings',
    label: 'Settings',
    icon: Settings2,
  },
];

export const stageTone = (stage = '', status = '') => {
  const key = String(stage || status || '').toLowerCase();
  if (['won', 'active'].includes(key)) {
    return 'completed';
  }
  if (['lost', 'rejected', 'inactive'].includes(key)) {
    return 'lost';
  }
  if (['proposal_sent', 'negotiation', 'qualified', 'demo_scheduled', 'demo_completed'].includes(key)) {
    return 'due_today';
  }
  if (['overdue', 'urgent'].includes(key)) {
    return 'lost';
  }
  return 'pending';
};

export const priorityTone = (priority = '') => {
  const key = String(priority || '').toLowerCase();
  if (key === 'urgent') {
    return 'lost';
  }
  if (key === 'high') {
    return 'due_today';
  }
  if (key === 'medium') {
    return 'pending';
  }
  return 'draft';
};

export const taskTone = (status = '') => {
  const key = String(status || '').toLowerCase();
  if (key === 'completed') {
    return 'completed';
  }
  if (key === 'overdue') {
    return 'lost';
  }
  if (key === 'open') {
    return 'due_today';
  }
  return 'draft';
};

export const dateInputValue = (value) => {
  if (!value) {
    return '';
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return '';
  }
  return date.toISOString().slice(0, 10);
};

export const timeInputValue = (value) => {
  if (!value) {
    return '';
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return '';
  }
  return date.toISOString().slice(11, 16);
};

export function downloadBlobFile(data, filename, type = 'text/csv;charset=utf-8;') {
  const blob = new Blob([data], { type });
  const url = window.URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  window.URL.revokeObjectURL(url);
}

export function SalesWorkspaceNav() {
  const pathname = usePathname();

  return (
    <SectionCard className="p-4">
      <div className="flex flex-wrap gap-2">
        {SALES_NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = pathname?.startsWith(item.href);

          return (
            <Link
              key={item.href}
              href={item.href}
              className={`inline-flex items-center gap-2 rounded-2xl px-4 py-3 text-sm font-semibold transition ${
                active
                  ? 'bg-slate-900 text-white shadow-sm'
                  : 'bg-slate-50 text-slate-700 ring-1 ring-slate-200 hover:bg-white'
              }`}
            >
              <Icon className="h-4 w-4" />
              {item.label}
            </Link>
          );
        })}
      </div>
    </SectionCard>
  );
}

export function LeadMetaPills({ lead }) {
  return (
    <div className="flex flex-wrap gap-2">
      <StatusPill tone={stageTone(lead?.pipelineStage, lead?.status)}>
        {lead?.pipelineStage || lead?.status || 'open'}
      </StatusPill>
      <StatusPill tone={priorityTone(lead?.priority)}>{lead?.priority || 'medium'}</StatusPill>
      {lead?.desiredPlan ? <StatusPill tone="draft">{lead.desiredPlan}</StatusPill> : null}
      {lead?.estimatedDealValue ? (
        <StatusPill tone="pending">{formatCurrency(Number(lead.estimatedDealValue || 0))}</StatusPill>
      ) : null}
    </div>
  );
}

export function MiniTimeline({ items = [] }) {
  if (!items.length) {
    return (
      <p className="text-sm text-slate-500">
        No activity logged yet.
      </p>
    );
  }

  return (
    <div className="space-y-3">
      {items.map((item) => (
        <div key={item._id || item.id || `${item.type}-${item.createdAt}`} className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="font-semibold text-slate-900">{item.title || item.type || 'Activity'}</p>
              <p className="mt-1 text-sm text-slate-500">{item.description || 'No description recorded.'}</p>
            </div>
            <StatusPill tone={stageTone(item.outcome, item.type)}>{item.outcome || item.type || 'logged'}</StatusPill>
          </div>
          <div className="mt-3 flex flex-wrap gap-3 text-xs text-slate-500">
            <span>{formatDateTime(item.createdAt || new Date())}</span>
            {item?.createdBy?.name ? <span>By {item.createdBy.name}</span> : null}
          </div>
        </div>
      ))}
    </div>
  );
}
