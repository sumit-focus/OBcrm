'use client';

import { useCallback, useEffect, useState } from 'react';
import { Building2, Users, CreditCard, TrendingUp, Activity, Settings2 } from 'lucide-react';
import PlatformShell from '@/components/admin/platform-shell-core';
import {
  EmptyState,
  ErrorState,
  LoadingState,
  StatusPill,
} from '@/components/app/shared';
import { superAdminAPI } from '@/services/api';

export default function SuperAdminOverviewPage() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const initialStats = {
    totalTenants: 0,
    activeTenants: 0,
    totalUsers: 0,
    totalRevenue: 0,
    systemHealth: 'healthy' as const,
    recentActivity: [] as Array<{
      title: string;
      description: string;
      tenant: string;
      timestamp: string;
    }>
  };

  const [stats, setStats] = useState(initialStats);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await superAdminAPI.getOverview();
      if (response.data?.data) {
        setStats(response.data.data);
      }
    } catch (requestError: unknown) {
      let errorMessage = 'Failed to load platform statistics.';
      if (requestError instanceof Error) {
        errorMessage = requestError.message;
      } else if (
        requestError &&
        typeof requestError === 'object' &&
        'response' in (requestError as any) &&
        (requestError as any).response &&
        typeof (requestError as any).response === 'object'
      ) {
        const resp = (requestError as any).response;
        errorMessage = resp.data?.message || resp.message || errorMessage;
      }
      setError(errorMessage);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const statCards = [
    {
      title: 'Total Tenants',
      value: stats.totalTenants,
      icon: Building2,
      trend: '+12%',
      tone: 'blue'
    },
    {
      title: 'Active Tenants',
      value: stats.activeTenants,
      icon: Users,
      trend: '+8%',
      tone: 'green'
    },
    {
      title: 'Total Users',
      value: stats.totalUsers,
      icon: Activity,
      trend: '+15%',
      tone: 'purple'
    },
    {
      title: 'Platform Revenue',
      value: `$${(stats.totalRevenue || 0).toLocaleString()}`,
      icon: CreditCard,
      trend: '+23%',
      tone: 'amber'
    }
  ];

  return (
    <PlatformShell>
      <div className="space-y-8">
        {/* Header with Actions */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold text-slate-900">Platform Overview</h1>
            <p className="mt-2 text-slate-600">
              Monitor platform-wide metrics, tenant health, and system performance across all deployed instances.
            </p>
          </div>
          <button
            className="inline-flex items-center gap-2 rounded-2xl border border-slate-200/60 bg-white/80 backdrop-blur-sm px-5 py-3 text-sm font-semibold text-slate-700 shadow-sm transition-all duration-200 hover:border-slate-300 hover:bg-white hover:shadow-md"
            onClick={loadDashboard}
          >
            Refresh Data
          </button>
        </div>

        {/* System Health Banner */}
        <div className="rounded-3xl border border-slate-200/60 bg-white/90 backdrop-blur-sm p-6 shadow-lg">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <div className={`h-3 w-3 rounded-full ${stats.systemHealth === 'healthy' ? 'bg-green-500' : 'bg-amber-500'} animate-pulse`} />
              <div>
                <h3 className="text-lg font-semibold text-slate-900">System Status</h3>
                <p className="text-sm text-slate-600">
                  Platform is {stats.systemHealth} and operating normally
                </p>
              </div>
            </div>
            <StatusPill tone={stats.systemHealth === 'healthy' ? 'success' : 'warning'}>
              {stats.systemHealth}
            </StatusPill>
          </div>
        </div>

        {/* Stats Grid */}
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {statCards.map((card, index) => (
            <div
              key={index}
              className="rounded-3xl border border-slate-200/60 bg-white/90 backdrop-blur-sm p-6 shadow-lg transition-all duration-200 hover:shadow-xl hover:border-slate-300"
            >
              <div className="flex items-start justify-between">
                <div className="flex-1">
                  <p className="text-sm font-medium text-slate-600">{card.title}</p>
                  <p className="mt-2 text-3xl font-bold text-slate-900">{card.value}</p>
                  <div className="mt-2 flex items-center gap-1">
                    <TrendingUp className="h-4 w-4 text-green-600" />
                    <span className="text-sm font-medium text-green-600">{card.trend}</span>
                    <span className="text-sm text-slate-500">vs last month</span>
                  </div>
                </div>
                <div className={`rounded-2xl bg-${card.tone}-50 p-3`}>
                  <card.icon className={`h-6 w-6 text-${card.tone}-600`} />
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Recent Activity */}
        <div className="rounded-3xl border border-slate-200/60 bg-white/90 backdrop-blur-sm p-6 shadow-lg">
          <div className="mb-6">
            <h3 className="text-lg font-semibold text-slate-900">Recent Platform Activity</h3>
            <p className="mt-1 text-sm text-slate-600">Latest events across all tenants</p>
          </div>

          {stats.recentActivity.length > 0 ? (
            <div className="space-y-4">
              {stats.recentActivity.map((activity, index) => (
                <div key={index} className="flex items-center justify-between rounded-2xl border border-slate-100 bg-slate-50/50 p-4">
                  <div className="flex items-center gap-3">
                    <div className="h-2 w-2 rounded-full bg-slate-400" />
                    <div>
                      <p className="font-medium text-slate-900">{activity.title}</p>
                      <p className="text-sm text-slate-600">{activity.description}</p>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-medium text-slate-900">{activity.tenant}</p>
                    <p className="text-xs text-slate-500">{activity.timestamp}</p>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState
              description="Platform activity will appear here as tenants use the system."
              title="No recent activity"
            />
          )}
        </div>

        {/* Quick Actions */}
        <div className="rounded-3xl border border-slate-200/60 bg-white/90 backdrop-blur-sm p-6 shadow-lg">
          <div className="mb-6">
            <h3 className="text-lg font-semibold text-slate-900">Quick Actions</h3>
            <p className="mt-1 text-sm text-slate-600">Common platform administration tasks</p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <button className="flex items-center gap-3 rounded-2xl border border-slate-200/60 bg-white/80 p-4 text-left transition-all duration-200 hover:border-slate-300 hover:bg-white hover:shadow-md">
              <Building2 className="h-5 w-5 text-slate-600" />
              <div>
                <p className="font-medium text-slate-900">Create Tenant</p>
                <p className="text-sm text-slate-600">Add new organization</p>
              </div>
            </button>

            <button className="flex items-center gap-3 rounded-2xl border border-slate-200/60 bg-white/80 p-4 text-left transition-all duration-200 hover:border-slate-300 hover:bg-white hover:shadow-md">
              <Users className="h-5 w-5 text-slate-600" />
              <div>
                <p className="font-medium text-slate-900">User Management</p>
                <p className="text-sm text-slate-600">Manage platform users</p>
              </div>
            </button>

            <button className="flex items-center gap-3 rounded-2xl border border-slate-200/60 bg-white/80 p-4 text-left transition-all duration-200 hover:border-slate-300 hover:bg-white hover:shadow-md">
              <Settings2 className="h-5 w-5 text-slate-600" />
              <div>
                <p className="font-medium text-slate-900">System Settings</p>
                <p className="text-sm text-slate-600">Configure platform</p>
              </div>
            </button>
          </div>
        </div>
      </div>

      {loading && <LoadingState label="Loading platform statistics..." />}
      {!loading && error && <ErrorState message={error} onRetry={loadDashboard} />}
    </PlatformShell>
  );
}
