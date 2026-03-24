'use client';

import React, { useState, useEffect } from 'react';
import { useAuth } from '@/context/AuthContext';

interface AuditLogAlert {
    _id: string;
    action: 'create' | 'update' | 'delete' | 'security_alert' | 'login_failed';
    resource: string;
    performedBy: { name: string; email: string };
    ipAddress: string;
    createdAt: string;
    details: string;
}

const MOCK_ALERTS: AuditLogAlert[] = [
    {
        _id: '1',
        action: 'security_alert',
        resource: 'Authentication',
        performedBy: { name: 'System', email: 'system@trust-crm.com' },
        ipAddress: '192.168.1.45',
        createdAt: new Date(Date.now() - 1000 * 60 * 5).toISOString(), // 5 mins ago
        details: 'Multiple failed login attempts detected for user admin@trust-crm.com.',
    },
    {
        _id: '2',
        action: 'delete',
        resource: 'StudentRecord',
        performedBy: { name: 'John Doe', email: 'john.counselor@example.com' },
        ipAddress: '10.0.0.15',
        createdAt: new Date(Date.now() - 1000 * 60 * 60 * 2).toISOString(), // 2 hours ago
        details: 'Deleted student record ID: 5f8d0d55b54764421b7156d9 (Soft Delete).',
    },
    {
        _id: '3',
        action: 'update',
        resource: 'CompanySettings',
        performedBy: { name: 'Jane Admin', email: 'jane.admin@example.com' },
        ipAddress: '172.16.254.1',
        createdAt: new Date(Date.now() - 1000 * 60 * 60 * 24).toISOString(), // 1 day ago
        details: 'Updated SSO compliance settings and enforced 2FA for all counselors.',
    }
];

export default function PlatformAlertsPage() {
    const { isAuthenticated } = useAuth();
    const [alerts, setAlerts] = useState<AuditLogAlert[]>([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        if (isAuthenticated) {
            // Simulating an API call to GET /api/audit-logs/alerts
            setTimeout(() => {
                setAlerts(MOCK_ALERTS);
                setLoading(false);
            }, 800);
        } else {
            setLoading(false);
        }
    }, [isAuthenticated]);

    if (!isAuthenticated) return null;

    if (loading) {
        return (
            <div className="p-8 max-w-7xl mx-auto flex justify-center items-center min-h-[50vh]">
                <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-indigo-600"></div>
            </div>
        );
    }

    return (
        <div className="p-8 max-w-7xl mx-auto space-y-6">
            <div>
                <h1 className="text-2xl font-bold text-gray-900">System Alerts & Audit Logs</h1>
                <p className="text-gray-600">Recent security alerts and critical system activities.</p>
            </div>

            <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
                <div className="divide-y divide-gray-100">
                    {alerts.length === 0 ? (
                        <div className="p-6 text-center text-gray-500">No active alerts at this time.</div>
                    ) : (
                        alerts.map((alert) => (
                            <div key={alert._id} className="p-6 hover:bg-gray-50 transition-colors flex items-start space-x-4">
                                <div className={`flex-shrink-0 w-10 h-10 rounded-full flex items-center justify-center ${alert.action === 'security_alert' ? 'bg-rose-100 text-rose-600' :
                                        alert.action === 'delete' ? 'bg-amber-100 text-amber-600' :
                                            'bg-blue-100 text-blue-600'
                                    }`}>
                                    {alert.action === 'security_alert' && (
                                        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"></path></svg>
                                    )}
                                    {alert.action === 'delete' && (
                                        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"></path></svg>
                                    )}
                                    {alert.action === 'update' && (
                                        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"></path></svg>
                                    )}
                                </div>
                                <div className="flex-1">
                                    <div className="flex items-center justify-between">
                                        <h3 className="text-sm font-medium text-gray-900">{alert.resource}</h3>
                                        <span className="text-xs text-gray-500">{new Date(alert.createdAt).toLocaleString()}</span>
                                    </div>
                                    <p className="text-sm text-gray-600 mt-1">{alert.details}</p>
                                    <div className="mt-2 flex items-center space-x-4 text-xs text-gray-500">
                                        <span><span className="font-medium text-gray-700">User:</span> {alert.performedBy.name}</span>
                                        <span><span className="font-medium text-gray-700">IP:</span> {alert.ipAddress}</span>
                                    </div>
                                </div>
                            </div>
                        ))
                    )}
                </div>
            </div>
        </div>
    );
}