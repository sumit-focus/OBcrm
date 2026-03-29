'use client';

import TenantModulePlaceholderPage from '@/components/tenant/TenantModulePlaceholderPage';

export default function TenantAttendanceRoute() {
  return (
    <TenantModulePlaceholderPage
      title="Attendance"
      description="Attendance UI is connected safely and can be expanded later without disrupting tenant operations."
      ctaHref="/tenant/dashboard"
      ctaLabel="Back to dashboard"
    />
  );
}
