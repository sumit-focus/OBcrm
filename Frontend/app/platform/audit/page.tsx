'use client';

import { useEffect, useState } from 'react';
import { ErrorState, LoadingState, StatusPill } from '@/components/app/shared';
import { superAdminAPI } from '@/services/api';

export default function PlatformAuditRoute() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [logs, setLogs] = useState<any[]>([]);

  const loadLogs = async () => {
    setLoading(true);
    setError('');
    try {
      const response = await superAdminAPI.getAuditLogs({ limit: 100 });
      setLogs(response?.data?.data?.logs || []);
    } catch (requestError: any) {
      setError(
        requestError?.response?.data?.message ||
          requestError?.message ||
          'Failed to load owner audit logs.'
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadLogs();
  }, []);

  if (loading) {
    return <LoadingState label="Loading owner audit trail..." />;
  }

  return (
    <div className="space-y-8">
      {error ? <ErrorState message={error} onRetry={loadLogs} /> : null}

      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.25em] text-slate-500">
          Audit Trail
        </p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight text-slate-950">
          Owner activity and platform-sensitive events
        </h1>
        <p className="mt-2 max-w-4xl text-sm leading-6 text-slate-600">
          Review recent tenant, billing, onboarding, impersonation, and platform team actions
          without leaving the owner workspace.
        </p>
      </div>

      <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="space-y-3">
          {logs.length ? (
            logs.map((log) => (
              <div key={log._id} className="rounded-2xl border border-slate-200 p-4">
                <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                  <div>
                    <p className="font-semibold text-slate-900">
                      {log.action} on {log.resource}
                    </p>
                    <p className="mt-1 text-sm text-slate-500">
                      {log.userName || log.userEmail || 'System'} /{' '}
                      {log.createdAt ? new Date(log.createdAt).toLocaleString() : 'Unknown time'}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {log.module ? <StatusPill tone="pending">{log.module}</StatusPill> : null}
                    <StatusPill tone={log.status === 'failure' ? 'overdue' : 'completed'}>
                      {log.status || 'success'}
                    </StatusPill>
                  </div>
                </div>
                {log.resourceName || log.errorMessage ? (
                  <div className="mt-3 text-sm text-slate-600">
                    {log.resourceName ? <p>Target: {log.resourceName}</p> : null}
                    {log.errorMessage ? <p>Error: {log.errorMessage}</p> : null}
                  </div>
                ) : null}
              </div>
            ))
          ) : (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 px-4 py-8 text-center text-sm text-slate-500">
              Owner-level audit entries will appear here after platform actions are performed.
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
