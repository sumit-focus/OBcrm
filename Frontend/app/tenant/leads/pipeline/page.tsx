'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { leadAPI } from '@/services/api';
import {
  WORKSPACE_BRANCH_EVENT,
  getSelectedBranchId,
} from '@/services/workspace';

type LeadItem = {
  _id?: string;
  id?: string;
  name?: string;
  fullName?: string;
  email?: string;
  phone?: string;
  mobile?: string;
  stage?: string | number;
  pipelineStage?: string;
  status?: string;
  stageKey?: string;
};

type PipelineStage = {
  key: string;
  label: string;
};

type LeadPipelineBoardProps = {
  leads: LeadItem[];
  stages: PipelineStage[];
  onMoveLead?: (leadId: string, nextStage: string) => Promise<void> | void;
};

const DEFAULT_STAGES: PipelineStage[] = [
  { key: 'new', label: 'New' },
  { key: 'contacted', label: 'Contacted' },
  { key: 'qualified', label: 'Qualified' },
  { key: 'counselling_scheduled', label: 'Counselling Scheduled' },
  { key: 'counselling_done', label: 'Counselling Done' },
  { key: 'application_started', label: 'Application Started' },
  { key: 'documents_pending', label: 'Documents Pending' },
  { key: 'application_submitted', label: 'Application Submitted' },
  { key: 'offer_received', label: 'Offer Received' },
  { key: 'visa_applied', label: 'Visa Applied' },
  { key: 'enrolled', label: 'Enrolled' },
  { key: 'lost', label: 'Lost' },
];

const normalizeStage = (value?: string) =>
  String(value || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '_')
    .replace(/-/g, '_');

const getLeadStageKey = (lead: LeadItem) =>
  normalizeStage(
    lead.pipelineStage ||
      lead.status ||
      (typeof lead.stageKey === 'string' ? lead.stageKey : '') ||
      (typeof lead.stage === 'string' ? lead.stage : '') ||
      'new'
  );

function LeadPipelineBoard({
  leads,
  stages,
  onMoveLead,
}: LeadPipelineBoardProps) {
  const [movingLeadId, setMovingLeadId] = useState<string | null>(null);
  const [optimisticStageMap, setOptimisticStageMap] = useState<Record<string, string>>({});

  const grouped = useMemo(() => {
    const map: Record<string, LeadItem[]> = {};

    stages.forEach((stage) => {
      map[stage.key] = [];
    });

    leads.forEach((lead) => {
      const leadId = String(lead._id || lead.id || '');
      const currentStage = optimisticStageMap[leadId] || getLeadStageKey(lead);

      const matchedStage = stages.find(
        (stage) => normalizeStage(stage.key) === currentStage
      );

      if (matchedStage) {
        map[matchedStage.key].push(lead);
      } else if (stages[0]) {
        map[stages[0].key].push(lead);
      }
    });

    return map;
  }, [leads, stages, optimisticStageMap]);

  const handleMoveLead = async (leadId: string, nextStage: string) => {
    try {
      setMovingLeadId(leadId);
      setOptimisticStageMap((current) => ({
        ...current,
        [leadId]: normalizeStage(nextStage),
      }));

      await onMoveLead?.(leadId, nextStage);
    } catch (error) {
      setOptimisticStageMap((current) => {
        const next = { ...current };
        delete next[leadId];
        return next;
      });
      console.error('Failed to move lead', error);
    } finally {
      setMovingLeadId(null);
    }
  };

  return (
    <div className="overflow-x-auto">
      <div className="flex min-w-max gap-4 pb-4">
        {stages.map((stage, stageIndex) => (
          <div
            key={stage.key}
            className="w-[300px] shrink-0 rounded-3xl border border-slate-200 bg-white p-4 shadow-sm"
          >
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">{stage.label}</h3>
                <p className="text-xs text-slate-500">
                  {grouped[stage.key]?.length || 0} lead(s)
                </p>
              </div>
              <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700">
                {stageIndex + 1}
              </span>
            </div>

            <div className="space-y-3">
              {(grouped[stage.key] || []).length ? (
                grouped[stage.key].map((lead) => {
                  const leadId = String(lead._id || lead.id || '');
                  const nextStage = stages[stageIndex + 1]?.key;
                  const isMoving = movingLeadId === leadId;

                  return (
                    <div
                      key={leadId}
                      className="rounded-2xl border border-slate-100 bg-slate-50 p-4"
                    >
                      <p className="text-sm font-semibold text-slate-900">
                        {lead.fullName || lead.name || 'Unnamed Lead'}
                      </p>

                      <p className="mt-1 text-xs text-slate-500">
                        {lead.email || lead.phone || lead.mobile || 'No contact'}
                      </p>

                      <div className="mt-3">
                        <span className="rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-600">
                          {String(
                            optimisticStageMap[leadId] || getLeadStageKey(lead) || 'new'
                          ).replace(/_/g, ' ')}
                        </span>
                      </div>

                      <div className="mt-4 flex items-center gap-2">
                        <Link
                          href={`/tenant/leads/${leadId}`}
                          className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700"
                        >
                          View
                        </Link>

                        {nextStage ? (
                          <button
                            type="button"
                            disabled={isMoving}
                            onClick={() => handleMoveLead(leadId, nextStage)}
                            className="rounded-xl bg-slate-950 px-3 py-2 text-xs font-semibold text-white disabled:cursor-not-allowed disabled:opacity-60"
                          >
                            {isMoving
                              ? 'Moving...'
                              : `Move to ${stages[stageIndex + 1].label}`}
                          </button>
                        ) : (
                          <span className="rounded-xl bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700">
                            Final stage
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })
              ) : (
                <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50 px-4 py-8 text-center text-sm text-slate-400">
                  No leads in this stage
                </div>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function TenantLeadPipelinePage() {
  const [selectedBranchId, setSelectedBranchId] = useState('');
  const [leads, setLeads] = useState<LeadItem[]>([]);
  const [stages, setStages] = useState<PipelineStage[]>(DEFAULT_STAGES);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    setSelectedBranchId(getSelectedBranchId());

    const handleBranchChange = (event: Event) => {
      const nextEvent = event as CustomEvent<{ branchId?: string }>;
      setSelectedBranchId(nextEvent?.detail?.branchId || getSelectedBranchId());
    };

    window.addEventListener(WORKSPACE_BRANCH_EVENT, handleBranchChange);
    return () => {
      window.removeEventListener(WORKSPACE_BRANCH_EVENT, handleBranchChange);
    };
  }, []);

  const loadLeads = useCallback(async () => {
    try {
      setLoading(true);
      setError('');

      const branchParams = selectedBranchId ? { branchId: selectedBranchId } : {};
      const response = await leadAPI.getPipeline(branchParams);
      const data = response?.data?.data || {};
      const pipelineData = data.pipeline || {};
      const backendStages = Array.isArray(data.stages) ? data.stages : [];

      if (backendStages.length) {
        setStages(
          backendStages.map((stage: any) => ({
            key: normalizeStage(stage.key || stage.name),
            label: stage.name || stage.label || stage.key || 'Stage',
          }))
        );
      } else {
        setStages(DEFAULT_STAGES);
      }

      const allLeads = Object.values(pipelineData).flatMap((entry: any) =>
        Array.isArray(entry?.leads) ? entry.leads : []
      );

      const normalizedLeads = allLeads.map((lead: any) => ({
        ...lead,
        stageKey: lead.pipelineStage || lead.status || 'new',
      }));

      setLeads(normalizedLeads);
    } catch (requestError) {
      console.error('Failed to load pipeline', requestError);
      setError('Failed to load pipeline data.');
      setLeads([]);
      setStages(DEFAULT_STAGES);
    } finally {
      setLoading(false);
    }
  }, [selectedBranchId]);

  useEffect(() => {
    void loadLeads();
  }, [loadLeads]);

  const handleMoveLead = useCallback(
    async (leadId: string, nextStage: string) => {
      const normalizedNextStage = normalizeStage(nextStage);

      const previousLeads = leads;

      const updatedLeads = leads.map((lead) => {
        const currentLeadId = String(lead._id || lead.id || '');
        if (currentLeadId !== leadId) return lead;

        return {
          ...lead,
          pipelineStage: normalizedNextStage,
          status: normalizedNextStage,
          stageKey: normalizedNextStage,
        };
      });

      setLeads(updatedLeads);

      try {
        await leadAPI.updateLead(leadId, {
          pipelineStage: normalizedNextStage,
          status: normalizedNextStage,
        });

        await loadLeads();

        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('dashboard:refresh'));
        }
      } catch (requestError) {
        console.error('Failed to update lead stage', requestError);
        setLeads(previousLeads);
        throw requestError;
      }
    },
    [leads, loadLeads]
  );

  return (
    <div className="min-h-screen space-y-6 bg-slate-50 p-4 sm:p-6 lg:p-8">
      <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">
              Lead Funnel
            </p>
            <h1 className="mt-2 text-2xl font-semibold tracking-tight text-slate-950">
              Lead Pipeline
            </h1>
            <p className="mt-2 text-sm text-slate-500">
              Move leads through the real backend stages and keep the dashboard in sync.
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-medium text-slate-700">
            {selectedBranchId ? `Branch scope: ${selectedBranchId}` : 'Tenant-wide scope'}
          </div>
        </div>
      </div>

      {loading ? (
        <div className="rounded-3xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500 shadow-sm">
          Loading pipeline...
        </div>
      ) : error ? (
        <div className="rounded-3xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-700 shadow-sm">
          {error}
        </div>
      ) : (
        <LeadPipelineBoard
          leads={leads}
          stages={stages}
          onMoveLead={handleMoveLead}
        />
      )}
    </div>
  );
}