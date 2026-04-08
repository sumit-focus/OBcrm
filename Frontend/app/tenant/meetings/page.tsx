'use client';

import TenantModulePlaceholderPage from '@/components/tenant/TenantModulePlaceholderPage';

export default function TenantMeetingsRoute() {
  return (
    <TenantModulePlaceholderPage
      title="Meetings & Events"
      description="This workspace page is ready for meeting, event, and counselling calendar workflows."
      ctaHref="/tenant/calendar"
      ctaLabel="Open calendar"
    />
  );
}
