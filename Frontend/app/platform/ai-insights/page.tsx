'use client';

import { EmptyState } from '@/components/app/shared';
import { Brain, AlertTriangle } from 'lucide-react';
import AppShell from '@/components/app/app-shell';

export default function PlatformAiInsightsPage() {
  return (
    <AppShell title="AI Insights" description="Platform-wide AI analytics and predictions">
      <EmptyState
        title="AI Insights Coming Soon"
        description="Advanced lead scoring, conversion predictions, and automated workflows will appear here."
        icon={Brain}
      />
    </AppShell>
  );
}
