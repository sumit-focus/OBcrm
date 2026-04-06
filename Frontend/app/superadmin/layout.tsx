import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Super Admin Dashboard',
  description: 'Platform administration and tenant management',
};

export default function SuperAdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-gray-50">
      {children}
    </div>
  );
}
