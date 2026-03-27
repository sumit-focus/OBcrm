'use client';

import AppShell from '@/components/app/app-shell';
import FollowupTable from '@/components/Dashboard/FollowupTable';

export default function TenantDashboardRoute() {
  return (
    <AppShell
      title="Dashboard"
      description="Operational snapshot for follow-ups and branch activity inside the tenant workspace."
    >
      <FollowupTable />
    </AppShell>
  );
}
