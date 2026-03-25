"use client";

import Header from "@/components/Header";
import RoleGuard from "@/RoleGuard";
import { ThemeProvider } from "@/context/ThemeContext";
import DashboardShell from "@/components/Dashboard/DashboardShell";
import SuperAdminSidebar from '@/components/SuperAdminSidebar'; // Proper import - component exists per file structure

interface SuperAdminLayoutProps {
    children: React.ReactNode;
}

export default function SuperAdminLayout({ children }: SuperAdminLayoutProps) {
    return (
        <RoleGuard allowedRoles={['SUPER_ADMIN']}>
            <ThemeProvider>
                <DashboardShell sidebar={<SuperAdminSidebar />} topbar={<Header />} sidebarWidth="ml-72">
                    {children}
                </DashboardShell>
            </ThemeProvider>
        </RoleGuard>
    );
}
