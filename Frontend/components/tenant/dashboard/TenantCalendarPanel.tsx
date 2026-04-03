'use client';

import { useMemo, useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight, ListFilter } from 'lucide-react';
import { EmptyState, StatusPill } from '@/components/app/shared';
import { DashboardPanel } from '@/components/Dashboard/dashboard-primitives';

type CalendarView = 'month' | 'agenda';
type CalendarEventMap = Record<string, number>;

type AgendaItem = {
  id: string;
  title: string;
  subtitle?: string;
  dateValue?: string;
  href?: string;
  tone?: string;
};

type TenantCalendarPanelProps = {
  eventCounts?: CalendarEventMap;
  agendaItems?: AgendaItem[];
  title?: string;
  description?: string;
  className?: string;
};

type CalendarCell = {
  date: Date;
  isoDate: string;
  inCurrentMonth: boolean;
};

const weekdayLabels = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const formatIsoDate = (value: Date) => value.toISOString().slice(0, 10);

const buildCalendarGrid = (value: Date): CalendarCell[] => {
  const year = value.getFullYear();
  const month = value.getMonth();
  const monthStart = new Date(year, month, 1);
  const monthEnd = new Date(year, month + 1, 0);
  const gridStart = new Date(monthStart);
  const gridEnd = new Date(monthEnd);

  gridStart.setDate(monthStart.getDate() - monthStart.getDay());
  gridEnd.setDate(monthEnd.getDate() + (6 - monthEnd.getDay()));

  const cells: CalendarCell[] = [];
  const cursor = new Date(gridStart);

  while (cursor <= gridEnd) {
    cells.push({
      date: new Date(cursor),
      isoDate: formatIsoDate(cursor),
      inCurrentMonth: cursor.getMonth() === month,
    });
    cursor.setDate(cursor.getDate() + 1);
  }

  return cells;
};

export default function TenantCalendarPanel({
  eventCounts = {},
  agendaItems = [],
  title = 'Smart calendar',
  description = 'Track reminders, meetings, and visible tenant events across desktop and mobile.',
  className = '',
}: TenantCalendarPanelProps) {
  const [view, setView] = useState<CalendarView>('month');
  const [activeDate, setActiveDate] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });

  const cells = useMemo(() => buildCalendarGrid(activeDate), [activeDate]);
  const monthLabel = activeDate.toLocaleDateString(undefined, {
    month: 'long',
    year: 'numeric',
  });
  const todayIso = formatIsoDate(new Date());

  return (
    <DashboardPanel
      className={className}
      eyebrow="Calendar"
      title={title}
      description={description}
      actions={
        <div className="flex items-center gap-2 rounded-full border border-slate-200 bg-slate-50 p-1">
          {[
            { key: 'month', label: 'Month' },
            { key: 'agenda', label: 'Agenda' },
          ].map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setView(item.key as CalendarView)}
              className={`rounded-full px-3 py-2 text-xs font-semibold uppercase tracking-[0.18em] transition ${
                view === item.key
                  ? 'bg-slate-950 text-white'
                  : 'text-slate-600 hover:bg-white'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveDate((current) => new Date(current.getFullYear(), current.getMonth() - 1, 1))}
              className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-50"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setActiveDate((current) => new Date(current.getFullYear(), current.getMonth() + 1, 1))}
              className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-50"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                const today = new Date();
                setActiveDate(new Date(today.getFullYear(), today.getMonth(), 1));
              }}
              className="inline-flex items-center gap-2 rounded-xl bg-slate-950 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800"
            >
              <CalendarDays className="h-4 w-4" />
              Today
            </button>
          </div>
          <div className="inline-flex items-center gap-2 rounded-full bg-slate-50 px-3 py-2 text-sm font-semibold text-slate-700">
            <ListFilter className="h-4 w-4 text-slate-400" />
            {monthLabel}
          </div>
        </div>

        {view === 'month' ? (
          <div className="overflow-hidden rounded-[1.35rem] border border-slate-200">
            <div className="grid grid-cols-7 border-b border-slate-200 bg-[linear-gradient(180deg,#eff6ff_0%,#f8fafc_100%)]">
              {weekdayLabels.map((label) => (
                <div key={label} className="px-2 py-3 text-center text-xs font-semibold uppercase tracking-[0.18em] text-slate-500 sm:text-sm">
                  {label}
                </div>
              ))}
            </div>
            <div className="grid grid-cols-7">
              {cells.map((cell, index) => {
                const count = eventCounts[cell.isoDate] || 0;
                const isToday = cell.isoDate === todayIso;
                return (
                  <div
                    key={`${cell.isoDate}-${index}`}
                    className={`min-h-[84px] border-b border-r border-slate-100 p-2 sm:min-h-[110px] sm:p-3 ${
                      index % 7 === 6 ? 'border-r-0' : ''
                    } ${cell.inCurrentMonth ? 'bg-white text-slate-700' : 'bg-slate-50/70 text-slate-400'}`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className={`inline-flex h-7 w-7 items-center justify-center rounded-full text-xs font-semibold sm:h-8 sm:w-8 sm:text-sm ${
                        isToday ? 'bg-slate-950 text-white' : cell.inCurrentMonth ? 'bg-slate-100 text-slate-700' : 'bg-transparent text-slate-400'
                      }`}>
                        {cell.date.getDate()}
                      </span>
                      {count ? (
                        <span className="rounded-full bg-sky-50 px-2 py-1 text-[11px] font-semibold text-sky-700">
                          {count}
                        </span>
                      ) : null}
                    </div>
                    <div className="mt-4 flex flex-wrap gap-1.5">
                      {count ? Array.from({ length: Math.min(count, 3) }).map((_, dotIndex) => (
                        <span key={`${cell.isoDate}-dot-${dotIndex}`} className="h-2.5 w-2.5 rounded-full bg-sky-500" />
                      )) : <span className="text-[11px] uppercase tracking-[0.14em] text-slate-300">Free</span>}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ) : agendaItems.length ? (
          <div className="space-y-3">
            {agendaItems.slice(0, 8).map((item) => (
              <div key={item.id} className="rounded-[1.2rem] border border-slate-100 bg-[linear-gradient(180deg,#ffffff_0%,#f8fbff_100%)] p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-slate-950">{item.title}</p>
                    {item.subtitle ? <p className="mt-1 text-sm text-slate-500">{item.subtitle}</p> : null}
                  </div>
                  {item.tone ? <StatusPill tone={item.tone}>{item.tone.replace(/_/g, ' ')}</StatusPill> : null}
                </div>
                <p className="mt-3 text-xs uppercase tracking-[0.16em] text-slate-400">
                  {item.dateValue ? new Date(item.dateValue).toLocaleString() : 'No date'}
                </p>
              </div>
            ))}
          </div>
        ) : (
          <EmptyState
            title="No agenda items"
            description="Upcoming reminders, tasks, and leave records will appear here when they exist."
          />
        )}
      </div>
    </DashboardPanel>
  );
}
