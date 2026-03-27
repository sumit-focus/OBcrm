'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { ShieldAlert, Building2, Users, Key, CreditCard, Settings, LayoutDashboard } from 'lucide-react';

const navItems = [
    { name: 'Overview', href: '/platform/dashboard', icon: LayoutDashboard, basePath: '/platform/dashboard' },
    { name: 'Tenants Management', href: '/platform/tenants', icon: Building2, basePath: '/platform/tenants' },
    { name: 'Users Management', href: '/platform/settings?panel=team', icon: Users, basePath: '/platform/settings', panel: 'team' },
    { name: 'Roles & Permissions', href: '/platform/settings?panel=roles', icon: Key, basePath: '/platform/settings', panel: 'roles' },
    { name: 'Billing', href: '/platform/billing', icon: CreditCard, basePath: '/platform/billing' },
    { name: 'System Settings', href: '/platform/settings', icon: Settings, basePath: '/platform/settings' },
];

export default function SuperAdminSidebar() {
    const pathname = usePathname();
    const searchParams = useSearchParams();
    const currentPanel = searchParams?.get('panel') || '';

    return (
        <aside className="w-72 bg-[#0A0A0B] text-gray-300 h-full flex flex-col border-r border-gray-800/60 shadow-2xl z-20 font-sans">
            {/* Header Brand */}
            <div className="h-16 flex items-center px-6 border-b border-gray-800/60 bg-[#0A0A0B]/50 backdrop-blur-md sticky top-0">
                <div className="w-8 h-8 rounded-lg bg-indigo-600 flex items-center justify-center mr-3 shadow-lg shadow-indigo-500/20">
                    <ShieldAlert className="w-5 h-5 text-white" />
                </div>
                <div>
                    <span className="text-sm font-bold text-white tracking-wide">PLATFORM OS</span>
                    <p className="text-[10px] text-gray-500 font-medium uppercase tracking-widest leading-none mt-0.5">Super Admin</p>
                </div>
            </div>

            {/* Navigation */}
            <nav className="flex-1 overflow-y-auto py-6 px-4 space-y-8 scrollbar-hide">
                <div>
                    <div className="px-3 mb-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">
                        Core Modules
                    </div>
                    <div className="space-y-1">
                        {navItems.map((item) => {
                            const Icon = item.icon;
                            const basePath = item.basePath || item.href;
                            const isActive =
                                pathname === basePath ||
                                pathname?.startsWith(basePath + '/') ||
                                (basePath === '/platform/settings' &&
                                    pathname?.startsWith('/platform/settings') &&
                                    (!item.panel || currentPanel === item.panel));

                            return (
                                <Link
                                    key={item.name}
                                    href={item.href}
                                    className={`flex items-center px-3 py-2.5 text-sm font-medium rounded-xl transition-all duration-200 group ${isActive
                                            ? 'bg-indigo-500/10 text-indigo-400'
                                            : 'hover:bg-white/5 hover:text-gray-100 text-gray-400'
                                        }`}
                                >
                                    <Icon className={`mr-3 h-5 w-5 transition-colors ${isActive ? 'text-indigo-400' : 'text-gray-500 group-hover:text-gray-300'
                                        }`} />
                                    {item.name}
                                    {isActive && (
                                        <div className="ml-auto w-1.5 h-1.5 rounded-full bg-indigo-500 shadow-[0_0_8px_rgba(99,102,241,0.8)]" />
                                    )}
                                </Link>
                            );
                        })}
                    </div>
                </div>
            </nav>

            {/* Footer Area */}
            <div className="p-4 border-t border-gray-800/60 bg-gradient-to-b from-transparent to-black/20 mt-auto">
                <div className="px-4 py-3 rounded-xl bg-gray-800/30 border border-gray-800/50 text-xs flex items-center justify-between">
                    <div className="flex items-center space-x-2">
                        <div className="w-2 h-2 rounded-full bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.6)] animate-pulse" />
                        <span className="text-gray-400 font-medium">System Normal</span>
                    </div>
                    <span className="text-gray-600 font-medium">v2.4.0</span>
                </div>
            </div>
        </aside>
    );
}
