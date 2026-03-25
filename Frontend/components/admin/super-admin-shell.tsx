'use client';
import React from 'react';
import SuperAdminSidebar from '@/components/SuperAdminSidebar';
import Header from '@/components/Header';
import DashboardShell from '@/components/Dashboard/DashboardShell';

export default function SuperAdminShell({ children }: { children: React.ReactNode }) {
    return (
        <DashboardShell sidebar={<SuperAdminSidebar />} topbar={<Header />} sidebarWidth="ml-72">
            {children}
        </DashboardShell>
    );
}
