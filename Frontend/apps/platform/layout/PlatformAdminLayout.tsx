import React from 'react';
import SuperAdminShell from '@/components/admin/super-admin-shell';

interface Props {
  children: React.ReactNode;
}

const PlatformAdminLayout: React.FC<Props> = ({ children }) => (
  <SuperAdminShell>{children}</SuperAdminShell>
);

export default PlatformAdminLayout;

