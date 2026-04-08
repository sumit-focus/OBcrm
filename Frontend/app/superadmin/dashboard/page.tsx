'use client';

import { useCallback, useEffect, useState } from 'react';
import PlatformShell from '@/components/admin/platform-shell-core';
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from '@/components/app/shared';
import { superAdminAPI } from '@/services/api';

export default function SuperAdminOverviewPage() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [stats, setStats] = useState({
    totalTenants: 0,
    activeTenants: 0,
    totalUsers: 0,
    totalRevenue: 0,
    systemHealth: 'healthy' as const,
    recentActivity: [] as any[],
  });

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError('');

    try {
      const response = await superAdminAPI.getOverview();
      if (response.data?.data) {
        setStats(response.data.data);
      }
    } catch (err: any) {
      setError(err?.message || 'Failed to load platform stats');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  return (
    <PlatformShell>
      {loading && <LoadingState label="Loading platform stats..." />}
      {!loading && error && <ErrorState message={error} onRetry={loadDashboard} />}
      {!loading && !error && (
        <div className="p-6">
          <h1 className="text-2xl font-bold">Super Admin Dashboard</h1>
          <p>Total Tenants: {stats.totalTenants}</p>
          <p>Total Users: {stats.totalUsers}</p>
        </div>
      )}
    </PlatformShell>
  );
}