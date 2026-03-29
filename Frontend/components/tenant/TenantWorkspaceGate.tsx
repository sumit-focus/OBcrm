'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';
import { Building2, LayoutDashboard, ShieldAlert } from 'lucide-react';
import { LoadingState } from '@/components/app/shared';
import { useAuth } from '@/context/AuthContext';
import {
  getDefaultWorkspacePath,
  hasTenantWorkspaceContext,
  isPlatformUser,
} from '@/apps/shared/routing';

export const useTenantWorkspaceAccess = () => {
  const { user, isLoading } = useAuth();

  return {
    user,
    isLoading,
    isPlatformWorkspaceUser: isPlatformUser(user),
    hasTenantWorkspace: hasTenantWorkspaceContext(user),
  };
};

export function TenantWorkspaceFallback() {
  const { user, isLoading, isPlatformWorkspaceUser } = useTenantWorkspaceAccess();

  if (isLoading) {
    return <LoadingState label="Preparing workspace access..." />;
  }

  const title = isPlatformWorkspaceUser
    ? 'Select a tenant to continue'
    : 'Tenant workspace unavailable';
  const description = isPlatformWorkspaceUser
    ? 'Platform users cannot open tenant dashboards, follow-ups, or pipeline data directly. Impersonate a tenant from the platform tenant list first.'
    : 'This page needs an active tenant workspace before tenant-only data can load. Sign back in or reopen the correct workspace.';
  const primaryHref = isPlatformWorkspaceUser ? '/platform/tenants' : '/login';
  const primaryLabel = isPlatformWorkspaceUser ? 'Open tenant list' : 'Go to login';
  const secondaryHref = isPlatformWorkspaceUser
    ? '/platform/dashboard'
    : user
      ? getDefaultWorkspacePath(user)
      : '/';
  const secondaryLabel = isPlatformWorkspaceUser ? 'Platform dashboard' : 'Workspace home';

  return (
    <div className="flex min-h-[70vh] items-center justify-center px-4 py-10">
      <div className="w-full max-w-3xl rounded-[2rem] border border-slate-200 bg-white p-8 shadow-sm">
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-100 text-amber-700">
          <ShieldAlert className="h-7 w-7" />
        </div>
        <h1 className="mt-6 text-3xl font-semibold tracking-tight text-slate-950">
          {title}
        </h1>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-600">
          {description}
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link
            href={primaryHref}
            className="inline-flex items-center gap-2 rounded-2xl bg-slate-950 px-4 py-3 text-sm font-semibold text-white transition hover:bg-slate-800"
          >
            <Building2 className="h-4 w-4" />
            {primaryLabel}
          </Link>
          <Link
            href={secondaryHref}
            className="inline-flex items-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
          >
            <LayoutDashboard className="h-4 w-4" />
            {secondaryLabel}
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function TenantWorkspaceGate({
  children,
}: {
  children: ReactNode;
}) {
  const { isLoading, hasTenantWorkspace } = useTenantWorkspaceAccess();

  if (isLoading) {
    return <LoadingState label="Preparing workspace access..." />;
  }

  if (!hasTenantWorkspace) {
    return <TenantWorkspaceFallback />;
  }

  return <>{children}</>;
}
