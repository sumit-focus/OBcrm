'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import AppShell from '@/components/app/app-shell';
import {
  EmptyState,
  ErrorState,
  LoadingState,
  StatusPill,
  formatDateTime,
} from '@/components/app/shared';
import { leadAPI } from '@/services/api';

export default function LeadsRoute() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [leads, setLeads] = useState<any[]>([]);
  const [search, setSearch] = useState('');

  const loadLeads = useCallback(async (nextSearch = '') => {
    setLoading(true);
    setError('');

    try {
      const response = await leadAPI.getLeads({
        ...(nextSearch ? { search: nextSearch } : {}),
        limit: 100,
      });
      setLeads(response.data?.data?.leads || []);
    } catch (requestError: any) {
      setError(
        requestError?.response?.data?.message ||
        requestError?.message ||
        'Failed to load leads.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadLeads('');
  }, [loadLeads]);

  return (
    <AppShell
      title="Leads"
      description="Review live lead records, confirm their stage and ownership, then open the detail or edit flow without leaving the tenant workspace."
      actions={
        <>
          <button
            className="inline-flex items-center gap-2 rounded-2xl border border-slate-200/60 bg-white/80 backdrop-blur-sm px-5 py-3 text-sm font-semibold text-slate-700 shadow-sm transition-all duration-200 hover:border-slate-300 hover:bg-white hover:shadow-md"
            onClick={() => loadLeads(search)}
            type="button"
          >
            Refresh Data
          </button>
          <Link
            className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-slate-900 to-slate-800 px-5 py-3 text-sm font-semibold text-white shadow-lg transition-all duration-200 hover:from-slate-800 hover:to-slate-700 hover:shadow-xl"
            href="/tenant/leads/create"
          >
            Create Lead
          </Link>
        </>
      }
    >
      <div className="space-y-8">
        <section className="rounded-3xl border border-slate-200/60 bg-white/90 backdrop-blur-sm p-6 shadow-lg">
          <div className="mb-4">
            <h3 className="text-lg font-semibold text-slate-900">Lead Directory</h3>
            <p className="mt-1 text-sm text-slate-600">Search and filter your lead database</p>
          </div>
          <div className="flex flex-col gap-4 md:flex-row">
            <input
              className="flex-1 rounded-2xl border border-slate-200/60 bg-slate-50/50 px-5 py-4 text-base text-slate-900 outline-none transition-all duration-200 focus:border-teal-500 focus:bg-white focus:ring-4 focus:ring-teal-500/10 placeholder:text-slate-400"
              onChange={(event) => setSearch(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  loadLeads(search);
                }
              }}
              placeholder="Search by name, email, phone, branch, or stream..."
              value={search}
            />
            <button
              className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-slate-900 to-slate-800 px-6 py-4 text-base font-semibold text-white shadow-lg transition-all duration-200 hover:from-slate-800 hover:to-slate-700 hover:shadow-xl"
              onClick={() => loadLeads(search)}
              type="button"
            >
              Search Leads
            </button>
          </div>
        </section>

        {loading ? <LoadingState label="Loading lead directory..." /> : null}
        {!loading && error ? <ErrorState message={error} onRetry={() => loadLeads(search)} /> : null}

        {!loading && !error ? (
          <section className="rounded-3xl border border-slate-200/60 bg-white/90 backdrop-blur-sm p-8 shadow-lg">
            {leads.length === 0 ? (
              <EmptyState
                description="Leads created from the intake form will appear here."
                title="No leads found"
              />
            ) : (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h4 className="text-lg font-semibold text-slate-900">Lead Records</h4>
                  <p className="text-sm text-slate-600">{leads.length} leads found</p>
                </div>
                <div className="overflow-hidden rounded-2xl border border-slate-200/60">
                  <table className="w-full">
                    <thead className="bg-slate-50/50">
                      <tr>
                        <th className="px-6 py-4 text-left text-xs font-semibold uppercase tracking-wider text-slate-700">Name</th>
                        <th className="px-6 py-4 text-left text-xs font-semibold uppercase tracking-wider text-slate-700">Contact</th>
                        <th className="px-6 py-4 text-left text-xs font-semibold uppercase tracking-wider text-slate-700">Status</th>
                        <th className="px-6 py-4 text-left text-xs font-semibold uppercase tracking-wider text-slate-700">Branch</th>
                        <th className="px-6 py-4 text-left text-xs font-semibold uppercase tracking-wider text-slate-700">Created</th>
                        <th className="px-6 py-4 text-left text-xs font-semibold uppercase tracking-wider text-slate-700">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200/60">
                      {leads.map((lead) => (
                        <tr key={lead._id} className="hover:bg-slate-50/50 transition-colors">
                          <td className="px-6 py-4">
                            <div>
                              <p className="font-medium text-slate-900">{lead.name || `${lead.firstName || ''} ${lead.lastName || ''}`.trim()}</p>
                              <p className="text-sm text-slate-600">{lead.interestedFor || ''}</p>
                            </div>
                          </td>
                          <td className="px-6 py-4">
                            <div className="space-y-1">
                              <p className="text-sm text-slate-900">{lead.email || '-'}</p>
                              <p className="text-sm text-slate-600">{lead.mobile || lead.phone || '-'}</p>
                            </div>
                          </td>
                          <td className="px-6 py-4">
                            <StatusPill tone={lead.status || 'new'}>
                              {lead.status || 'new'}
                            </StatusPill>
                          </td>
                          <td className="px-6 py-4 text-sm text-slate-600">
                            {lead.branchName || lead.branchId || '-'}
                          </td>
                          <td className="px-6 py-4 text-sm text-slate-600">
                            {formatDateTime(lead.createdAt)}
                          </td>
                          <td className="px-6 py-4">
                            <div className="flex items-center gap-2">
                              <Link
                                className="inline-flex items-center gap-1 rounded-xl bg-slate-100 px-3 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-200"
                                href={`/tenant/leads/${lead._id}`}
                              >
                                View
                              </Link>
                              <Link
                                className="inline-flex items-center gap-1 rounded-xl bg-slate-900 px-3 py-2 text-xs font-medium text-white transition hover:bg-slate-800"
                                href={`/tenant/leads/${lead._id}/edit`}
                              >
                                Edit
                              </Link>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </section>
        ) : null}
      </div>
    </AppShell>
  );
}
