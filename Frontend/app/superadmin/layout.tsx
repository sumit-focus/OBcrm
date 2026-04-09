import type { Metadata } from 'next';
import PlatformShell from '@/components/admin/platform-shell-core';

export const metadata: Metadata = {
  title: 'Super Admin Dashboard',
  description: 'Platform administration and tenant management',
};

export default function SuperAdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <PlatformShell>{children}</PlatformShell>;
}
