'use client';

import React from 'react';
import TenantAdminSidebar from '@/components/TenantAdminSidebar';
import Header from '@/components/Header';
import { ThemeProvider } from '@/context/ThemeContext';
import RoleGuard from '@/RoleGuard';
import DashboardShell from '@/components/Dashboard/DashboardShell';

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
