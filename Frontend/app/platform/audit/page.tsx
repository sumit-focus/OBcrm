'use client';

import { ShieldCheck } from 'lucide-react';
import PlatformFeatureHold from '@/components/admin/PlatformFeatureHold';

export default function PlatformAuditRoute() {
  return (
    <PlatformFeatureHold
      title="Platform audit UI is held from the live release"
      description="Audit data exists on the owner dashboard and tenant detail flows, but the dedicated platform audit workspace is not complete enough to expose as a primary route."
      icon={ShieldCheck}
      primaryHref="/platform/dashboard"
      primaryLabel="Open owner dashboard"
      secondaryHref="/platform/tenants"
      secondaryLabel="Review tenant activity"
    />
  );
}
