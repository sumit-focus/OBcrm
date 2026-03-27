'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import AppShell from '@/components/app/app-shell';
import { FilterToolbar, InlineStats, SectionCard, SectionHeader } from '@/components/app/design-system';
import { ErrorState, LoadingState, StatusPill } from '@/components/app/shared';
import { organizationAPI } from '@/services/api';

const WORKING_DAY_OPTIONS = [
  { label: 'Sun', value: 0 },
  { label: 'Mon', value: 1 },
  { label: 'Tue', value: 2 },
  { label: 'Wed', value: 3 },
  { label: 'Thu', value: 4 },
  { label: 'Fri', value: 5 },
  { label: 'Sat', value: 6 },
];

const emptyForm = {
  branchId: '',
  workingDays: [1, 2, 3, 4, 5],
  startHour: '10:00',
  endHour: '18:00',
  slotInterval: 30,
  timezone: 'Asia/Kathmandu',
  reminderLeadMinutes: 60,
  reminderFrequencyMinutes: 180,
  escalationAfterMinutes: 1440,
  escalationRoleKeys: 'admin, manager',
  mandatoryNextFollowUp: true,
  allowBranchOverrides: false,
};

export default function FollowUpRulesPage() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [branches, setBranches] = useState<any[]>([]);
  const [tenantRules, setTenantRules] = useState<any>(null);
  const [branchRules, setBranchRules] = useState<any>(null);
  const [form, setForm] = useState<any>(emptyForm);

  const loadRules = useCallback(async (branchId = '') => {
    setLoading(true);
    setError('');
    try {
      const response = await organizationAPI.getFollowUpRules(branchId ? { branchId } : undefined);
      const data = response.data?.data || {};
      const nextTenantRules = data.tenantRules || null;
      const nextBranchRules = data.branchRules || null;
      const activeRules = nextBranchRules || nextTenantRules || null;

      setTenantRules(nextTenantRules);
      setBranchRules(nextBranchRules);
      setBranches(Array.isArray(data.branches) ? data.branches : []);
      setForm({
        branchId: branchId || '',
        workingDays: Array.isArray(activeRules?.workingDays) && activeRules.workingDays.length
          ? activeRules.workingDays
          : emptyForm.workingDays,
        startHour: activeRules?.startHour || emptyForm.startHour,
        endHour: activeRules?.endHour || emptyForm.endHour,
        slotInterval: activeRules?.slotInterval || emptyForm.slotInterval,
        timezone: activeRules?.timezone || emptyForm.timezone,
        reminderLeadMinutes: activeRules?.reminderLeadMinutes || emptyForm.reminderLeadMinutes,
        reminderFrequencyMinutes:
          activeRules?.reminderFrequencyMinutes || emptyForm.reminderFrequencyMinutes,
        escalationAfterMinutes:
          activeRules?.escalationAfterMinutes || emptyForm.escalationAfterMinutes,
        escalationRoleKeys: Array.isArray(activeRules?.escalationRoleKeys)
          ? activeRules.escalationRoleKeys.join(', ')
          : emptyForm.escalationRoleKeys,
        mandatoryNextFollowUp: activeRules?.mandatoryNextFollowUp !== false,
        allowBranchOverrides: activeRules?.allowBranchOverrides === true,
      });
    } catch (requestError: any) {
      setError(
        requestError?.response?.data?.message ||
          requestError?.message ||
          'Failed to load follow-up rules.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadRules();
  }, [loadRules]);

  const stats = useMemo(
    () => [
      {
        label: 'Tenant Working Days',
        value: `${tenantRules?.workingDays?.length || 0}`,
        helper: 'Active base workweek days',
      },
      {
        label: 'Slot Interval',
        value: `${form.slotInterval} min`,
        helper: 'Rounded next follow-up scheduling slot',
      },
      {
        label: 'Reminder Lead',
        value: `${form.reminderLeadMinutes} min`,
        helper: 'Pre-due reminder trigger',
      },
      {
        label: 'Escalation',
        value: `${form.escalationAfterMinutes} min`,
        helper: 'Overdue escalation threshold',
      },
    ],
    [form.escalationAfterMinutes, form.reminderLeadMinutes, form.slotInterval, tenantRules?.workingDays?.length]
  );

  const handleSave = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      await organizationAPI.updateFollowUpRules({
        ...form,
        branchId: form.branchId || null,
        escalationRoleKeys: String(form.escalationRoleKeys || '')
          .split(',')
          .map((item) => item.trim())
          .filter(Boolean),
      });
      await loadRules(form.branchId);
    } catch (requestError: any) {
      setError(
        requestError?.response?.data?.message ||
          requestError?.message ||
          'Failed to save follow-up rules.'
      );
    } finally {
      setSaving(false);
    }
  };

  const toggleDay = (dayValue: number) => {
    setForm((current: any) => ({
      ...current,
      workingDays: current.workingDays.includes(dayValue)
        ? current.workingDays.filter((value: number) => value !== dayValue)
        : [...current.workingDays, dayValue].sort((left: number, right: number) => left - right),
    }));
  };

  return (
    <AppShell
      title="Follow-up Rules"
      description="Configure the tenant-safe working window, reminder cadence, branch overrides, and mandatory next-step policy that powers automatic lead follow-up loops."
      actions={
        <>
          <Link href="/tenant/follow-ups" className="ds-button-secondary">
            Open follow-up queue
          </Link>
          <Link href="/tenant/workflow-engine" className="ds-button-primary">
            Workflow engine
          </Link>
        </>
      }
    >
      {loading ? <LoadingState label="Loading follow-up rules..." /> : null}
      {!loading && error ? <ErrorState message={error} onRetry={() => loadRules(form.branchId)} /> : null}

      {!loading && !error ? (
        <div className="space-y-6">
          <SectionCard tone="muted">
            <SectionHeader
              eyebrow="Automation Policy"
              title="Automatic next follow-up guardrails"
              description="The lead cycle remains active until conversion, cold close, rejection, or an explicit authorized stop. These rules define the valid next slots and the reminder-escalation cadence."
            />
            <InlineStats className="mt-6" items={stats} />
          </SectionCard>

          <FilterToolbar>
            <div className="grid gap-3 md:grid-cols-[260px_auto]">
              <select
                className="ds-field"
                value={form.branchId}
                onChange={(event) => {
                  const nextBranchId = event.target.value;
                  setForm((current: any) => ({ ...current, branchId: nextBranchId }));
                  loadRules(nextBranchId);
                }}
              >
                <option value="">Tenant default rules</option>
                {branches.map((branch) => (
                  <option key={branch._id} value={branch._id}>
                    {branch.name}
                    {branch.isHeadOffice ? ' (Head Office)' : ''}
                  </option>
                ))}
              </select>
              <div className="flex flex-wrap gap-2">
                <StatusPill tone={form.mandatoryNextFollowUp ? 'completed' : 'pending'}>
                  {form.mandatoryNextFollowUp ? 'Mandatory next step' : 'Optional next step'}
                </StatusPill>
                <StatusPill tone={form.allowBranchOverrides ? 'completed' : 'draft'}>
                  {form.allowBranchOverrides ? 'Branch overrides enabled' : 'Tenant-only policy'}
                </StatusPill>
              </div>
            </div>
          </FilterToolbar>

          <form className="space-y-6" onSubmit={handleSave}>
            <SectionCard>
              <SectionHeader
                eyebrow="Working Window"
                title="Valid scheduling slots"
                description="Future follow-ups must stay inside the selected working days, hours, and slot interval."
              />
              <div className="mt-6 grid gap-4 lg:grid-cols-4">
                <label className="space-y-2">
                  <span className="text-sm font-semibold text-slate-700">Start hour</span>
                  <input
                    type="time"
                    className="ds-field"
                    value={form.startHour}
                    onChange={(event) => setForm((current: any) => ({ ...current, startHour: event.target.value }))}
                  />
                </label>
                <label className="space-y-2">
                  <span className="text-sm font-semibold text-slate-700">End hour</span>
                  <input
                    type="time"
                    className="ds-field"
                    value={form.endHour}
                    onChange={(event) => setForm((current: any) => ({ ...current, endHour: event.target.value }))}
                  />
                </label>
                <label className="space-y-2">
                  <span className="text-sm font-semibold text-slate-700">Slot interval</span>
                  <input
                    type="number"
                    min={5}
                    step={5}
                    className="ds-field"
                    value={form.slotInterval}
                    onChange={(event) =>
                      setForm((current: any) => ({ ...current, slotInterval: Number(event.target.value || 30) }))
                    }
                  />
                </label>
                <label className="space-y-2">
                  <span className="text-sm font-semibold text-slate-700">Timezone</span>
                  <input
                    className="ds-field"
                    value={form.timezone}
                    onChange={(event) => setForm((current: any) => ({ ...current, timezone: event.target.value }))}
                  />
                </label>
              </div>

              <div className="mt-6 flex flex-wrap gap-3">
                {WORKING_DAY_OPTIONS.map((day) => (
                  <button
                    key={day.value}
                    type="button"
                    onClick={() => toggleDay(day.value)}
                    className={`rounded-full border px-4 py-2 text-sm font-semibold transition ${
                      form.workingDays.includes(day.value)
                        ? 'border-slate-900 bg-slate-900 text-white'
                        : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'
                    }`}
                  >
                    {day.label}
                  </button>
                ))}
              </div>
            </SectionCard>

            <SectionCard>
              <SectionHeader
                eyebrow="Reminders"
                title="Due and overdue automation"
                description="Set when the first reminder is sent, how often follow-up nudges repeat, and when escalations should notify managers."
              />
              <div className="mt-6 grid gap-4 lg:grid-cols-3">
                <label className="space-y-2">
                  <span className="text-sm font-semibold text-slate-700">Reminder lead minutes</span>
                  <input
                    type="number"
                    min={0}
                    className="ds-field"
                    value={form.reminderLeadMinutes}
                    onChange={(event) =>
                      setForm((current: any) => ({
                        ...current,
                        reminderLeadMinutes: Number(event.target.value || 0),
                      }))
                    }
                  />
                </label>
                <label className="space-y-2">
                  <span className="text-sm font-semibold text-slate-700">Reminder frequency minutes</span>
                  <input
                    type="number"
                    min={15}
                    className="ds-field"
                    value={form.reminderFrequencyMinutes}
                    onChange={(event) =>
                      setForm((current: any) => ({
                        ...current,
                        reminderFrequencyMinutes: Number(event.target.value || 180),
                      }))
                    }
                  />
                </label>
                <label className="space-y-2">
                  <span className="text-sm font-semibold text-slate-700">Escalation after minutes</span>
                  <input
                    type="number"
                    min={0}
                    className="ds-field"
                    value={form.escalationAfterMinutes}
                    onChange={(event) =>
                      setForm((current: any) => ({
                        ...current,
                        escalationAfterMinutes: Number(event.target.value || 1440),
                      }))
                    }
                  />
                </label>
              </div>
              <label className="mt-6 block space-y-2">
                <span className="text-sm font-semibold text-slate-700">Escalation roles</span>
                <input
                  className="ds-field"
                  value={form.escalationRoleKeys}
                  onChange={(event) =>
                    setForm((current: any) => ({ ...current, escalationRoleKeys: event.target.value }))
                  }
                  placeholder="admin, manager, branch_manager"
                />
              </label>
            </SectionCard>

            <SectionCard>
              <SectionHeader
                eyebrow="Policy Flags"
                title="Cycle enforcement"
                description="Decide whether every completed follow-up must chain to the next one and whether branches may override the tenant default window."
              />
              <div className="mt-6 grid gap-4 md:grid-cols-2">
                <label className="flex items-start gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4">
                  <input
                    type="checkbox"
                    className="mt-1"
                    checked={form.mandatoryNextFollowUp}
                    onChange={(event) =>
                      setForm((current: any) => ({
                        ...current,
                        mandatoryNextFollowUp: event.target.checked,
                      }))
                    }
                  />
                  <span>
                    <span className="block text-sm font-semibold text-slate-900">
                      Mandatory next follow-up
                    </span>
                    <span className="text-sm text-slate-500">
                      Keeps the lead cycle active unless the follow-up outcome is terminal.
                    </span>
                  </span>
                </label>
                <label className="flex items-start gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4">
                  <input
                    type="checkbox"
                    className="mt-1"
                    checked={form.allowBranchOverrides}
                    onChange={(event) =>
                      setForm((current: any) => ({
                        ...current,
                        allowBranchOverrides: event.target.checked,
                      }))
                    }
                  />
                  <span>
                    <span className="block text-sm font-semibold text-slate-900">
                      Allow branch overrides
                    </span>
                    <span className="text-sm text-slate-500">
                      Lets branch leadership define branch-specific working windows without weakening tenant isolation.
                    </span>
                  </span>
                </label>
              </div>

              <div className="mt-6 flex justify-end">
                <button
                  type="submit"
                  disabled={saving}
                  className="ds-button-primary disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {saving ? 'Saving rules...' : 'Save follow-up rules'}
                </button>
              </div>
            </SectionCard>
          </form>
        </div>
      ) : null}
    </AppShell>
  );
}
