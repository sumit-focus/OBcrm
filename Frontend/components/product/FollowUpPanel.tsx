'use client';

import { useMemo, useState } from 'react';
import { CalendarDays, Clock3, PhoneCall } from 'lucide-react';
import { EmptyState, StatusPill, formatDateTime } from '@/components/app/shared';

type FollowUpPanelProps = {
  items: any[];
  onComplete?: (item: any) => void;
};

const toDateKey = (value?: string) => {
  if (!value) {
    return '';
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return '';
  }

  return date.toISOString().slice(0, 10);
};

const startOfToday = () => {
  const next = new Date();
  next.setHours(0, 0, 0, 0);
  return next;
};

export default function FollowUpPanel({
  items,
  onComplete,
}: FollowUpPanelProps) {
  const today = startOfToday();
  const todayKey = today.toISOString().slice(0, 10);
  const [selectedDate, setSelectedDate] = useState<'all' | string>('all');

  const dayCards = useMemo(() => {
    return Array.from({ length: 7 }, (_, index) => {
      const date = new Date(today);
      date.setDate(today.getDate() + index);
      const key = date.toISOString().slice(0, 10);
      const count = items.filter((item) => toDateKey(item.scheduledAt) === key).length;

      return {
        key,
        label: date.toLocaleDateString(undefined, { weekday: 'short' }),
        day: date.getDate(),
        count,
      };
    });
  }, [items, today]);

  const visibleItems = useMemo(() => {
    const sortedItems = [...items].sort(
      (left, right) =>
        new Date(left?.scheduledAt || 0).getTime() - new Date(right?.scheduledAt || 0).getTime()
    );

    if (selectedDate === 'all') {
      return sortedItems;
    }

    return sortedItems.filter((item) => toDateKey(item.scheduledAt) === selectedDate);
  }, [items, selectedDate]);

  const overdueCount = items.filter((item) => {
    if (String(item?.status || '').toLowerCase() === 'completed') {
      return false;
    }

    const scheduledAt = new Date(item?.scheduledAt || 0).getTime();
    return Number.isFinite(scheduledAt) && scheduledAt < Date.now();
  }).length;

  const resolvedDueTodayCount = items.filter((item) => {
    if (String(item?.status || '').toLowerCase() === 'completed') {
      return false;
    }

    return toDateKey(item.scheduledAt) === todayKey;
  }).length;

  return (
    <div className="grid gap-6 xl:grid-cols-[340px_minmax(0,1fr)]">
      <section className="rounded-[1.9rem] border border-slate-200/90 bg-white/95 p-5 shadow-[0_24px_80px_rgba(15,23,42,0.08)]">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[0.68rem] font-semibold uppercase tracking-[0.22em] text-sky-700">
              Calendar Hybrid
            </p>
            <h3 className="mt-2 text-xl font-semibold text-slate-950">Follow-up pulse</h3>
            <p className="mt-2 text-sm text-slate-500">
              Review the next week, focus the queue by date, and complete tasks without leaving the workflow.
            </p>
          </div>
          <div className="rounded-2xl bg-slate-900 px-3 py-2 text-xs font-semibold uppercase tracking-[0.18em] text-white">
            {items.length} total
          </div>
        </div>

        <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-1">
          <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-4">
            <p className="text-[0.68rem] font-semibold uppercase tracking-[0.2em] text-rose-600">Overdue</p>
            <p className="mt-2 text-3xl font-semibold text-rose-900">{overdueCount}</p>
            <p className="mt-2 text-sm text-rose-700">Immediate follow-up recovery needed.</p>
          </div>
          <div className="rounded-2xl border border-sky-200 bg-sky-50 px-4 py-4">
            <p className="text-[0.68rem] font-semibold uppercase tracking-[0.2em] text-sky-600">Due today</p>
            <p className="mt-2 text-3xl font-semibold text-sky-900">{resolvedDueTodayCount}</p>
            <p className="mt-2 text-sm text-sky-700">Counsellor actions scheduled for the current day.</p>
          </div>
        </div>

        <div className="mt-5 space-y-3">
          <button
            type="button"
            onClick={() => setSelectedDate('all')}
            className={`flex w-full items-center justify-between rounded-2xl border px-4 py-3 text-left transition ${
              selectedDate === 'all'
                ? 'border-slate-900 bg-slate-900 text-white'
                : 'border-slate-200 bg-slate-50 text-slate-900'
            }`}
          >
            <div>
              <p className="text-sm font-semibold">All scheduled follow-ups</p>
              <p className={`text-xs ${selectedDate === 'all' ? 'text-slate-300' : 'text-slate-500'}`}>
                Full tenant queue
              </p>
            </div>
            <CalendarDays className="h-4 w-4" />
          </button>

          <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-1">
            {dayCards.map((dayCard) => (
              <button
                type="button"
                key={dayCard.key}
                onClick={() => setSelectedDate(dayCard.key)}
                className={`flex items-center justify-between rounded-2xl border px-4 py-3 text-left transition ${
                  selectedDate === dayCard.key
                    ? 'border-slate-900 bg-slate-900 text-white'
                    : 'border-slate-200 bg-white text-slate-900 hover:bg-slate-50'
                }`}
              >
                <div>
                  <p className="text-sm font-semibold">{dayCard.label}</p>
                  <p className={`text-xs ${selectedDate === dayCard.key ? 'text-slate-300' : 'text-slate-500'}`}>
                    {dayCard.day}
                  </p>
                </div>
                <div className="rounded-full bg-white/10 px-2.5 py-1 text-xs font-semibold">
                  {dayCard.count}
                </div>
              </button>
            ))}
          </div>
        </div>
      </section>

      <section className="rounded-[1.9rem] border border-slate-200/90 bg-white/95 p-6 shadow-[0_24px_80px_rgba(15,23,42,0.08)]">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-[0.68rem] font-semibold uppercase tracking-[0.22em] text-slate-500">Execution Queue</p>
            <h3 className="mt-2 text-xl font-semibold text-slate-950">
              {selectedDate === 'all' ? 'All visible follow-ups' : `Follow-ups for ${selectedDate}`}
            </h3>
          </div>
          <div className="rounded-full bg-slate-50 px-3 py-2 text-sm font-semibold text-slate-700">
            {visibleItems.length} records
          </div>
        </div>

        {visibleItems.length ? (
          <div className="mt-6 space-y-4">
            {visibleItems.map((item) => (
              <article key={item._id} className="rounded-[1.6rem] border border-slate-200 bg-slate-50/70 p-5 transition hover:border-slate-300 hover:bg-white">
                <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h4 className="text-base font-semibold text-slate-950">{item.leadName}</h4>
                      <StatusPill tone={item.status || 'pending'}>{item.status || 'pending'}</StatusPill>
                      {item.outcomeType ? (
                        <StatusPill tone={item.outcomeType}>{String(item.outcomeType).replace(/_/g, ' ')}</StatusPill>
                      ) : null}
                    </div>
                    <p className="mt-2 text-sm text-slate-500">
                      {item.mobile || item.phone || item.email || 'No contact info'}
                    </p>
                    <div className="mt-4 flex flex-wrap gap-3 text-sm text-slate-600">
                      <span className="inline-flex items-center gap-2">
                        <CalendarDays className="h-4 w-4 text-slate-400" />
                        {formatDateTime(item.scheduledAt)}
                      </span>
                      <span className="inline-flex items-center gap-2">
                        <PhoneCall className="h-4 w-4 text-slate-400" />
                        {String(item.method || item.type || 'call').replace(/_/g, ' ')}
                      </span>
                      <span className="inline-flex items-center gap-2">
                        <Clock3 className="h-4 w-4 text-slate-400" />
                        {item.assignedCounsellor?.name || item.counsellorName || 'Unassigned counsellor'}
                      </span>
                      {item.branchName ? (
                        <span className="inline-flex items-center gap-2 rounded-full bg-white px-3 py-1 text-xs font-semibold text-slate-600 ring-1 ring-slate-200">
                          {item.branchName}
                        </span>
                      ) : null}
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {String(item.status || '').toLowerCase() !== 'completed' ? (
                      <button
                        type="button"
                        onClick={() => onComplete?.(item)}
                        className="rounded-2xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800"
                      >
                        Complete & schedule next
                      </button>
                    ) : null}
                  </div>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="mt-6">
            <EmptyState
              title="No follow-ups for this date"
              description="Try another day chip or open the full queue to review the remaining workflow."
            />
          </div>
        )}
      </section>
    </div>
  );
}
