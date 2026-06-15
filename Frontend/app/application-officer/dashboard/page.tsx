'use client';

import TenantApplicationsLookupPage from '@/app/tenant/applications/lookup/page';
import { RequireRole } from '@/components/app/shared';

export default function ApplicationOfficerDashboardPage() {
  return (
    <RequireRole
      roles={['application_officer', 'admin', 'tenant_admin', 'head_office_admin', 'manager', 'branch_manager']}
      fallbackHref="/tenant/dashboard"
    >
      <TenantApplicationsLookupPage />
    </RequireRole>
  );
}
