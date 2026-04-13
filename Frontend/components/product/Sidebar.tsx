'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { ChevronsLeft, ChevronsRight, LogOut } from 'lucide-react';
import { cn } from '@/lib/utils';

export type ProductNavItem = {
  href: string;
  label: string;
  icon: LucideIcon;
  badge?: number | string;
  description?: string;
  active?: boolean;
};

export type ProductNavSection = {
  label: string;
  items: ProductNavItem[];
};

type SidebarProps = {
  brandName: string;
  brandLogo?: string;
  brandPrimary?: string;
  brandSecondary?: string;
  brandAccent?: string;
  workspaceLabel?: string;
  userName?: string;
  userRole?: string;
  sections: ProductNavSection[];
  collapsed: boolean;
  onToggleCollapse: () => void;
  onCloseMobile?: () => void;
  footerNote?: ReactNode;
  onLogout?: () => void | Promise<void>;
};

function initialsFrom(value?: string) {
  return (
    String(value || 'TE')
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase())
      .join('') || 'TE'
  );
}

export default function Sidebar({
  brandName,
  brandLogo,
  brandPrimary = '#113a63',
  brandSecondary = '#0f172a',
  brandAccent = '#c49b2a',
  workspaceLabel = 'Workspace',
  userName,
  userRole,
  sections,
  collapsed,
  onToggleCollapse,
  onCloseMobile,
  footerNote,
  onLogout,
}: SidebarProps) {
  return (
    <div
      className={cn(
        'flex h-full flex-col overflow-hidden rounded-[2rem] border border-slate-800/70 shadow-[0_32px_96px_rgba(15,23,42,0.3)] transition-all duration-300',
        collapsed ? 'w-[96px]' : 'w-[304px]'
      )}
      style={{
        background: `linear-gradient(180deg, ${brandSecondary} 0%, ${brandPrimary} 100%)`,
      }}
    >
      <div
        className="h-1 w-full"
        style={{
          background: `linear-gradient(90deg, ${brandAccent} 0%, rgba(255,255,255,0) 68%)`,
        }}
      />

      <div className="flex h-full flex-col gap-6 overflow-y-auto px-4 py-5">
        <div className="flex items-start justify-between gap-3">
          <div className={cn('flex min-w-0 items-center gap-3', collapsed && 'justify-center')}>
            <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-[1.1rem] border border-white/10 bg-white/8 text-white shadow-lg">
              {brandLogo ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img alt={`${brandName} logo`} className="h-full w-full object-cover" src={brandLogo} />
              ) : (
                <span className="text-sm font-semibold">{initialsFrom(brandName)}</span>
              )}
            </div>

            {!collapsed ? (
              <div className="min-w-0">
                <p
                  className="truncate text-[0.66rem] font-semibold uppercase tracking-[0.28em]"
                  style={{ color: brandAccent }}
                >
                  {workspaceLabel}
                </p>
                <h1 className="truncate text-lg font-semibold text-white">{brandName}</h1>
                <p className="truncate text-xs text-slate-300">Enterprise operating workspace</p>
              </div>
            ) : null}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onToggleCollapse}
              className="hidden h-11 w-11 items-center justify-center rounded-2xl border border-white/10 bg-white/[0.05] text-white transition hover:bg-white/[0.1] lg:inline-flex"
            >
              {collapsed ? (
                <ChevronsRight className="h-4 w-4" />
              ) : (
                <ChevronsLeft className="h-4 w-4" />
              )}
            </button>

            {onCloseMobile ? (
              <button
                type="button"
                onClick={onCloseMobile}
                className="inline-flex h-11 w-11 items-center justify-center rounded-2xl border border-white/10 bg-white/[0.05] text-white lg:hidden"
              >
                <ChevronsLeft className="h-4 w-4" />
              </button>
            ) : null}
          </div>
        </div>

        <div
          className={cn(
            'rounded-[1.6rem] border border-white/10 bg-white/[0.05] p-4 backdrop-blur',
            collapsed && 'px-3'
          )}
        >
          <div className={cn('flex items-center gap-3', collapsed && 'justify-center')}>
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[1rem] border border-white/10 bg-white/10 text-sm font-semibold text-white">
              {initialsFrom(userName)}
            </div>

            {!collapsed ? (
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-white">{userName || 'Workspace User'}</p>
                <p className="truncate text-xs uppercase tracking-[0.16em] text-slate-300">
                  {userRole || 'Role scoped'}
                </p>
              </div>
            ) : null}
          </div>
        </div>

        <nav className="space-y-5" aria-label="Primary navigation">
          {sections
            .filter((section) => section.items.length)
            .map((section) => (
              <div key={section.label}>
                {!collapsed ? (
                  <p className="px-2 text-[0.68rem] font-semibold uppercase tracking-[0.22em] text-slate-300">
                    {section.label}
                  </p>
                ) : null}

                <div className="mt-2 space-y-1.5">
                  {section.items.map((item) => (
                    <Link
                      key={item.href}
                      href={item.href}
                      className={cn(
                        'group flex items-center gap-3 rounded-[1.2rem] border px-3.5 py-3.5 text-sm font-medium transition',
                        collapsed && 'justify-center px-2.5',
                        item.active
                          ? 'border-white/80 bg-white text-slate-950 shadow-[0_18px_42px_rgba(15,23,42,0.2)]'
                          : 'border-transparent text-slate-200 hover:border-white/10 hover:bg-white/[0.06] hover:text-white'
                      )}
                    >
                      <div
                        className={cn(
                          'flex h-10 w-10 shrink-0 items-center justify-center rounded-[0.95rem] transition',
                          item.active
                            ? 'bg-slate-950 text-white'
                            : 'bg-white/[0.06] text-slate-200 group-hover:bg-white/[0.1] group-hover:text-white'
                        )}
                      >
                        <item.icon className="h-4 w-4 shrink-0" />
                      </div>

                      {!collapsed ? (
                        <>
                          <div className="min-w-0 flex-1">
                            <div className="truncate">{item.label}</div>
                            {item.description ? (
                              <div
                                className={cn(
                                  'truncate text-[11px]',
                                  item.active ? 'text-slate-500' : 'text-slate-300/80'
                                )}
                              >
                                {item.description}
                              </div>
                            ) : null}
                          </div>

                          {item.badge !== undefined ? (
                            <span
                              className={cn(
                                'inline-flex min-w-[1.7rem] justify-center rounded-full px-2 py-1 text-[10px] font-semibold uppercase tracking-[0.16em]',
                                item.active ? 'bg-slate-100 text-slate-700' : 'bg-white/10 text-white'
                              )}
                            >
                              {item.badge}
                            </span>
                          ) : null}
                        </>
                      ) : null}
                    </Link>
                  ))}
                </div>
              </div>
            ))}
        </nav>

        {!collapsed && footerNote ? (
          <div className="rounded-[1.55rem] border border-white/10 bg-white/[0.05] px-4 py-4 text-sm text-slate-300">
            {footerNote}
          </div>
        ) : null}

        <button
          type="button"
          onClick={onLogout}
          className={cn(
            'mt-auto inline-flex items-center justify-center gap-2 rounded-[1.15rem] border border-white/10 bg-white/[0.05] px-4 py-3 text-sm font-semibold text-white transition hover:bg-white/[0.1]',
            collapsed && 'px-2.5'
          )}
        >
          <LogOut className="h-4 w-4" />
          {!collapsed ? 'Logout' : null}
        </button>
      </div>
    </div>
  );
}
