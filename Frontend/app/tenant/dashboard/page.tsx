'use client';

import AppShell from '@/components/app/app-shell';
import TenantAdminDashboard from '@/components/tenant/dashboard/TenantAdminDashboard';

export default function TenantDashboardRoute() {
  return (
    <AppShell
      title="Tenant Dashboard"
      description="Executive view of intake, follow-up execution, applications, finance, and team capacity across the active tenant scope."
    >
      <TenantAdminDashboard />
    </AppShell>
  );
}
