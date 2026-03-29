'use client';

import { Brain } from 'lucide-react';
import PlatformFeatureHold from '@/components/admin/PlatformFeatureHold';

export default function PlatformAiInsightsPage() {
  return (
    <PlatformFeatureHold
      title="Platform AI insights are not in the live release yet"
      description="Cross-tenant AI signals are still incomplete and would be misleading in production, so this route is held back until analytics and alerting are fully connected."
      icon={Brain}
      primaryHref="/platform/dashboard"
      primaryLabel="Open owner dashboard"
      secondaryHref="/platform/settings"
      secondaryLabel="Manage platform settings"
    />
  );
}
