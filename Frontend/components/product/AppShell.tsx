'use client';

import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { usePathname } from 'next/navigation';
import Sidebar, { type ProductNavSection } from '@/components/product/Sidebar';
import Topbar, { type ProductBreadcrumb } from '@/components/product/Topbar';
import { cn } from '@/lib/utils';

type SearchConfig = {
  value: string;
  placeholder?: string;
  onChange: (value: string) => void;
  onSubmit?: () => void;
};

type WorkspaceSwitchOption = {
  value: string;
  label: string;
  description?: string;
};

type ProductAppShellProps = {
  brand: {
    name: string;
    logo?: string;
    primaryColor?: string;
    secondaryColor?: string;
    accentColor?: string;
  };
  user: {
    name?: string;
    email?: string;
    role?: string;
  };
  navigation: ProductNavSection[];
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
  header?: ReactNode;
  footerNote?: ReactNode;
  workspaceLabel?: string;
  storageKey?: string;
  children: ReactNode;
  onLogout?: () => void | Promise<void>;
};

export default function AppShell({
  brand,
  user,
  navigation,
  breadcrumbs,
  search,
  workspaceSwitcher,
  notifications,
  quickActions,
  toolbarActions,
  header,
  footerNote,
  workspaceLabel,
  storageKey = 'trust:product-shell:collapsed',
  children,
  onLogout,
}: ProductAppShellProps) {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') {
      return;
    }

    setCollapsed(window.localStorage.getItem(storageKey) === 'true');
  }, [storageKey]);

  useEffect(() => {
    if (typeof window === 'undefined') {
      return;
    }

    window.localStorage.setItem(storageKey, collapsed ? 'true' : 'false');
  }, [collapsed, storageKey]);

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  const sidebar = (
    <Sidebar
      brandName={brand.name}
      brandLogo={brand.logo}
      brandPrimary={brand.primaryColor}
      brandSecondary={brand.secondaryColor}
      brandAccent={brand.accentColor}
      workspaceLabel={workspaceLabel}
      userName={user.name}
      userRole={user.role}
      sections={navigation}
      collapsed={collapsed}
      onToggleCollapse={() => setCollapsed((current) => !current)}
      onCloseMobile={() => setMobileOpen(false)}
      footerNote={footerNote}
      onLogout={onLogout}
    />
  );

  return (
    <div className="min-h-screen bg-[radial-gradient(circle_at_top_left,rgba(17,58,99,0.08),transparent_22%),radial-gradient(circle_at_top_right,rgba(196,155,42,0.08),transparent_18%),linear-gradient(180deg,#f8fbff_0%,#eef5fb_100%)] text-slate-900">
      <div className="mx-auto flex max-w-[1880px] gap-4 px-3 py-3 sm:px-4 xl:px-6">
        <div className={cn('fixed inset-0 z-40 lg:hidden', mobileOpen ? 'pointer-events-auto' : 'pointer-events-none')}>
          <div
            className={cn(
              'absolute inset-0 bg-slate-950/40 backdrop-blur-sm transition-opacity',
              mobileOpen ? 'opacity-100' : 'opacity-0'
            )}
            onClick={() => setMobileOpen(false)}
          />
          <div
            className={cn(
              'absolute inset-y-3 left-3 transition-transform duration-300',
              mobileOpen ? 'translate-x-0' : '-translate-x-[110%]'
            )}
          >
            {sidebar}
          </div>
        </div>

        <aside className="hidden shrink-0 lg:block">{sidebar}</aside>

        <main className="min-w-0 flex-1">
          <Topbar
            breadcrumbs={breadcrumbs}
            search={search}
            workspaceSwitcher={workspaceSwitcher}
            notifications={notifications}
            quickActions={quickActions}
            toolbarActions={toolbarActions}
            userName={user.name}
            userEmail={user.email}
            userRole={user.role}
            onLogout={onLogout}
            onOpenMobileNav={() => setMobileOpen(true)}
          />

          {header ? <div className="pt-4">{header}</div> : null}

          <div className="space-y-6 pt-5">{children}</div>
        </main>
      </div>
    </div>
  );
}
