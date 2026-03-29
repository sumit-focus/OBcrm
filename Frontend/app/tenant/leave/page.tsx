'use client';

import TenantModulePlaceholderPage from '@/components/tenant/TenantModulePlaceholderPage';

export default function TenantLeaveRoute() {
  return (
    <TenantModulePlaceholderPage
      title="Leave"
      description="Leave planning and approval can be added here later while keeping the route stable for the tenant UI."
      ctaHref="/tenant/dashboard"
      ctaLabel="Open dashboard"
    />
  );
}
