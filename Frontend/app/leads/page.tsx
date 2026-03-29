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
            className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
            onClick={() => loadLeads(search)}
            type="button"
          >
            Refresh
          </button>
          <Link
            className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-800"
            href="/tenant/leads/create"
          >
            Create lead
          </Link>
        </>
      }
    >
      <div className="space-y-6">
        <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex flex-col gap-3 md:flex-row">
            <input
              className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-900 outline-none transition focus:border-teal-500 focus:bg-white"
              onChange={(event) => setSearch(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  loadLeads(search);
                }
              }}
              placeholder="Search by name, email, phone, branch, or stream"
              value={search}
            />
            <button
              className="rounded-2xl bg-slate-900 px-4 py-3 text-sm font-semibold text-white transition hover:bg-slate-800"
              onClick={() => loadLeads(search)}
              type="button"
            >
              Search
            </button>
          </div>
        </section>

        {loading ? <LoadingState label="Loading lead directory..." /> : null}
        {!loading && error ? <ErrorState message={error} onRetry={() => loadLeads(search)} /> : null}

        {!loading && !error ? (
          <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
            {leads.length === 0 ? (
              <EmptyState
                description="Leads created from the intake form will appear here."
                title="No leads found"
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[1100px] text-left">
                  <thead className="border-b border-slate-200 text-xs uppercase tracking-[0.2em] text-slate-500">
                    <tr>
                      <th className="pb-3">Lead</th>
                      <th className="pb-3">Contact</th>
                      <th className="pb-3">Stage</th>
                      <th className="pb-3">Assignee</th>
                      <th className="pb-3">Branch</th>
                      <th className="pb-3">Created</th>
                      <th className="pb-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {leads.map((lead) => (
                      <tr key={lead._id}>
                        <td className="py-4">
                          <div className="font-semibold text-slate-900">
                            {lead.fullName || lead.name || `${lead.firstName || ''} ${lead.lastName || ''}`.trim()}
                          </div>
                          <div className="text-sm text-slate-500">
                            Score {lead.leadScore || 0} • {lead.stream || 'No stream'}
                          </div>
                        </td>
                        <td className="py-4 text-sm text-slate-600">
                          <div>{lead.mobile || lead.phone || 'No phone'}</div>
                          <div>{lead.email || 'No email'}</div>
                        </td>
                        <td className="py-4">
                          <StatusPill tone={lead.status}>{lead.status}</StatusPill>
                        </td>
                        <td className="py-4 text-sm text-slate-600">
                          {lead.assignedCounsellor?.name || 'Unassigned'}
                        </td>
                        <td className="py-4 text-sm text-slate-600">
                          {lead.branchName || lead.branchId?.name || 'Unassigned'}
                        </td>
                        <td className="py-4 text-sm text-slate-600">
                          {formatDateTime(lead.createdAt)}
                        </td>
                        <td className="py-4">
                          <div className="flex justify-end gap-2">
                            <Link
                              className="rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
                              href={`/tenant/leads/${lead._id}`}
                            >
                              View
                            </Link>
                            <Link
                              className="rounded-xl bg-slate-900 px-3 py-2 text-sm font-semibold text-white transition hover:bg-slate-800"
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
            )}
          </section>
        ) : null}
      </div>
    </AppShell>
  );
}
