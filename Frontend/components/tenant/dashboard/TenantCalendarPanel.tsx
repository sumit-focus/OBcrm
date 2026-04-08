'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  ListFilter,
  Clock3,
  Sparkles,
} from 'lucide-react';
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

const formatIsoDate = (value: Date) => {
  const year = value.getFullYear();
  const month = String(value.getMonth() + 1).padStart(2, '0');
  const day = String(value.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const isValidDate = (value?: string) => {
  if (!value) return false;
  return !Number.isNaN(new Date(value).getTime());
};

const formatAgendaDate = (value?: string) => {
  if (!isValidDate(value)) return 'No date';
  return new Date(value as string).toLocaleString();
};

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

const getAgendaTone = (tone?: string) => tone || 'pending';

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

  const totalVisibleEvents = useMemo(
    () => Object.values(eventCounts).reduce((sum, value) => sum + Number(value || 0), 0),
    [eventCounts]
  );

  const sortedAgendaItems = useMemo(() => {
    return [...agendaItems]
      .sort((a, b) => {
        const aTime = isValidDate(a.dateValue) ? new Date(a.dateValue as string).getTime() : Number.MAX_SAFE_INTEGER;
        const bTime = isValidDate(b.dateValue) ? new Date(b.dateValue as string).getTime() : Number.MAX_SAFE_INTEGER;
        return aTime - bTime;
      })
      .slice(0, 8);
  }, [agendaItems]);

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
              className={`rounded-full px-3 py-2 text-[11px] font-semibold uppercase tracking-[0.16em] transition sm:text-xs ${
                view === item.key
                  ? 'bg-slate-950 text-white shadow-sm'
                  : 'text-slate-600 hover:bg-white'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      }
    >
      <div className="flex flex-col gap-5">
        <div className="grid gap-3 lg:grid-cols-[1fr_auto] lg:items-center">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-2xl border border-slate-200 bg-gradient-to-br from-slate-950 to-slate-800 p-4 text-white shadow-sm">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-slate-300">
                <CalendarDays className="h-4 w-4" />
                Active month
              </div>
              <p className="mt-3 text-xl font-semibold tracking-tight">{monthLabel}</p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">
                <Sparkles className="h-4 w-4" />
                Visible events
              </div>
              <p className="mt-3 text-xl font-semibold tracking-tight text-slate-900">
                {totalVisibleEvents}
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">
                <Clock3 className="h-4 w-4" />
                Agenda items
              </div>
              <p className="mt-3 text-xl font-semibold tracking-tight text-slate-900">
                {agendaItems.length}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() =>
                setActiveDate(
                  (current) => new Date(current.getFullYear(), current.getMonth() - 1, 1)
                )
              }
              className="inline-flex h-10 w-10 items-center justify-center rounded-2xl border border-slate-200 bg-white text-slate-600 transition hover:-translate-y-0.5 hover:bg-slate-50"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() =>
                setActiveDate(
                  (current) => new Date(current.getFullYear(), current.getMonth() + 1, 1)
                )
              }
              className="inline-flex h-10 w-10 items-center justify-center rounded-2xl border border-slate-200 bg-white text-slate-600 transition hover:-translate-y-0.5 hover:bg-slate-50"
            >
              <ChevronRight className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => {
                const today = new Date();
                setActiveDate(new Date(today.getFullYear(), today.getMonth(), 1));
              }}
              className="inline-flex items-center gap-2 rounded-2xl bg-slate-950 px-4 py-2.5 text-sm font-semibold text-white transition hover:-translate-y-0.5 hover:bg-slate-800"
            >
              <CalendarDays className="h-4 w-4" />
              Today
            </button>

            <div className="inline-flex items-center gap-2 rounded-full bg-slate-50 px-3 py-2 text-sm font-semibold text-slate-700">
              <ListFilter className="h-4 w-4 text-slate-400" />
              {monthLabel}
            </div>
          </div>
        </div>

        {view === 'month' ? (
          <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
            <div className="grid grid-cols-7 border-b border-slate-200 bg-slate-50">
              {weekdayLabels.map((label) => (
                <div
                  key={label}
                  className="px-2 py-3 text-center text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-500 sm:text-xs"
                >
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
                    className={`min-h-[90px] border-b border-r border-slate-100 p-2 sm:min-h-[120px] sm:p-3 ${
                      index % 7 === 6 ? 'border-r-0' : ''
                    } ${
                      cell.inCurrentMonth
                        ? 'bg-white text-slate-700'
                        : 'bg-slate-50/70 text-slate-400'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span
                        className={`inline-flex h-7 w-7 items-center justify-center rounded-full text-xs font-semibold sm:h-8 sm:w-8 sm:text-sm ${
                          isToday
                            ? 'bg-slate-950 text-white'
                            : cell.inCurrentMonth
                            ? 'bg-slate-100 text-slate-700'
                            : 'bg-transparent text-slate-400'
                        }`}
                      >
                        {cell.date.getDate()}
                      </span>

                      {count > 0 ? (
                        <span className="rounded-full bg-sky-50 px-2 py-1 text-[11px] font-semibold text-sky-700">
                          {count}
                        </span>
                      ) : null}
                    </div>

                    <div className="mt-4 flex flex-wrap gap-1.5">
                      {count > 0 ? (
                        Array.from({ length: Math.min(count, 3) }).map((_, dotIndex) => (
                          <span
                            key={`${cell.isoDate}-dot-${dotIndex}`}
                            className="h-2 w-2 rounded-full bg-sky-500"
                          />
                        ))
                      ) : (
                        <span className="text-[11px] uppercase tracking-[0.14em] text-slate-300">
                          Free
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ) : sortedAgendaItems.length ? (
          <div className="space-y-3">
            {sortedAgendaItems.map((item) => {
              const content = (
                <div className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm transition hover:-translate-y-0.5 hover:bg-slate-50/70">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-slate-950">
                        {item.title}
                      </p>
                      {item.subtitle ? (
                        <p className="mt-1 text-sm text-slate-500">{item.subtitle}</p>
                      ) : null}
                    </div>

                    <StatusPill tone={getAgendaTone(item.tone)}>
                      {getAgendaTone(item.tone).replace(/_/g, ' ')}
                    </StatusPill>
                  </div>

                  <p className="mt-3 text-xs uppercase tracking-[0.14em] text-slate-400">
                    {formatAgendaDate(item.dateValue)}
                  </p>
                </div>
              );

              if (item.href) {
                return (
                  <Link key={item.id} href={item.href}>
                    {content}
                  </Link>
                );
              }

              return <div key={item.id}>{content}</div>;
            })}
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