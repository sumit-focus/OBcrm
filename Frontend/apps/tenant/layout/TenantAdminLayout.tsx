import React from 'react';
import TenantWorkspaceGate from '@/components/tenant/TenantWorkspaceGate';

interface Props {
  children: React.ReactNode;
}

const TenantAdminLayout: React.FC<Props> = ({ children }) => (
  <TenantWorkspaceGate>{children}</TenantWorkspaceGate>
);

export default TenantAdminLayout;

