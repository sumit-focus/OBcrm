'use client';
import React from 'react';
import SuperAdminSidebar from '@/SuperAdminSidebar';
import Header from '@/Header';
import DashboardShell from '@/components/dashboard/DashboardShell';

export default function SuperAdminShell({ children }: { children: React.ReactNode }) {
    return (
        <DashboardShell sidebar={<SuperAdminSidebar />} topbar={<Header />} sidebarWidth="ml-72">
            {children}
        </DashboardShell>
    );
}
