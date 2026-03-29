'use client';

import TenantModulePlaceholderPage from '@/components/tenant/TenantModulePlaceholderPage';

export default function TenantNewsletterTemplatesRoute() {
  return (
    <TenantModulePlaceholderPage
      title="Newsletter Templates"
      description="Email and newsletter templates can be managed here once the tenant communication workflow is ready."
      ctaHref="/tenant/dashboard"
      ctaLabel="Return to dashboard"
    />
  );
}
