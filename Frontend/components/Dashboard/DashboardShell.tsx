'use client';

import React, { useState } from 'react';
import { Menu, X } from 'lucide-react';

interface DashboardShellProps {
    sidebar: React.ReactNode;
    topbar: React.ReactNode;
    children: React.ReactNode;
}

export default function DashboardShell({ sidebar, topbar, children }: DashboardShellProps) {
    const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

    return (
        <div className="flex h-screen bg-gray-50 overflow-hidden font-sans">
            {/* Mobile Sidebar Overlay */}
            {isMobileMenuOpen && (
                <div
                    className="fixed inset-0 z-40 bg-gray-900/50 backdrop-blur-sm lg:hidden transition-opacity"
                    onClick={() => setIsMobileMenuOpen(false)}
                />
            )}

            {/* Sidebar Container */}
            <div className={`
                fixed inset-y-0 left-0 z-50 transform transition-transform duration-300 ease-in-out lg:translate-x-0 lg:static lg:inset-auto lg:flex
                ${isMobileMenuOpen ? 'translate-x-0' : '-translate-x-full'}
            `}>
                {sidebar}
            </div>

            {/* Main Content Area */}
            <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
                {/* Mobile Header Toggle */}
                <div className="lg:hidden flex items-center justify-between p-4 bg-white border-b border-gray-200 z-30">
                    <span className="font-bold text-gray-900 tracking-tight text-lg">Trust CRM</span>
                    <button
                        onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
                        className="p-2 text-gray-500 hover:text-gray-700 hover:bg-gray-100 rounded-lg transition-colors focus:outline-none"
                    >
                        {isMobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
                    </button>
                </div>

                {/* Topbar (Hidden on strictly mobile if desired, or wrapped) */}
                <div className="hidden lg:block z-20 flex-shrink-0">
                    {topbar}
                </div>

                {/* Scrollable Main Area */}
                <main className="flex-1 overflow-y-auto overflow-x-hidden relative focus:outline-none scroll-smooth">
                    <div className="py-8 px-4 sm:px-6 md:px-8 max-w-7xl mx-auto w-full animate-in fade-in duration-500">
                        {children}
                    </div>
                </main>
            </div>
        </div>
    );
}