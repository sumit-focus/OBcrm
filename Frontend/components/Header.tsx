'use client';

import React, { useState, useEffect } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { Clock, LogOut, Search, Bell, UserCircle } from 'lucide-react';

export default function Header() {
    const { user, logout } = useAuth();
    const router = useRouter();
    const pathname = usePathname();
    const [time, setTime] = useState<Date | null>(null);

    useEffect(() => {
        setTime(new Date());
        const timer = setInterval(() => setTime(new Date()), 1000);
        return () => clearInterval(timer);
    }, []);

    // Basic dynamic title extraction from pathname
    const getPageTitle = () => {
        if (
            !pathname ||
            pathname === '/dashboard' ||
            pathname === '/platform' ||
            pathname === '/platform/dashboard' ||
            pathname === '/tenant' ||
            pathname === '/tenant/dashboard' ||
            pathname === '/superadmin' ||
            pathname === '/super-admin' ||
            pathname === '/admin' ||
            pathname === '/staff'
        ) return 'Dashboard';
        const parts = pathname.split('/').filter(Boolean);
        const lastPart = parts[parts.length - 1];
        if (!lastPart) return 'Dashboard';
        return lastPart.charAt(0).toUpperCase() + lastPart.slice(1).replace(/-/g, ' ');
    };

    return (
        <header className="bg-white border-b border-gray-200 h-16 flex items-center justify-between px-6 sticky top-0 z-10 shadow-sm">
            <div className="flex items-center space-x-4">
                <h1 className="text-xl font-semibold text-gray-800 hidden md:block">
                    {getPageTitle()}
                </h1>
            </div>

            <div className="flex-1 max-w-lg mx-8 hidden lg:block">
                <div className="relative group">
                    <Search className="absolute left-3 top-2.5 h-4 w-4 text-gray-400 group-focus-within:text-indigo-500 transition-colors" />
                    <input
                        type="text"
                        placeholder="Search across platform..."
                        className="w-full pl-10 pr-4 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 focus:bg-white transition-all"
                    />
                </div>
            </div>

            <div className="flex items-center space-x-4 md:space-x-6">
                <div className="hidden md:flex items-center text-gray-500 bg-gray-50 px-3 py-1.5 rounded-md font-mono text-sm border border-gray-100">
                    <Clock className="w-4 h-4 mr-2 text-indigo-500" />
                    {time ? time.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '--:--'}
                </div>

                <button
                  type="button"
                  aria-label="Notifications"
                  className="relative p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-full transition-colors"
                >
                    <Bell className="w-5 h-5" />
                    <span className="absolute top-2 right-2 w-2 h-2 bg-rose-500 rounded-full border-2 border-white"></span>
                </button>

                <div className="h-6 w-px bg-gray-200 hidden md:block"></div>

                <div className="flex items-center space-x-3">
                    <div className="flex flex-col text-right hidden md:block">
                        <span className="text-sm font-medium text-gray-700 leading-tight">{user?.name || 'Demo User'}</span>
                        <span className="text-xs text-gray-500 leading-tight capitalize">{user?.role ? user.role.replace('_', ' ').toLowerCase() : 'Guest'}</span>
                    </div>
                    <div className="h-9 w-9 rounded-full bg-indigo-50 flex items-center justify-center text-indigo-600 border border-indigo-100">
                        <UserCircle className="w-6 h-6" />
                    </div>
                </div>

                <button
                    onClick={() => {
                        logout();
                        router.push('/login');
                    }}
                    className="text-gray-400 hover:text-rose-600 p-2 rounded-full hover:bg-rose-50 transition-colors ml-1"
                    title="Logout"
                >
                    <LogOut className="w-5 h-5" />
                </button>
            </div>
        </header>
    );
}
