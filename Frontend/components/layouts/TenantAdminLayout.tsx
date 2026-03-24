'use client';

import React from 'react';
import TenantAdminSidebar from '@/TenantAdminSidebar';
import Header from '@/Header';
import { ThemeProvider } from '@/ThemeContext';
import RoleGuard from '@/RoleGuard';
import DashboardShell from '@/components/dashboard/DashboardShell';

export default function TenantAdminLayout({ children }: { children: React.ReactNode }) {
    return (
        <RoleGuard allowedRoles={['ADMIN']}>
            <ThemeProvider>
                <DashboardShell sidebar={<TenantAdminSidebar />} topbar={<Header />} mainClassName="flex-1 p-6 pb-24 overflow-x-hidden">
                    {children}
                </DashboardShell>
            </ThemeProvider>
        </RoleGuard>
    );
}
