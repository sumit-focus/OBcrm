'use client';

import React, { ReactNode } from 'react';

interface AppShellProps {
    title: string;
    description?: string;
    actions?: ReactNode;
    children: ReactNode;
}

export default function AppShell({ title, description, actions, children }: AppShellProps) {
    return (
        <div className="flex flex-col w-full min-h-[calc(100vh-4rem)]">
            <header className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                <div>
                    <h1 className="text-3xl font-semibold tracking-tight text-slate-950">{title}</h1>
                    {description && <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600">{description}</p>}
                </div>
                {actions && <div className="flex shrink-0 gap-3">{actions}</div>}
            </header>
            <main className="flex-1">{children}</main>
        </div>
    );
}