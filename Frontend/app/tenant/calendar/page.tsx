'use client';

import AppShell from '@/components/app/app-shell';
import TenantCalendarPanel from '@/components/tenant/dashboard/TenantCalendarPanel';

export default function TenantCalendarRoute() {
  return (
    <AppShell
      title="Calendar"
      description="Month-level operational calendar for tenant admins, counsellors, and follow-up staff."
    >
      <TenantCalendarPanel
        title="Team Calendar"
        description="This tenant-safe calendar view is ready for branch-aware reminders, meetings, and task overlays as those modules are connected."
      />
    </AppShell>
  );
}
