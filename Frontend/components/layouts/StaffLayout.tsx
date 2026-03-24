'use client';
import React from 'react';
import Header from '@/Header';
import Sidebar from '@/Sidebar';
import DashboardShell from '@/components/dashboard/DashboardShell';

export default function StaffLayout({ children }: { children: React.ReactNode }) {
    return (
        <DashboardShell sidebar={<Sidebar />} topbar={<Header />}>
            {children}
        </DashboardShell>
    );
}
