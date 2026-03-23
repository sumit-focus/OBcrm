'use client';

import React from 'react';
import TenantAdminSidebar from './TenantAdminSidebar';
import Header from './Header';
import { ThemeProvider } from './ThemeContext';
import RoleGuard from '@/lib/components/RoleGuard';

export default function TenantAdminLayout({ children }: { children: React.ReactNode }) {
    return (
        <RoleGuard allowedRoles={['ADMIN']}>
            <ThemeProvider>
                <div className="min-h-screen bg-gray-50 flex">
                    <TenantAdminSidebar />
                    <div className="flex-1 ml-64 flex flex-col min-w-0">
                        <Header />
                        <main className="flex-1 p-6 pb-24 overflow-x-hidden">
                            {children}
                        </main>
                    </div>
                </div>
            </ThemeProvider>
        </RoleGuard>
    );
}