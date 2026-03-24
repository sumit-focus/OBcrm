"use client";

import Header from "@/Header";
import RoleGuard from "@/RoleGuard";
import { ThemeProvider } from "@/ThemeContext";
import DashboardShell from "@/components/dashboard/DashboardShell";
import SuperAdminSidebar from "@/SuperAdminSidebar";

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
