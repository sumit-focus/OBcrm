'use client';
import React from 'react';
import Header from '@/components/Header';
import Sidebar from '@/components/Sidebar';
import DashboardShell from '@/components/Dashboard/DashboardShell';

export default function StaffLayout({ children }: { children: React.ReactNode }) {
    return (
        <DashboardShell sidebar={<Sidebar />} topbar={<Header />}>
            {children}
        </DashboardShell>
    );
}
