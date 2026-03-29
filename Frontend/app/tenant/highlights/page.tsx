'use client';

import TenantModulePlaceholderPage from '@/components/tenant/TenantModulePlaceholderPage';

export default function TenantHighlightsRoute() {
  return (
    <TenantModulePlaceholderPage
      title="Highlights"
      description="Review notable updates, campaign highlights, and priority notices inside the tenant workspace."
      ctaHref="/tenant/dashboard"
      ctaLabel="Open dashboard"
    />
  );
}
