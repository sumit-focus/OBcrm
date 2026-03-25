'use client';

import React, { ReactNode } from 'react';

export default function SuperAdminLayout({ children }: { children: ReactNode }) {
    return <div className="min-h-screen bg-slate-50">{children}</div>;
}