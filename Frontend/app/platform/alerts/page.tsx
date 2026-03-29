'use client';

import { useEffect, useState } from 'react';
import { Activity, AlertTriangle, CheckCircle2, Database, ShieldCheck, Zap } from 'lucide-react';
import { superAdminAPI } from '@/services/api';

const STATUS_TONE = {
  healthy: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  degraded: 'border-amber-200 bg-amber-50 text-amber-700',
  down: 'border-red-200 bg-red-50 text-red-700',
};

const SERVICE_ICONS: Record<string, any> = {
  backend_api: Activity,
  database: Database,
  auth: ShieldCheck,
  automations: Zap,
};

export default function PlatformAlertsPage() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [health, setHealth] = useState<any>(null);

  const loadHealth = async () => {
    setLoading(true);
    setError('');

    try {
      const response = await superAdminAPI.getSystemHealth();
      setHealth(response.data?.data || null);
    } catch (requestError: any) {
      setError(
        requestError?.response?.data?.message ||
          requestError?.message ||
          'Failed to load system health.'
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadHealth();
  }, []);

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.25em] text-teal-700">
            System Health
          </p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight text-slate-950">
            Live platform service monitor
          </h1>
          <p className="mt-2 max-w-4xl text-sm leading-6 text-slate-600">
            Track API, database, auth, and automation signals from one owner-only control screen.
          </p>
        </div>
        <button
          type="button"
          onClick={loadHealth}
          className="inline-flex items-center justify-center rounded-2xl bg-slate-950 px-4 py-3 text-sm font-semibold text-white transition hover:bg-slate-800"
        >
          Refresh now
        </button>
      </div>

      {loading ? (
        <div className="rounded-3xl border border-slate-200 bg-white p-8 text-sm text-slate-600 shadow-sm">
          Loading system health...
        </div>
      ) : null}

      {!loading && error ? (
        <div className="rounded-3xl border border-red-200 bg-red-50 p-6 text-sm text-red-700 shadow-sm">
          {error}
        </div>
      ) : null}

      {!loading && !error && health ? (
        <>
          <section className="grid gap-4 xl:grid-cols-4">
            <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
              <p className="text-sm font-semibold text-slate-500">Overall Status</p>
              <div className="mt-4 flex items-center gap-3">
                <CheckCircle2 className="h-8 w-8 text-emerald-600" />
                <p className="text-2xl font-semibold capitalize text-slate-950">
                  {health.overallStatus}
                </p>
              </div>
              <p className="mt-3 text-sm text-slate-500">
                Last checked {new Date(health.checkedAt).toLocaleString()}
              </p>
            </div>

            {[
              ['Tenants', health.kpis?.tenantCount || 0],
              ['Active Tenants', health.kpis?.activeTenantCount || 0],
              ['Active Users', health.kpis?.activeUserCount || 0],
              ['Active Automations', health.kpis?.activeAutomationCount || 0],
            ].map(([label, value]) => (
              <div key={String(label)} className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
                <p className="text-sm font-semibold text-slate-500">{label}</p>
                <p className="mt-4 text-3xl font-semibold text-slate-950">{value}</p>
              </div>
            ))}
          </section>

          <section className="grid gap-6 xl:grid-cols-[1.05fr_0.95fr]">
            <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
              <h2 className="text-xl font-semibold text-slate-900">Service Cards</h2>
              <div className="mt-6 grid gap-4 md:grid-cols-2">
                {(health.services || []).map((service: any) => {
                  const Icon = SERVICE_ICONS[service.key] || Activity;
                  const tone = STATUS_TONE[service.status as keyof typeof STATUS_TONE] || STATUS_TONE.degraded;

                  return (
                    <article key={service.key} className="rounded-3xl border border-slate-200 bg-slate-50 p-5">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3">
                          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-slate-700 shadow-sm">
                            <Icon className="h-5 w-5" />
                          </div>
                          <div>
                            <p className="font-semibold text-slate-900">{service.label}</p>
                            <p className="mt-1 text-sm text-slate-500">{service.message}</p>
                          </div>
                        </div>
                        <span className={`rounded-full border px-3 py-1 text-xs font-semibold uppercase tracking-[0.18em] ${tone}`}>
                          {service.status}
                        </span>
                      </div>
                      {Array.isArray(service.details?.checks) && service.details.checks.length ? (
                        <ul className="mt-4 space-y-2 text-sm text-slate-600">
                          {service.details.checks.map((item: string) => (
                            <li key={item}>- {item}</li>
                          ))}
                        </ul>
                      ) : (
                        <div className="mt-4 rounded-2xl border border-slate-200 bg-white p-4 text-sm text-slate-600">
                          <pre className="whitespace-pre-wrap break-words text-xs text-slate-600">
                            {JSON.stringify(service.details || {}, null, 2)}
                          </pre>
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            </div>

            <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
              <h2 className="text-xl font-semibold text-slate-900">Issue Log</h2>
              <div className="mt-6 space-y-3">
                {(health.issueLogs || []).length ? (
                  health.issueLogs.map((log: any) => (
                    <div key={`${log.source}-${log.id}`} className="rounded-2xl border border-slate-200 p-4">
                      <div className="flex items-start gap-3">
                        <div className="mt-0.5 text-amber-600">
                          <AlertTriangle className="h-5 w-5" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="rounded-full bg-slate-100 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-600">
                              {log.source}
                            </span>
                            <span className={`rounded-full border px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.16em] ${STATUS_TONE[log.status as keyof typeof STATUS_TONE] || STATUS_TONE.degraded}`}>
                              {log.status}
                            </span>
                          </div>
                          <p className="mt-3 text-sm font-medium text-slate-900">{log.message}</p>
                          <p className="mt-1 text-xs text-slate-500">
                            {new Date(log.occurredAt).toLocaleString()}
                          </p>
                        </div>
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-6 text-sm text-slate-500">
                    No recent failures were reported by the current monitor.
                  </div>
                )}
              </div>
            </div>
          </section>
        </>
      ) : null}
    </div>
  );
}
