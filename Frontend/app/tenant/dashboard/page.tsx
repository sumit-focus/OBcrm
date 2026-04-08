import AppShell from '@/components/app/app-shell';
import TenantAdminDashboard from '@/components/tenant/dashboard/TenantAdminDashboard';

export default function TenantDashboardRoute() {
  return (
    <AppShell
      title="Dashboard"
      description="Tenant admin command center for follow-ups, applications, highlights, calendar visibility, and daily operational movement."
    >
      <TenantAdminDashboard />
    </AppShell>
  );
}
