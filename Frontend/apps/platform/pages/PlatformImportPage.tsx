'use client';

import { UploadCloud } from 'lucide-react';
import PlatformFeatureHold from '@/components/admin/PlatformFeatureHold';

export default function PlatformImportPage() {
  return (
    <PlatformFeatureHold
      title="Platform import is not exposed in production yet"
      description="Bulk onboarding and control-plane import tooling still needs deeper validation, so this route stays on release hold until the import workflow is audited end to end."
      icon={UploadCloud}
      primaryHref="/platform/onboarding"
      primaryLabel="Open onboarding"
      secondaryHref="/platform/dashboard"
      secondaryLabel="Back to dashboard"
    />
  );
}
