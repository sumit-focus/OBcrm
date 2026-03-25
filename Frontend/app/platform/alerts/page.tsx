'use client';

import { EmptyState } from '@/components/app/shared';
import { BellRing } from 'lucide-react';
import AppShell from '@/components/app/app-shell';

export default function PlatformAlertsPage() {
  return (
    <AppShell title="Platform Alerts" description="System-wide operational alerts and notifications">
      <EmptyState
        title="Platform Alerts"
        description="Overdue follow-ups, billing signals, approval requests, and tenant events will appear here."
        icon={BellRing}
      />
    </AppShell>
  );
}
