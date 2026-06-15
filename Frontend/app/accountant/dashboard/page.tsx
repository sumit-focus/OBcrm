'use client';

import InvoicesPage from '@/app/invoices/page';
import { RequireRole } from '@/components/app/shared';

export default function AccountantDashboardPage() {
  return (
    <RequireRole
      roles={['accountant', 'finance', 'admin', 'tenant_admin', 'head_office_admin', 'manager', 'branch_manager']}
      fallbackHref="/tenant/dashboard"
    >
      <InvoicesPage />
    </RequireRole>
  );
}
