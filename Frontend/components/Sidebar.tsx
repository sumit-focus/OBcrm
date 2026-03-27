'use client';

import React from 'react';
import Link from 'next/link';
import { useAuth } from '@/context/AuthContext';
import { Role } from '@/auth';
import { LayoutDashboard, CalendarClock, Users, UserPlus, GraduationCap, ClipboardList, Map, Bell, BarChart, ShieldAlert, Building2, UploadCloud, Route, CreditCard } from 'lucide-react';

interface NavItem {
    name: string;
    href: string;
    icon: React.ElementType;
    allowedRoles: Role[];
}

const navItems: NavItem[] = [
    { name: 'Owner Console', href: '/platform/dashboard', icon: ShieldAlert, allowedRoles: ['SUPER_ADMIN'] },
    { name: 'Tenants Config', href: '/platform/tenants', icon: Building2, allowedRoles: ['SUPER_ADMIN'] },
    { name: 'Onboarding', href: '/platform/onboarding', icon: UploadCloud, allowedRoles: ['SUPER_ADMIN'] },
    { name: 'Dashboard', href: '/tenant/dashboard', icon: LayoutDashboard, allowedRoles: ['SUPER_ADMIN', 'ADMIN', 'STAFF'] },
    { name: 'Scheduled Followup', href: '/tenant/follow-ups', icon: CalendarClock, allowedRoles: ['SUPER_ADMIN', 'ADMIN', 'STAFF'] },
    { name: 'Lead/Registrations', href: '/tenant/leads', icon: UserPlus, allowedRoles: ['SUPER_ADMIN', 'ADMIN', 'STAFF'] },
    { name: 'Pipeline', href: '/tenant/pipeline', icon: Route, allowedRoles: ['SUPER_ADMIN', 'ADMIN', 'STAFF'] },
    { name: 'Student', href: '/tenant/students', icon: GraduationCap, allowedRoles: ['SUPER_ADMIN', 'ADMIN'] },
    { name: 'Application Shortlist', href: '/tenant/applications', icon: ClipboardList, allowedRoles: ['SUPER_ADMIN', 'ADMIN', 'STAFF'] },
    { name: 'Visa', href: '/tenant/visa', icon: Map, allowedRoles: ['SUPER_ADMIN', 'ADMIN', 'STAFF'] },
    { name: 'Transfers', href: '/tenant/transfers', icon: Route, allowedRoles: ['SUPER_ADMIN', 'ADMIN'] },
    { name: 'Payment Record', href: '/invoices', icon: CreditCard, allowedRoles: ['SUPER_ADMIN', 'ADMIN'] },
    { name: 'Reminder', href: '/notifications', icon: Bell, allowedRoles: ['SUPER_ADMIN', 'ADMIN', 'STAFF'] },
    { name: 'Report', href: '/tenant/reports', icon: BarChart, allowedRoles: ['SUPER_ADMIN', 'ADMIN'] },
    { name: 'Users', href: '/tenant/users', icon: Users, allowedRoles: ['SUPER_ADMIN', 'ADMIN'] },
];

export default function Sidebar() {
    const { hasRole, isLoading } = useAuth();

    if (isLoading) return <div className="w-64 bg-gray-900 min-h-screen" />;

    return (
        <aside className="w-64 bg-slate-900 text-slate-300 min-h-screen flex flex-col fixed left-0 top-0 overflow-y-auto z-20">
            <div className="p-4 bg-slate-950 flex items-center justify-center h-16 sticky top-0">
                <span className="text-xl font-bold text-white tracking-wider">TRUST CRM</span>
            </div>
            <nav className="flex-1 px-3 py-4 space-y-1">
                {navItems.map((item) => {
                    if (!hasRole(item.allowedRoles)) return null;
                    const Icon = item.icon;
                    return (
                        <Link
                            key={item.name}
                            href={item.href}
                            className="flex items-center px-3 py-2.5 text-sm font-medium rounded-md hover:bg-slate-800 hover:text-white transition-colors group"
                        >
                            <Icon className="mr-3 flex-shrink-0 h-5 w-5 text-slate-400 group-hover:text-white" />
                            {item.name}
                        </Link>
                    );
                })}
            </nav>
        </aside>
    );
}
