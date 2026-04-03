'use client';

import { useMemo, useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight, ListFilter } from 'lucide-react';

type CalendarView = 'month' | 'week' | 'day' | 'list';

type CalendarEventMap = Record<string, number>;

type TenantCalendarPanelProps = {
  eventCounts?: CalendarEventMap;
  title?: string;
  description?: string;
  className?: string;
};

type CalendarCell = {
  date: Date;
  isoDate: string;
  inCurrentMonth: boolean;
};

const calendarViews: { key: CalendarView; label: string }[] = [
  { key: 'month', label: 'Month' },
  { key: 'week', label: 'Week' },
  { key: 'day', label: 'Day' },
  { key: 'list', label: 'List' },
];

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
  title = 'Calendar',
  description = 'Track the month at a glance. Follow-up dates are highlighted when activity is scheduled.',
  className = '',
}: TenantCalendarPanelProps) {
  const [view, setView] = useState<CalendarView>('month');
  const [activeDate, setActiveDate] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });

  const cells = useMemo(() => buildCalendarGrid(activeDate), [activeDate]);
  const todayIso = formatIsoDate(new Date());
  const monthLabel = activeDate.toLocaleDateString(undefined, {
    month: 'long',
    year: 'numeric',
  });

  return (
    <section
      className={`overflow-hidden rounded-[1.75rem] border border-white/70 bg-white/95 p-5 shadow-[0_28px_80px_rgba(15,23,42,0.08)] backdrop-blur ${className}`.trim()}
    >
      <div className="flex flex-col gap-4 border-b border-slate-100 pb-4 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-sky-600">
            Planner
          </p>
          <h3 className="mt-2 text-xl font-semibold text-slate-950">{title}</h3>
          <p className="mt-2 text-sm text-slate-500">{description}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200 bg-slate-50/90 p-1">
          {calendarViews.map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setView(item.key)}
              className={`rounded-xl px-3 py-2 text-sm font-medium transition ${
                view === item.key
                  ? 'bg-[linear-gradient(135deg,#2563eb_0%,#4f46e5_100%)] text-white shadow-sm'
                  : 'text-slate-600 hover:bg-white'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-5 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() =>
              setActiveDate(
                (current) => new Date(current.getFullYear(), current.getMonth() - 1, 1)
              )
            }
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-50"
            aria-label="Previous month"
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
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-50"
            aria-label="Next month"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              const today = new Date();
              setActiveDate(new Date(today.getFullYear(), today.getMonth(), 1));
              setView('month');
            }}
            className="inline-flex items-center gap-2 rounded-xl bg-[linear-gradient(135deg,#0ea5e9_0%,#2563eb_100%)] px-4 py-2.5 text-sm font-semibold text-white shadow-lg shadow-sky-200 transition hover:brightness-105"
          >
            <CalendarDays className="h-4 w-4" />
            Today
          </button>
        </div>

        <div className="flex items-center gap-3">
          <h4 className="text-lg font-semibold uppercase tracking-[0.08em] text-slate-900">
            {monthLabel}
          </h4>
          {view !== 'month' ? (
            <div className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-medium text-slate-500">
              <ListFilter className="h-3.5 w-3.5" />
              {view} view preview
            </div>
          ) : null}
        </div>
      </div>

      <div className="mt-5 overflow-hidden rounded-[1.5rem] border border-slate-200">
        <div className="grid grid-cols-7 border-b border-slate-200 bg-[linear-gradient(180deg,#eff6ff_0%,#f8fafc_100%)]">
          {weekdayLabels.map((label) => (
            <div
              key={label}
              className="px-3 py-3 text-center text-sm font-semibold text-slate-700"
            >
              {label}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-7">
          {cells.map((cell, index) => {
            const eventCount = eventCounts[cell.isoDate] || 0;
            const isToday = cell.isoDate === todayIso;

            return (
              <div
                key={`${cell.isoDate}-${index}`}
                className={`min-h-[106px] border-b border-r border-slate-100 p-3 ${
                  index % 7 === 6 ? 'border-r-0' : ''
                } ${!cell.inCurrentMonth ? 'bg-slate-50/70 text-slate-400' : 'bg-white text-slate-700'}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <span
                    className={`inline-flex h-8 w-8 items-center justify-center rounded-full text-sm font-semibold ${
                      isToday
                        ? 'bg-sky-600 text-white'
                        : cell.inCurrentMonth
                          ? 'bg-slate-100 text-slate-700'
                          : 'bg-transparent text-slate-400'
                    }`}
                  >
                    {cell.date.getDate()}
                  </span>
                  {eventCount ? (
                    <span className="rounded-full bg-sky-50 px-2 py-1 text-xs font-semibold text-sky-700">
                      {eventCount}
                    </span>
                  ) : null}
                </div>
                {eventCount ? (
                  <div className="mt-6 flex flex-wrap gap-1.5">
                    {Array.from({ length: Math.min(eventCount, 3) }).map((_, dotIndex) => (
                      <span
                        key={`${cell.isoDate}-dot-${dotIndex}`}
                        className="h-2.5 w-2.5 rounded-full bg-sky-500"
                      />
                    ))}
                    {eventCount > 3 ? (
                      <span className="text-xs font-medium text-slate-500">+{eventCount - 3}</span>
                    ) : null}
                  </div>
                ) : (
                  <div className="mt-8 text-xs text-slate-400">No events</div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
