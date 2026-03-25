'use client';

import React from 'react';

export const LoadingState = ({ label = 'Loading...' }: { label?: string }) => (
    <div className="flex min-h-[400px] items-center justify-center">
        <div className="flex flex-col items-center gap-4 text-slate-500">
            <div className="h-8 w-8 animate-spin rounded-full border-4 border-slate-200 border-t-slate-900"></div>
            <p className="text-sm font-medium">{label}</p>
        </div>
    </div>
);

export const ErrorState = ({ message, onRetry }: { message: string; onRetry?: () => void }) => (
    <div className="flex items-center justify-between gap-4 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-rose-700">
        <p className="text-sm font-medium">{message}</p>
        {onRetry && (
            <button onClick={onRetry} className="rounded-xl bg-white px-4 py-2 text-sm font-semibold border border-rose-200 transition hover:bg-rose-50">
                Retry
            </button>
        )}
    </div>
);

export const EmptyState = ({ icon: Icon, title, description, actionLabel, onAction }: any) => (
    <div className="flex flex-col items-center justify-center rounded-[2rem] border border-dashed border-slate-300 bg-slate-50 p-12 text-center">
        {Icon && <Icon className="mb-4 h-12 w-12 text-slate-400" />}
        <h3 className="text-lg font-semibold text-slate-900">{title}</h3>
        {description && <p className="mt-2 max-w-sm text-sm text-slate-500">{description}</p>}
        {onAction && actionLabel && (
            <button onClick={onAction} className="mt-6 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800">
                {actionLabel}
            </button>
        )}
    </div>
);

export const StatusPill = ({ tone, children }: { tone?: string; children: React.ReactNode }) => {
    const toneMap: Record<string, string> = {
        completed: 'bg-emerald-100 text-emerald-800 border-emerald-200',
        pending: 'bg-amber-100 text-amber-800 border-amber-200',
        lost: 'bg-rose-100 text-rose-800 border-rose-200',
        due_today: 'bg-blue-100 text-blue-800 border-blue-200',
        draft: 'bg-slate-100 text-slate-800 border-slate-200',
    };
    const style = toneMap[tone || ''] || toneMap.draft;

    return (
        <span className={`inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-semibold uppercase tracking-wide ${style}`}>
            {children}
        </span>
    );
};

export const MetricCard = ({ label, value, helper, icon: Icon, accent }: any) => (
    <div className="flex items-start gap-4 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-white ${accent || 'bg-slate-900'}`}>
            {Icon && <Icon className="h-6 w-6" />}
        </div>
        <div>
            <p className="text-sm font-medium text-slate-500">{label}</p>
            <p className="mt-1 text-2xl font-bold text-slate-900">{value}</p>
            {helper && <p className="mt-1 text-sm text-slate-400">{helper}</p>}
        </div>
    </div>
);

export const formatDateTime = (date: string | Date) => new Date(date).toLocaleString();
export const formatDate = (date: string | Date) => new Date(date).toLocaleDateString();
export const formatCurrency = (amount: number, currency = 'USD') =>
    new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(amount);
export const getInitials = (name: string) =>
    (name || '').split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase();

export const upsertById = (collection: any[], item: any) => {
    const i = collection.findIndex(x => x.id === item.id || x._id === item._id);
    if (i > -1) {
        return [...collection.slice(0, i), { ...collection[i], ...item }, ...collection.slice(i + 1)];
    }
    return [...collection, item];
};