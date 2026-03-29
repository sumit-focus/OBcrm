'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ShieldAlert } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { superAdminAPI } from '@/services/api';

export default function ImpersonationBanner() {
  const router = useRouter();
  const { user, login } = useAuth();
  const [isExiting, setIsExiting] = useState(false);
  const [error, setError] = useState('');

  if (!user?.isOwnerImpersonation) {
    return null;
  }

  const handleExit = async () => {
    setIsExiting(true);
    setError('');

    try {
      const response = await superAdminAPI.exitImpersonation();
      await login(response.data?.data);
      router.push('/platform/dashboard');
    } catch (requestError: any) {
      setError(
        requestError?.response?.data?.message ||
          requestError?.message ||
          'Failed to exit impersonation.'
      );
    } finally {
      setIsExiting(false);
    }
  };

  return (
    <div className="rounded-3xl border border-amber-200 bg-amber-50 px-5 py-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-amber-100 text-amber-700">
            <ShieldAlert className="h-5 w-5" />
          </div>
          <div>
            <p className="text-sm font-semibold text-amber-900">
              Impersonating {user?.company?.name || 'tenant workspace'}
            </p>
            <p className="mt-1 text-sm text-amber-800">
              Actions in this session affect the tenant directly. Exit impersonation to return to the platform workspace.
            </p>
            {error ? <p className="mt-2 text-sm text-red-700">{error}</p> : null}
          </div>
        </div>
        <button
          type="button"
          onClick={handleExit}
          disabled={isExiting}
          className="inline-flex items-center justify-center rounded-2xl bg-slate-950 px-4 py-3 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60"
        >
          {isExiting ? 'Exiting...' : 'Exit impersonation'}
        </button>
      </div>
    </div>
  );
}
