'use client';

import Link from 'next/link';
import { useEffect, useState, useMemo, useCallback } from 'react';
import { useParams } from 'next/navigation';
import { RefreshCw } from 'lucide-react';

import AppShell from '@/components/app/app-shell';
import {
  ErrorState,
  LoadingState,
  StatusPill,
  formatDateTime,
} from '@/components/app/shared';
import { useAuth } from '@/context/AuthContext';
import { leadAPI as api } from '@/services/api';
import { getEntityLabel, hasPermission } from '@/services/access';

const LEAD_STATUSES = [
  'new',
  'contacted',
  'qualified',
  'counselling_scheduled',
  'counselling_done',
  'application_started',
  'documents_pending',
  'application_submitted',
  'offer_received',
  'visa_applied',
  'enrolled',
  'lost',
];

function DetailCard({ title, items }: { title: string; items: Array<{label: string; value: string | undefined}> }) {
  return (
    <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
      <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
        {title}
      </p>
      <div className="mt-4 grid gap-4 md:grid-cols-2">
        {items.map((item) => (
          <div key={item.label} className="rounded-2xl bg-slate-50 p-4">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
              {item.label}
            </p>
            <p className="mt-2 text-sm font-semibold text-slate-900">
              {item.value || 'Not set'}
            </p>
          </div>
        ))}
      </div>
    </section>
  );
}

const normalizeId = (value: any): string => String(value?._id || value?.id || value || '');

export default function LeadDetailPage() {
  const params = useParams();
  const { user } = useAuth();
  const leadId = params?.id as string;

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [lead, setLead] = useState<any>(null);
  const [assignments, setAssignments] = useState<any[]>([]);

  const canAssign = hasPermission(user, 'leads', 'assign');
  const entityLabel = getEntityLabel(lead, 'Client');

  const loadLead = useCallback(async () => {
    if (!leadId) return;
    setLoading(true);
    setError('');
    try {
      const response = await api.getLead(leadId);
      const data = response.data?.data || {};
      setLead(data.lead || null);
      setAssignments(data.assignments || []);
    } catch (requestError: any) {
      setError(
        requestError?.response?.data?.message ||
        (requestError as Error)?.message ||
        'Failed to load the lead.'
      );
    } finally {
      setLoading(false);
    }
  }, [leadId]);

  useEffect(() => {
    loadLead();
  }, [leadId, loadLead]);

const runAction = async (callback: () => Promise<void>, fallbackMessage: string) => {
    try {
      await callback();
      await loadLead();
    } catch (requestError: any) {
      setError(
        requestError?.response?.data?.message ||
        (requestError as Error)?.message ||
        fallbackMessage
      );
    }
  };

  const handleRefresh = () => loadLead();

  const leadDetails = [
    { label: 'Status', value: lead?.status },
    { label: 'Source', value: lead?.source },
    { label: 'Score', value: String(lead?.leadScore ?? lead?.score ?? 0) },
    { label: 'Created', value: formatDateTime(lead?.createdAt) },
    { label: 'Branch', value: lead?.branchName || lead?.branchId?.name },
    { label: 'Assignee', value: lead?.assignedCounsellor?.name },
  ];

  return (
    <AppShell
      title={lead ? `${entityLabel} Profile` : 'Lead Detail'}
      description="Lead pipeline profile and activity timeline."
      actions={
        <>
          <Link
            href="/tenant/leads"
            className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
          >
            Back to leads
          </Link>
          <button
            className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 flex items-center gap-2"
            onClick={handleRefresh}
            type="button"
          >
            Refresh
            <RefreshCw className="size-4" />
          </button>
        </>
      }
    >
      {loading ? (
        <LoadingState label="Loading lead details..." />
      ) : error ? (
        <ErrorState message={error} onRetry={loadLead} />
      ) : lead ? (
        <div className="space-y-6">
          <DetailCard title="Lead Profile" items={leadDetails} />
          <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500 mb-4">
              Status
            </p>
            <StatusPill tone={lead.status}>{lead.status}</StatusPill>
            {assignments.length > 0 && (
              <div className="mt-4">
                <p className="text-sm font-semibold text-slate-900 mb-2">Assignments</p>
                <div className="flex flex-wrap gap-2">
                  {assignments.map((assignment) => (
                    <span
                      key={assignment.userId}
                      className="rounded-full bg-slate-100 px-3 py-1 text-xs text-slate-700"
                    >
                      {assignment.userName}
                      {assignment.isPrimary && ' (Primary)'}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </section>
        </div>
      ) : (
        <div className="rounded-3xl border border-dashed border-slate-200 bg-slate-50 p-12 text-center">
          <p className="text-sm text-slate-500">Lead not found</p>
        </div>
      )}
    </AppShell>
  );
}
