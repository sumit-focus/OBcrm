'use client';

import Link from 'next/link';
import type { FormEvent, ReactNode } from 'react';
import { BellRing, ChevronRight, Menu, Search } from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

export type ProductBreadcrumb = {
  label: string;
  href?: string;
};

type WorkspaceSwitchOption = {
  value: string;
  label: string;
  description?: string;
};

type SearchConfig = {
  value: string;
  placeholder?: string;
  onChange: (value: string) => void;
  onSubmit?: () => void;
};

type TopbarProps = {
  breadcrumbs: ProductBreadcrumb[];
  search?: SearchConfig;
  workspaceSwitcher?: {
    label?: string;
    value: string;
    options: WorkspaceSwitchOption[];
    onChange: (value: string) => void;
  };
  notifications?: {
    href?: string;
    count?: number;
    onClick?: () => void;
  };
  quickActions?: ReactNode;
  toolbarActions?: ReactNode;
  userName?: string;
  userEmail?: string;
  userRole?: string;
  onLogout?: () => void | Promise<void>;
  onOpenMobileNav?: () => void;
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

export default function Topbar({
  breadcrumbs,
  search,
  workspaceSwitcher,
  notifications,
  quickActions,
  toolbarActions,
  userName,
  userEmail,
  userRole,
  onLogout,
  onOpenMobileNav,
}: TopbarProps) {
  const handleSearchSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    search?.onSubmit?.();
  };

  return (
    <div className="sticky top-3 z-30 space-y-4">
      <div className="rounded-[1.7rem] border border-slate-200/90 bg-white/92 px-4 py-4 shadow-[var(--ds-shadow-soft)] backdrop-blur-xl sm:px-5">
        <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
          <div className="min-w-0 flex-1">
            <div className="flex min-w-0 flex-wrap items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">
              <button
                type="button"
                aria-label="Open navigation menu"
                onClick={onOpenMobileNav}
                className="inline-flex h-11 w-11 items-center justify-center rounded-2xl border border-slate-200 bg-white text-slate-700 transition hover:bg-slate-50 lg:hidden"
              >
                <Menu className="h-4 w-4" />
              </button>

              {breadcrumbs.map((item, index) => (
                <div key={`${item.label}-${index}`} className="flex items-center gap-2">
                  {index > 0 ? <ChevronRight className="h-3.5 w-3.5 text-slate-300" /> : null}
                  {item.href ? (
                    <Link href={item.href} className="transition hover:text-slate-900">
                      {item.label}
                    </Link>
                  ) : (
                    <span className="text-slate-900">{item.label}</span>
                  )}
                </div>
              ))}
            </div>

            {search ? (
              <form
                className="mt-3 flex min-w-0 items-center gap-3 rounded-[1.2rem] border border-slate-200 bg-slate-50/90 px-4 py-3 shadow-sm xl:max-w-[560px]"
                onSubmit={handleSearchSubmit}
              >
                <Search className="h-4 w-4 shrink-0 text-slate-400" />
                <input
                  className="w-full bg-transparent text-sm text-slate-900 outline-none placeholder:text-slate-400"
                  placeholder={search.placeholder || 'Search workspace'}
                  value={search.value}
                  onChange={(event) => search.onChange(event.target.value)}
                />
              </form>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {workspaceSwitcher?.options?.length ? (
              <label className="flex min-h-[46px] items-center gap-2 rounded-[1.15rem] border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 shadow-sm">
                <span className="text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-400">
                  {workspaceSwitcher.label || 'Scope'}
                </span>
                <select
                  className="min-w-[190px] bg-transparent text-sm font-medium text-slate-900 outline-none"
                  value={workspaceSwitcher.value}
                  onChange={(event) => workspaceSwitcher.onChange(event.target.value)}
                >
                  {workspaceSwitcher.options.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}

            {quickActions}
            {toolbarActions}

            {notifications ? (
              notifications.href ? (
                <Link
                  href={notifications.href}
                  className="relative inline-flex h-[46px] w-[46px] items-center justify-center rounded-[1.15rem] border border-slate-200 bg-white text-slate-700 shadow-sm transition hover:bg-slate-50"
                >
                  <BellRing className="h-4 w-4" />
                  {notifications.count ? (
                    <span className="absolute right-1.5 top-1.5 inline-flex min-h-[18px] min-w-[18px] items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-semibold text-white">
                      {notifications.count}
                    </span>
                  ) : null}
                </Link>
              ) : (
                <button
                  type="button"
                  onClick={notifications.onClick}
                  className="relative inline-flex h-[46px] w-[46px] items-center justify-center rounded-[1.15rem] border border-slate-200 bg-white text-slate-700 shadow-sm transition hover:bg-slate-50"
                >
                  <BellRing className="h-4 w-4" />
                  {notifications.count ? (
                    <span className="absolute right-1.5 top-1.5 inline-flex min-h-[18px] min-w-[18px] items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-semibold text-white">
                      {notifications.count}
                    </span>
                  ) : null}
                </button>
              )
            ) : null}

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  className="flex items-center gap-3 rounded-[1.2rem] border border-slate-200 bg-white px-3 py-2 shadow-sm transition hover:border-slate-300 hover:bg-slate-50"
                >
                  <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-slate-950 text-sm font-semibold text-white">
                    {initialsFrom(userName)}
                  </div>
                  <div className="hidden min-w-0 text-left sm:block">
                    <p className="truncate text-sm font-semibold text-slate-950">
                      {userName || 'Workspace User'}
                    </p>
                    <p className="truncate text-xs text-slate-500">{userRole || 'Role scoped'}</p>
                  </div>
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-64">
                <DropdownMenuLabel>{userEmail || userName || 'Workspace user'}</DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem className="cursor-default">
                  {userRole || 'Role scoped'}
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={onLogout}>Logout</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      </div>
    </div>
  );
}
