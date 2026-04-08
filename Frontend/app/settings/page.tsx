'use client';

import { useEffect } from 'react';
import { useRouter, usePathname } from 'next/navigation';

export default function SettingsRedirectPage() {
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    // Simple redirect to tenant settings
    // In production, you'd check user context and redirect appropriately
    const timer = setTimeout(() => {
      router.push('/tenant/settings');
    }, 100);

    return () => clearTimeout(timer);
  }, [router]);

  // Show loading state while redirecting
  return (
    <div className="min-h-screen flex items-center justify-center">
      <div className="text-center">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mx-auto"></div>
        <p className="mt-2 text-gray-600">Redirecting to settings...</p>
      </div>
    </div>
  );
}
