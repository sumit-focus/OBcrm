'use client';
import React, { useState, useEffect } from 'react';
import { Menu, X } from 'lucide-react';
import { usePathname } from 'next/navigation';

interface DashboardShellProps {
    children: React.ReactNode;
    sidebar?: React.ReactNode;
    topbar?: React.ReactNode;
    mainClassName?: string;
    sidebarWidth?: string;
}

export default function DashboardShell({ children, sidebar, topbar, mainClassName = "flex-1 p-6", sidebarWidth = "ml-64" }: DashboardShellProps) {
    const [isMobileOpen, setIsMobileOpen] = useState(false);
    const pathname = usePathname();

    // Close mobile menu automatically when the route changes
    useEffect(() => {
        setIsMobileOpen(false);
    }, [pathname]);

    // Ensure the margin only applies on desktop so the mobile view is full width
    const desktopMargin = sidebarWidth.includes('md:') ? sidebarWidth : `max-md:ml-0 md:${sidebarWidth}`;

    return (
        <div className="min-h-screen bg-gray-50 flex">
            {/* Desktop Sidebar - Hidden on mobile via parent wrapper */}
            <div className="hidden md:block">
                {sidebar}
            </div>

            {/* Mobile Sidebar Overlay */}
            {isMobileOpen && (
                <div className="fixed inset-0 z-[100] flex md:hidden animate-in fade-in duration-200">
                    {/* Backdrop */}
                    <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm" onClick={() => setIsMobileOpen(false)} />

                    {/* Sidebar Drawer */}
                    <div className="relative flex-1 flex flex-col max-w-[16rem] w-full h-full transform transition-transform slide-in-from-left duration-200 shadow-2xl">
                        {/* Force the inner aside to fill this container and remove its default fixed positioning */}
                        <div className="h-full w-full overflow-hidden [&>aside]:static [&>aside]:w-full [&>aside]:h-full [&>aside]:z-auto [&>aside]:shadow-none">
                            {sidebar}
                        </div>
                        {/* Close Button outside the sidebar container */}
                        <button
                            onClick={() => setIsMobileOpen(false)}
                            className="absolute -right-12 top-4 p-2 bg-white/10 hover:bg-white/20 text-white rounded-full backdrop-blur-md transition-colors"
                            aria-label="Close menu"
                        >
                            <X className="w-5 h-5" />
                        </button>
                    </div>
                </div>
            )}

            {/* Main Content Area */}
            <div className={`flex-1 flex flex-col min-w-0 w-full ${desktopMargin} transition-all duration-300`}>
                {/* Mobile Hamburger Button - Fixed so it floats perfectly over the Header */}
                <button
                    onClick={() => setIsMobileOpen(true)}
                    className="md:hidden fixed left-4 top-3.5 z-[60] p-1.5 bg-white border border-gray-200 rounded-lg text-gray-600 shadow-sm hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-indigo-500/50 transition-colors"
                    aria-label="Open menu"
                >
                    <Menu className="w-5 h-5" />
                </button>

                {topbar}
                <main className={mainClassName}>{children}</main>
            </div>
        </div>
    );
}
