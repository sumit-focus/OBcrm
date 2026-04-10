'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import AppShell from '@/components/app/app-shell';
import {
  FilterToolbar,
} from '@/components/app/design-system';
import FollowUpPanel from '@/components/product/FollowUpPanel';
import {
  EmptyState,
  ErrorState,
  LoadingState,
  MetricCard,
} from '@/components/app/shared.js';
import { CompleteFollowUpModal } from '@/components/leads/follow-up-modals';
import {
  TenantWorkspaceFallback,
  useTenantWorkspaceAccess,
} from '@/components/tenant/TenantWorkspaceGate';
import { leadAPI } from '@/services/api';
import { hasPermission } from '@/services/access';
import { useLeadStore } from '@/src/stores/AppDataStore';
import { CalendarCheck2, Clock3, RefreshCw, UserRoundCheck } from 'lucide-react';

export default function FollowUpsPage() {
  const {
    user,
    hasTenantWorkspace,
    isLoading: workspaceAccessLoading,
  } = useTenantWorkspaceAccess();
  const [actionError, setActionError] = useState('');
  const [leadStageOptions, setLeadStageOptions] = useState([]);
  const [filters, setFilters] = useState({
    search: '',
    status: '',
  });
  const [selectedItem, setSelectedItem] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [runningReminderSweep, setRunningReminderSweep] = useState(false);
  const {
    followUps,
    followUpSummary: summary,
    loadingFollowUps,
    error: storeError,
    loadFollowUps,
  } = useLeadStore();

  const canTriggerReminderSweep = hasPermission(user, 'followups', 'manage');

  const loadPage = useCallback(async () => {
    try {
      setActionError('');
      const [followUpResponse, workflowResponse] = await Promise.all([
        loadFollowUps({
          ...(filters.search ? { search: filters.search } : {}),
          ...(filters.status ? { status: filters.status } : {}),
          limit: 100,
        }),
        leadAPI.getWorkflows(),
      ]);

      setLeadStageOptions(workflowResponse?.data?.data?.leadStages || []);
      return followUpResponse;
    } catch (requestError) {
      setActionError(
        requestError?.response?.data?.message ||
          requestError?.message ||
          'Failed to load follow-up data.'
      );
    }
  }, [filters.search, filters.status, loadFollowUps]);

  const error = actionError || storeError;

  useEffect(() => {
    if (!workspaceAccessLoading && hasTenantWorkspace && user?.role) {
      loadPage();
    }
  }, [hasTenantWorkspace, loadPage, user?.role, workspaceAccessLoading]);

  const summaryCards = useMemo(
    () => [
      {
        label: 'Pending',
        value: summary?.counts?.pending || 0,
        helper: 'Open follow-up tasks',
        icon: Clock3,
        accent: 'bg-amber-500',
      },
      {
        label: 'Overdue',
        value: summary?.counts?.overdue || 0,
        helper: 'Require immediate action',
        icon: CalendarCheck2,
        accent: 'bg-rose-500',
      },
      {
        label: 'Due Today',
        value: summary?.counts?.dueToday || 0,
        helper: 'Scheduled for today',
        icon: UserRoundCheck,
        accent: 'bg-sky-500',
      },
    ],
    [summary]
  );
  const showTenantWorkspaceFallback =
    !workspaceAccessLoading && !hasTenantWorkspace;

  const handleCompleteFollowUp = async (form) => {
    if (!selectedItem) {
      return;
    }

    setSubmitting(true);
    setActionError('');

    try {
      await leadAPI.completeFollowUp(selectedItem.leadId, selectedItem._id, form);
      setSelectedItem(null);
      await loadPage();
    } catch (requestError) {
      setActionError(
        requestError?.response?.data?.message ||
          requestError?.message ||
          'Failed to complete the follow-up.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleTriggerReminderSweep = async () => {
    setRunningReminderSweep(true);
    setActionError('');

    try {
      await leadAPI.triggerReminderSweep();
      await loadPage();
    } catch (requestError) {
      setActionError(
        requestError?.response?.data?.message ||
          requestError?.message ||
          'Failed to trigger the reminder sweep.'
      );
    } finally {
      setRunningReminderSweep(false);
    }
  };

  if (workspaceAccessLoading) {
    return <LoadingState label="Preparing workspace access..." />;
  }

  if (showTenantWorkspaceFallback) {
    return <TenantWorkspaceFallback />;
  }

  return (
    <AppShell
      title="Follow-ups"
      description="Monitor upcoming, due-today, overdue, and completed counselling tasks, then complete them with the mandatory outcome workflow."
      actions={
        <>
          <Link href="/tenant/settings/followup-rules" className="ds-button-secondary">
            Follow-up rules
          </Link>
          <Link href="/tenant/workflow-engine" className="ds-button-secondary">
            Workflow engine
          </Link>
          {canTriggerReminderSweep ? (
            <button
              type="button"
              onClick={handleTriggerReminderSweep}
              disabled={runningReminderSweep}
              className="ds-button-secondary"
            >
              {runningReminderSweep ? 'Running reminders...' : 'Run reminder sweep'}
            </button>
          ) : null}
          <button
            type="button"
            onClick={loadPage}
            className="ds-button-primary"
          >
            Refresh
          </button>
        </>
      }
    >
      <div className="space-y-6">
        <div className="grid gap-4 xl:grid-cols-3">
          {summaryCards.map((card) => (
            <MetricCard
              key={card.label}
              label={card.label}
              value={card.value}
              helper={card.helper}
              icon={card.icon}
              accent={card.accent}
            />
          ))}
        </div>

        <FilterToolbar>
          <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_220px_auto]">
            <input
              className="ds-field"
              placeholder="Search lead, email, phone, counsellor, or branch"
              value={filters.search}
              onChange={(event) =>
                setFilters((current) => ({ ...current, search: event.target.value }))
              }
            />
            <select
              className="ds-field"
              value={filters.status}
              onChange={(event) =>
                setFilters((current) => ({ ...current, status: event.target.value }))
              }
            >
              <option value="">All statuses</option>
              <option value="pending">Pending</option>
              <option value="overdue">Overdue</option>
              <option value="completed">Completed</option>
            </select>
            <button
              type="button"
              onClick={loadPage}
              className="ds-button-secondary"
            >
              <RefreshCw className="h-4 w-4" />
              Apply
            </button>
          </div>
        </FilterToolbar>

        {loadingFollowUps ? <LoadingState label="Loading follow-up queue..." /> : null}
        {!loadingFollowUps ? (
          <>
          {error ? <ErrorState message={error} onRetry={loadPage} /> : null}
          {followUps?.length === 0 ? (
            <EmptyState
              title="No follow-ups found"
              description="Try adjusting your filters or schedule the next follow-up from a lead detail page."
            />
          ) : (
            <FollowUpPanel
              items={followUps}
              onComplete={(item) => setSelectedItem(item)}
            />
          )}
          </>
        ) : null}
      </div>

      <CompleteFollowUpModal
        open={Boolean(selectedItem)}
        followUp={selectedItem}
        leadName={selectedItem?.leadName}
        counsellorName={user?.name}
        leadStageOptions={leadStageOptions}
        onClose={() => setSelectedItem(null)}
        onSubmit={handleCompleteFollowUp}
        submitting={submitting}
      />
    </AppShell>
  );
}
