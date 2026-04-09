'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { RefreshCw, Sparkles } from 'lucide-react';
import AppShell from '@/components/app/app-shell';
import PipelineBoard from '@/components/product/PipelineBoard';
import DashboardCards from '@/components/product/DashboardCards';
import { ErrorState, LoadingState } from '@/components/app/shared.js';
import { leadAPI } from '@/services/api';
import {
  getSelectedBranchId,
  WORKSPACE_BRANCH_EVENT,
} from '@/services/workspace';

export default function PipelinePage() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [pipeline, setPipeline] = useState<any>({});
  const [stages, setStages] = useState<any[]>([]);
  const [updatingLeadId, setUpdatingLeadId] = useState('');
  const [selectedBranchId, setSelectedBranchId] = useState('');

  const loadPipeline = useCallback(async (branchId = selectedBranchId) => {
    setLoading(true);
    setError('');

    try {
      const response = await leadAPI.getPipeline(branchId ? { branchId } : {});
      setPipeline(response.data?.data?.pipeline || {});
      setStages(response.data?.data?.stages || []);
    } catch (requestError: any) {
      setError(
        requestError?.response?.data?.message ||
          requestError?.message ||
          'Failed to load the lead pipeline.'
      );
    } finally {
      setLoading(false);
    }
  }, [selectedBranchId]);

  useEffect(() => {
    const initialBranchId = getSelectedBranchId();
    setSelectedBranchId(initialBranchId);
    loadPipeline(initialBranchId);

    const handleBranchChange = (event: any) => {
      const branchId = event?.detail?.branchId || '';
      setSelectedBranchId(branchId);
      loadPipeline(branchId);
    };

    window.addEventListener(WORKSPACE_BRANCH_EVENT, handleBranchChange);
    return () => {
      window.removeEventListener(WORKSPACE_BRANCH_EVENT, handleBranchChange);
    };
  }, [loadPipeline]);

  const totalLeads = useMemo(
    () =>
      Object.values(pipeline).reduce(
        (count: number, stage: any) => count + (stage?.count || 0),
        0
      ),
    [pipeline]
  );

  const multiAssignedCount = useMemo(
    () =>
      Object.values(pipeline).reduce((count: number, stage: any) => {
        return (
          count +
          (stage?.leads || []).filter((lead: any) => (lead?.assigneeIds || []).length > 1).length
        );
      }, 0),
    [pipeline]
  );

  const boardStages = useMemo(
    () =>
      stages.map((stage) => ({
        id: stage.key,
        label: stage.label,
        description: `${pipeline?.[stage.key]?.count || 0} records in stage`,
        color: stage.color || '#113a63',
      })),
    [pipeline, stages]
  );

  const itemsByStage = useMemo(() => {
    const nextItems: Record<string, any[]> = {};

    stages.forEach((stage) => {
      nextItems[stage.key] = (pipeline?.[stage.key]?.leads || []).map((lead: any) => ({
        id: String(lead._id),
        title:
          lead?.fullName ||
          `${lead?.firstName || ''} ${lead?.lastName || ''}`.trim() ||
          'Unnamed lead',
        subtitle: lead?.email || lead?.phone || 'No contact info',
        contact: lead?.phone || lead?.email || 'No contact info',
        owner:
          lead?.assignedCounsellor?.name ||
          lead?.primaryAssigneeId?.name ||
          'Unassigned owner',
        assignees: Array.from(
          new Set(
            [
              lead?.assignedCounsellor?.name,
              lead?.primaryAssigneeId?.name,
              ...(lead?.assigneeIds || []).map((assignee: any) => assignee?.name || assignee),
            ].filter(Boolean)
          )
        ),
        score: Number(lead?.leadScore || 0),
        nextAction: lead?.nextFollowUp
          ? `Next follow-up ${new Date(lead.nextFollowUp).toLocaleDateString()}`
          : 'Next follow-up not scheduled',
        history: lead?.stageHistory?.length
          ? `${lead.stageHistory.length} stage updates tracked`
          : `Last touched ${new Date(lead?.updatedAt || lead?.createdAt || Date.now()).toLocaleDateString()}`,
        href: `/tenant/leads/${lead._id}`,
        tone: stage.key,
        tags: [
          lead?.leadCategory,
          lead?.source,
          lead?.branchName || lead?.branchId?.name,
        ].filter(Boolean),
      }));
    });

    return nextItems;
  }, [pipeline, stages]);

  const handleMove = async ({
    itemId,
    destinationStageId,
  }: {
    itemId: string;
    sourceStageId: string;
    destinationStageId: string;
    destinationIndex: number;
  }) => {
    setUpdatingLeadId(itemId);

    try {
      await leadAPI.updateStatus(itemId, destinationStageId);
      await loadPipeline(selectedBranchId);
    } catch (requestError: any) {
      setError(
        requestError?.response?.data?.message ||
          requestError?.message ||
          'Failed to move the lead to the new stage.'
      );
    } finally {
      setUpdatingLeadId('');
    }
  };

  return (
    <AppShell
      title="Lead Pipeline"
      description="A premium multi-stage funnel with drag and drop progression, branch-aware visibility, multi-assignee context, and stage history awareness."
      actions={
        <>
          <button
            className="inline-flex items-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
            onClick={() => loadPipeline(selectedBranchId)}
            type="button"
          >
            <RefreshCw className="h-4 w-4" />
            Refresh board
          </button>
          <Link
            className="inline-flex items-center gap-2 rounded-2xl bg-slate-900 px-4 py-3 text-sm font-semibold text-white transition hover:bg-slate-800"
            href="/tenant/leads/create"
          >
            <Sparkles className="h-4 w-4" />
            Create lead
          </Link>
        </>
      }
    >
      {loading ? <LoadingState label="Loading production pipeline..." /> : null}
      {!loading && error ? <ErrorState message={error} onRetry={() => loadPipeline(selectedBranchId)} /> : null}

      {!loading && !error ? (
        <div className="space-y-6">
          <DashboardCards
            items={[
              {
                label: 'Visible leads',
                value: totalLeads.toLocaleString(),
                helper: selectedBranchId ? 'Filtered to the active branch scope' : 'Across the accessible tenant workspace',
                icon: Sparkles,
                tone: 'slate',
              },
              {
                label: 'Pipeline stages',
                value: stages.length.toLocaleString(),
                helper: 'Lead to visa progression lanes',
                icon: RefreshCw,
                tone: 'sky',
              },
              {
                label: 'Multi-assignee',
                value: multiAssignedCount.toLocaleString(),
                helper: 'Records with more than one owner or collaborator',
                icon: Sparkles,
                tone: 'amber',
              },
              {
                label: 'Branch scope',
                value: selectedBranchId ? 'Branch' : 'Tenant',
                helper: selectedBranchId || 'All accessible branches',
                icon: RefreshCw,
                tone: 'indigo',
              },
            ]}
          />

          <section className="rounded-[1.9rem] border border-slate-200/90 bg-white/95 p-6 shadow-[0_24px_80px_rgba(15,23,42,0.08)]">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <p className="text-[0.68rem] font-semibold uppercase tracking-[0.22em] text-sky-700">
                  Funnel system
                </p>
                <h2 className="mt-2 text-xl font-semibold text-slate-950">
                  Drag leads from inquiry to success
                </h2>
                <p className="mt-2 text-sm leading-6 text-slate-500">
                  Move cards between stages to update the live backend status while preserving tenant isolation and role-based visibility.
                </p>
              </div>
              <div className="rounded-full bg-slate-50 px-3 py-2 text-sm font-semibold text-slate-700">
                {totalLeads} records in motion
              </div>
            </div>

            <div className="mt-6">
              <PipelineBoard
                stages={boardStages}
                itemsByStage={itemsByStage}
                onMove={handleMove}
                loadingCardId={updatingLeadId}
              />
            </div>
          </section>
        </div>
      ) : null}
    </AppShell>
  );
}
