'use client';

import { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Shield, Users, Activity, AlertTriangle, TrendingUp, Settings, Eye } from 'lucide-react';

interface Tenant {
  _id: string;
  name: string;
  logo?: string;
  userCount: number;
  branchCount: number;
  subscriptionStatus: 'active' | 'trial' | 'expired';
  lastActiveAt: string;
  createdAt: string;
}

interface SystemHealth {
  status: 'healthy' | 'warning' | 'critical';
  uptime: number;
  responseTime: number;
  errorRate: number;
  activeUsers: number;
}

interface UsageMetrics {
  totalTenants: number;
  totalUsers: number;
  totalLeads: number;
  totalStudents: number;
  monthlyGrowth: number;
}

export default function SuperAdminDashboard() {
  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [systemHealth, setSystemHealth] = useState<SystemHealth | null>(null);
  const [usageMetrics, setUsageMetrics] = useState<UsageMetrics | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchDashboardData();
  }, []);

  const fetchDashboardData = async () => {
    try {
      setLoading(true);
      
      // Mock data for now - in real implementation, this would fetch from APIs
      setTenants([
        {
          _id: '1',
          name: 'Trust Education Demo',
          userCount: 45,
          branchCount: 3,
          subscriptionStatus: 'active',
          lastActiveAt: new Date().toISOString(),
          createdAt: '2024-01-15T00:00:00.000Z'
        },
        {
          _id: '2',
          name: 'EduPath International',
          userCount: 23,
          branchCount: 2,
          subscriptionStatus: 'trial',
          lastActiveAt: new Date(Date.now() - 86400000).toISOString(),
          createdAt: '2024-02-01T00:00:00.000Z'
        }
      ]);
      
      setSystemHealth({
        status: 'healthy',
        uptime: 99.8,
        responseTime: 245,
        errorRate: 0.2,
        activeUsers: 156
      });
      
      setUsageMetrics({
        totalTenants: 2,
        totalUsers: 68,
        totalLeads: 1247,
        totalStudents: 892,
        monthlyGrowth: 12.5
      });
      
    } catch (error) {
      console.error('Failed to fetch dashboard data:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleImpersonate = async (tenantId: string) => {
    try {
      // Mock impersonation - in real implementation, this would call API
      localStorage.setItem('impersonationToken', 'mock-token-' + tenantId);
      window.open(`/tenant/dashboard?impersonate=true`, '_blank');
    } catch (error) {
      console.error('Failed to impersonate:', error);
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'active': return 'bg-green-100 text-green-800';
      case 'trial': return 'bg-yellow-100 text-yellow-800';
      case 'expired': return 'bg-red-100 text-red-800';
      default: return 'bg-gray-100 text-gray-800';
    }
  };

  const getHealthStatusColor = (status: string) => {
    switch (status) {
      case 'healthy': return 'text-green-600';
      case 'warning': return 'text-yellow-600';
      case 'critical': return 'text-red-600';
      default: return 'text-gray-600';
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  return (
    <div className="space-y-6 p-6">
      {/* Header */}
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Super Admin Dashboard</h1>
          <p className="text-gray-600">Manage all tenants and system health</p>
        </div>
        <Button variant="outline" onClick={fetchDashboardData}>
          <Settings className="h-4 w-4 mr-2" />
          Refresh
        </Button>
      </div>

      {/* System Health */}
      {systemHealth && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center">
              <Shield className="h-5 w-5 mr-2" />
              System Health
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="text-center">
                <div className={`text-2xl font-bold ${getHealthStatusColor(systemHealth.status)}`}>
                  {systemHealth.status.toUpperCase()}
                </div>
                <p className="text-sm text-gray-600">Status</p>
              </div>
              <div className="text-center">
                <div className="text-2xl font-bold text-blue-600">
                  {systemHealth.uptime.toFixed(1)}%
                </div>
                <p className="text-sm text-gray-600">Uptime</p>
              </div>
              <div className="text-center">
                <div className="text-2xl font-bold text-green-600">
                  {systemHealth.responseTime}ms
                </div>
                <p className="text-sm text-gray-600">Response Time</p>
              </div>
              <div className="text-center">
                <div className="text-2xl font-bold text-orange-600">
                  {systemHealth.errorRate}%
                </div>
                <p className="text-sm text-gray-600">Error Rate</p>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Usage Metrics */}
      {usageMetrics && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center">
              <TrendingUp className="h-5 w-5 mr-2" />
              Usage Metrics
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
              <div className="text-center">
                <div className="text-2xl font-bold text-blue-600">
                  {usageMetrics.totalTenants}
                </div>
                <p className="text-sm text-gray-600">Total Tenants</p>
              </div>
              <div className="text-center">
                <div className="text-2xl font-bold text-green-600">
                  {usageMetrics.totalUsers}
                </div>
                <p className="text-sm text-gray-600">Total Users</p>
              </div>
              <div className="text-center">
                <div className="text-2xl font-bold text-purple-600">
                  {usageMetrics.totalLeads}
                </div>
                <p className="text-sm text-gray-600">Total Leads</p>
              </div>
              <div className="text-center">
                <div className="text-2xl font-bold text-orange-600">
                  {usageMetrics.totalStudents}
                </div>
                <p className="text-sm text-gray-600">Total Students</p>
              </div>
              <div className="text-center">
                <div className="text-2xl font-bold text-pink-600">
                  +{usageMetrics.monthlyGrowth}%
                </div>
                <p className="text-sm text-gray-600">Monthly Growth</p>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Tenant Cards */}
      <div>
        <h2 className="text-xl font-semibold text-gray-900 mb-4">Tenants</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
          {tenants.map((tenant) => (
            <Card key={tenant._id} className="hover:shadow-lg transition-shadow">
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-3">
                    <div className="h-8 w-8 bg-blue-100 rounded-full flex items-center justify-center">
                      <Users className="h-4 w-4 text-blue-600" />
                    </div>
                    <div>
                      <h3 className="font-semibold text-gray-900">{tenant.name}</h3>
                      <Badge className={getStatusColor(tenant.subscriptionStatus)}>
                        {tenant.subscriptionStatus}
                      </Badge>
                    </div>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => handleImpersonate(tenant._id)}
                  >
                    <Eye className="h-4 w-4 mr-1" />
                    Impersonate
                  </Button>
                </div>
              </CardHeader>
              <CardContent>
                <div className="space-y-2">
                  <div className="flex justify-between text-sm">
                    <span className="text-gray-600">Users:</span>
                    <span className="font-medium">{tenant.userCount}</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-gray-600">Branches:</span>
                    <span className="font-medium">{tenant.branchCount}</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-gray-600">Last Active:</span>
                    <span className="font-medium">
                      {new Date(tenant.lastActiveAt).toLocaleDateString()}
                    </span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-gray-600">Created:</span>
                    <span className="font-medium">
                      {new Date(tenant.createdAt).toLocaleDateString()}
                    </span>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    </div>
  );
}
