'use client';
/* eslint-disable @next/next/no-img-element */

import React, { useMemo } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useTheme } from '@/context/ThemeContext';
import { LayoutDashboard, PhoneCall, Users, GraduationCap, ClipboardList, CreditCard, Building, Settings, PieChart } from 'lucide-react';

const navItems = [
    { name: 'Dashboard', href: '/admin', icon: LayoutDashboard },
    { name: 'Leads & Pipeline', href: '/admin/leads', icon: Users },
    { name: 'Students', href: '/admin/students', icon: GraduationCap },
    { name: 'Applications', href: '/admin/applications', icon: ClipboardList },
    { name: 'Follow-ups', href: '/admin/followups', icon: PhoneCall },
    { name: 'Branches', href: '/admin/branches', icon: Building },
    { name: 'Invoices', href: '/admin/invoices', icon: CreditCard },
    { name: 'Reports', href: '/admin/reports', icon: PieChart },
    { name: 'Company Settings', href: '/admin/settings', icon: Settings },
];

export default function TenantAdminSidebar() {
    const { theme } = useTheme();
    const pathname = usePathname();

    const sidebarStyle = useMemo(() => ({ backgroundColor: theme.secondaryColor || '#1e293b' }), [theme.secondaryColor]);

    return (
        <aside className="w-64 min-h-screen flex flex-col fixed left-0 top-0 overflow-y-auto z-20 shadow-xl" style={sidebarStyle}>
            <div className="p-4 flex flex-col justify-center h-16 sticky top-0 bg-black/20 backdrop-blur-sm border-b border-white/10">
                <div className="flex items-center space-x-2">
                    {theme.logoUrl ? (
                        <img src={theme.logoUrl} alt={theme.companyName} className="h-8 w-8 object-contain rounded bg-white/10 p-1" />
                    ) : (
                        <div className="h-8 w-8 rounded bg-white/10 flex items-center justify-center font-bold text-white shadow-sm">{theme.companyName.charAt(0)}</div>
                    )}
                    <span className="text-lg font-bold text-white tracking-wider truncate">
                        {theme.companyName}
                    </span>
                </div>
                <span className="text-[10px] text-white/60 uppercase tracking-widest mt-1 font-semibold">Operations Console</span>
            </div>
            <div className="px-4 py-3 border-b border-white/5">
                <div className="text-xs font-semibold text-white/40 uppercase tracking-wider mb-2">Main Menu</div>
            </div>
            <nav className="flex-1 px-3 py-4 space-y-1">
                {navItems.map((item) => {
                    const Icon = item.icon;
                    // Active state checking logic avoiding root overlaps
                    const isActive = pathname === item.href || (pathname?.startsWith(item.href + '/') && item.href !== '/admin');
                    return (
                        <Link
                            key={item.name}
                            href={item.href}
                            className={`flex items-center px-3 py-2.5 text-sm font-medium rounded-lg transition-all group ${isActive
                                ? 'bg-white/15 text-white shadow-sm border border-white/10'
                                : 'text-white/70 hover:bg-white/10 hover:text-white'
                                }`}
                        >
                            <Icon className={`mr-3 flex-shrink-0 h-5 w-5 transition-opacity ${isActive ? 'opacity-100 text-white' : 'opacity-60 group-hover:opacity-100 group-hover:text-white'
                                }`} />
                            {item.name}
                        </Link>
                    );
                })}
            </nav>
        </aside>
    );
}
