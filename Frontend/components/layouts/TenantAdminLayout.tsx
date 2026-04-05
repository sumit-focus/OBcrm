'use client';

import type { ReactNode } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  LayoutDashboard,
  Users,
  BellRing,
  GraduationCap,
  FileText,
  CalendarDays,
  BarChart3,
  Settings,
  Building2,
  ClipboardList,
} from 'lucide-react';

type TenantLayoutProps = {
  children: ReactNode;
};

const navItems = [
  { href: '/tenant/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/tenant/leads', label: 'Leads', icon: Users },
  { href: '/tenant/follow-ups', label: 'Follow-ups', icon: BellRing },
  { href: '/tenant/students', label: 'Students', icon: GraduationCap },
  { href: '/tenant/applications', label: 'Applications', icon: FileText },
  { href: '/tenant/calendar', label: 'Calendar', icon: CalendarDays },
  { href: '/tenant/reports', label: 'Reports', icon: BarChart3 },
  { href: '/tenant/branches', label: 'Branches', icon: Building2 },
  { href: '/tenant/tasks', label: 'Tasks', icon: ClipboardList },
  { href: '/tenant/settings', label: 'Settings', icon: Settings },
];

export default function TenantLayout({ children }: TenantLayoutProps) {
  const pathname = usePathname();

  return (
    <div className="min-h-screen bg-slate-100">
      <div className="flex min-h-screen">
        {/* Sidebar */}
        <aside className="hidden w-72 shrink-0 border-r border-slate-200 bg-gradient-to-b from-slate-950 via-indigo-950 to-blue-900 text-white lg:flex lg:flex-col">
          <div className="border-b border-white/10 px-6 py-6">
            <h1 className="text-lg font-bold tracking-tight">Trust Education</h1>
            <p className="mt-1 text-sm text-slate-300">Tenant Workspace</p>
          </div>

          <nav className="flex-1 overflow-y-auto px-4 py-4">
            <div className="space-y-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = pathname === item.href || pathname.startsWith(`${item.href}/`);

                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`flex items-center gap-3 rounded-2xl px-4 py-3 text-sm font-medium transition ${
                      active
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-200 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </div>
          </nav>
        </aside>

        {/* Main area */}
        <div className="flex min-w-0 flex-1 flex-col">
          {/* Topbar */}
          <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/90 backdrop-blur">
            <div className="flex h-16 items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
              <div className="min-w-0 flex-1">
                <input
                  type="text"
                  placeholder="Search leads, students, tasks, invoices..."
                  className="w-full max-w-xl rounded-2xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm outline-none transition focus:border-slate-400 focus:bg-white"
                />
              </div>

              <div className="flex items-center gap-3">
                <button className="rounded-2xl bg-slate-950 px-4 py-2 text-sm font-semibold text-white">
                  Quick Action
                </button>
                <div className="rounded-2xl border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700">
                  Trust Education Owner
                </div>
              </div>
            </div>
          </header>

          {/* IMPORTANT: no h-screen, no overflow-hidden here */}
          <main className="flex-1 px-4 py-4 sm:px-6 lg:px-8">
            {children}
          </main>
        </div>
      </div>
    </div>
  );
}