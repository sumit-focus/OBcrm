'use client';

import AppShell from '@/components/app/app-shell';
import TenantAdminDashboard from '@/components/tenant/dashboard/TenantAdminDashboard';
import OperationalWorkspaceHeader from '@/components/workspace/OperationalWorkspaceHeader';
import { useAuth } from '@/context/AuthContext';
import { formatRoleLabel } from '@/components/app/shared';

export default function TenantDashboardRoute() {
  const { user } = useAuth();

  return (
    <AppShell
      title="Operating System"
      description="Premium tenant operating system for lead intake, follow-up execution, applications, finance, and team delivery."
    >
      <div className="space-y-6">
        <OperationalWorkspaceHeader
          branch={user?.branch?.name || 'All accessible branches'}
          description="Run the tenant like an operating system, not a reporting dashboard. This control center keeps the current scope, primary action, and next operational move visible before the deeper widgets even load."
          filters={[
            { label: 'Workspace scope', value: user?.isHeadOffice ? 'Head office view' : 'Branch scoped' },
            { label: 'Execution mode', value: 'Operational control center' },
            { label: 'Priority', value: 'Follow-up, applications, finance, staffing' },
          ]}
          nextActionDescription="Use the dashboard below to identify overdue follow-ups, branch pressure, staffing gaps, and finance blockers before they slow conversions."
          nextActionTitle="Clear the day’s operational blockers"
          primaryAction={{ href: '/tenant/leads/create', label: 'Create lead' }}
          role={formatRoleLabel(user?.primaryRoleKey || user?.role)}
          tenant={user?.company?.name || 'Tenant workspace'}
          title="Tenant Admin Dashboard"
        />
        <TenantAdminDashboard />
      </div>
    </AppShell>
  );
}
