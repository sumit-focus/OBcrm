'use client';

import TenantModulePlaceholderPage from '@/components/tenant/TenantModulePlaceholderPage';

export default function TenantTasksRoute() {
  return (
    <TenantModulePlaceholderPage
      title="Tasks"
      description="Track internal task execution for tenant staff without calling unsupported backend modules."
      ctaHref="/tenant/dashboard"
      ctaLabel="Return to dashboard"
    />
  );
}
