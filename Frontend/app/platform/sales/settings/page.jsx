'use client';

import { useCallback, useEffect, useState } from 'react';
import { Plus, Save, Trash2 } from 'lucide-react';
import { SectionCard, SectionHeader } from '@/components/app/design-system';
import { ErrorState, LoadingState, StatusPill } from '@/components/app/shared';
import { SalesWorkspaceNav, inputClassName } from '@/components/platform/sales/shared';
import { salesAPI } from '@/services/api';

const cloneConfig = (config) => ({
  workingDays: Array.isArray(config?.workingDays) ? [...config.workingDays] : [1, 2, 3, 4, 5],
  startHour: config?.startHour || '09:00',
  endHour: config?.endHour || '18:00',
  slotInterval: config?.slotInterval || 30,
  timezone: config?.timezone || 'UTC',
  reminderLeadMinutes: config?.reminderLeadMinutes || 60,
  reminderFrequencyMinutes: config?.reminderFrequencyMinutes || 180,
  escalationAfterMinutes: config?.escalationAfterMinutes || 1440,
  mandatoryNextFollowUp: config?.mandatoryNextFollowUp !== false,
  defaultProposalValidityDays: config?.defaultProposalValidityDays || 14,
  allowDiscounts: config?.allowDiscounts !== false,
  defaultPlanOptions: Array.isArray(config?.defaultPlanOptions)
    ? [...config.defaultPlanOptions]
    : ['starter', 'growth', 'enterprise'],
  stages: Array.isArray(config?.stages) ? config.stages.map((stage) => ({ ...stage })) : [],
  automationRules: Array.isArray(config?.automationRules)
    ? config.automationRules.map((rule) => ({ ...rule }))
    : [],
});

const DAYS = [
  ['0', 'Sun'],
  ['1', 'Mon'],
  ['2', 'Tue'],
  ['3', 'Wed'],
  ['4', 'Thu'],
  ['5', 'Fri'],
  ['6', 'Sat'],
];

export default function PlatformSalesSettingsPage() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [config, setConfig] = useState(null);

  const loadConfig = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await salesAPI.getConfig();
      setConfig(cloneConfig(response.data?.data?.config || {}));
    } catch (requestError) {
      setError(
        requestError?.response?.data?.message ||
          requestError?.message ||
          'Failed to load sales settings.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadConfig();
  }, [loadConfig]);

  const toggleWorkingDay = (day) => {
    setConfig((current) => ({
      ...current,
      workingDays: current.workingDays.includes(day)
        ? current.workingDays.filter((item) => item !== day)
        : [...current.workingDays, day].sort((left, right) => Number(left) - Number(right)),
    }));
  };

  const updateStage = (index, key, value) => {
    setConfig((current) => ({
      ...current,
      stages: current.stages.map((stage, stageIndex) =>
        stageIndex === index ? { ...stage, [key]: value } : stage
      ),
    }));
  };

  const updateRule = (index, key, value) => {
    setConfig((current) => ({
      ...current,
      automationRules: current.automationRules.map((rule, ruleIndex) =>
        ruleIndex === index ? { ...rule, [key]: value } : rule
      ),
    }));
  };

  const addStage = () => {
    setConfig((current) => ({
      ...current,
      stages: [
        ...current.stages,
        {
          key: `stage_${current.stages.length + 1}`,
          name: `Stage ${current.stages.length + 1}`,
          order: current.stages.length,
          probability: 0,
          description: '',
          requireNotesOnEntry: false,
          autoTaskType: 'followup',
          autoTaskOffsetHours: 24,
          requireNextFollowUp: true,
          terminalType: 'active',
          defaultPriority: 'medium',
        },
      ],
    }));
  };

  const addRule = () => {
    setConfig((current) => ({
      ...current,
      automationRules: [
        ...current.automationRules,
        {
          key: `rule_${current.automationRules.length + 1}`,
          name: 'New automation rule',
          triggerEvent: 'lead.created',
          taskType: 'followup',
          offsetDays: 1,
          markAtRiskAfterDays: 3,
          requireLostReason: false,
          notifyRoleKeys: ['sales_manager'],
          isActive: true,
        },
      ],
    }));
  };

  const saveConfig = async () => {
    setSaving(true);
    setError('');
    try {
      await salesAPI.updateConfig({
        ...config,
        workingDays: config.workingDays.map((value) => Number(value)),
        slotInterval: Number(config.slotInterval || 30),
        reminderLeadMinutes: Number(config.reminderLeadMinutes || 60),
        reminderFrequencyMinutes: Number(config.reminderFrequencyMinutes || 180),
        escalationAfterMinutes: Number(config.escalationAfterMinutes || 1440),
        defaultProposalValidityDays: Number(config.defaultProposalValidityDays || 14),
        defaultPlanOptions: String(config.defaultPlanOptions || '')
          .split(',')
          .map((item) => item.trim())
          .filter(Boolean),
        stages: config.stages.map((stage, index) => ({
          ...stage,
          order: Number(stage.order ?? index),
          probability: Number(stage.probability || 0),
          autoTaskOffsetHours: Number(stage.autoTaskOffsetHours || 0),
        })),
        automationRules: config.automationRules.map((rule) => ({
          ...rule,
          offsetDays: Number(rule.offsetDays || 0),
          markAtRiskAfterDays: Number(rule.markAtRiskAfterDays || 0),
          notifyRoleKeys: String(rule.notifyRoleKeys || '')
            .split(',')
            .map((item) => item.trim())
            .filter(Boolean),
        })),
      });
      await loadConfig();
    } catch (requestError) {
      setError(
        requestError?.response?.data?.message ||
          requestError?.message ||
          'Failed to save sales settings.'
      );
    } finally {
      setSaving(false);
    }
  };

  if (loading || !config) {
    return <LoadingState label="Loading sales settings..." />;
  }

  return (
    <div className="space-y-8">
      {error ? <ErrorState message={error} onRetry={loadConfig} /> : null}

      <div>
        <p className="ds-eyebrow">Sales Settings</p>
        <h1 className="ds-title mt-2">Working hours, stages, and automations</h1>
        <p className="ds-copy mt-2 max-w-4xl">
          Configure how the platform sells the SaaS itself, including follow-up windows, proposal rules,
          terminal stages, and automation triggers for the revenue team.
        </p>
      </div>

      <SalesWorkspaceNav />

      <SectionCard className="p-6">
        <SectionHeader
          eyebrow="Operational Window"
          title="Follow-up and proposal timing"
          description="These rules control follow-up validation, reminders, and reminder escalation."
          actions={
            <button
              type="button"
              onClick={saveConfig}
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-2xl bg-slate-900 px-4 py-3 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60"
            >
              <Save className="h-4 w-4" />
              {saving ? 'Saving...' : 'Save settings'}
            </button>
          }
        />

        <div className="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          <input
            className={inputClassName}
            type="time"
            value={config.startHour}
            onChange={(event) => setConfig((current) => ({ ...current, startHour: event.target.value }))}
          />
          <input
            className={inputClassName}
            type="time"
            value={config.endHour}
            onChange={(event) => setConfig((current) => ({ ...current, endHour: event.target.value }))}
          />
          <input
            className={inputClassName}
            type="number"
            min="5"
            value={config.slotInterval}
            onChange={(event) => setConfig((current) => ({ ...current, slotInterval: event.target.value }))}
            placeholder="Slot interval"
          />
          <input
            className={inputClassName}
            value={config.timezone}
            onChange={(event) => setConfig((current) => ({ ...current, timezone: event.target.value }))}
            placeholder="Timezone"
          />
          <input
            className={inputClassName}
            type="number"
            min="0"
            value={config.reminderLeadMinutes}
            onChange={(event) =>
              setConfig((current) => ({ ...current, reminderLeadMinutes: event.target.value }))
            }
            placeholder="Reminder lead minutes"
          />
          <input
            className={inputClassName}
            type="number"
            min="15"
            value={config.reminderFrequencyMinutes}
            onChange={(event) =>
              setConfig((current) => ({ ...current, reminderFrequencyMinutes: event.target.value }))
            }
            placeholder="Reminder frequency minutes"
          />
          <input
            className={inputClassName}
            type="number"
            min="0"
            value={config.escalationAfterMinutes}
            onChange={(event) =>
              setConfig((current) => ({ ...current, escalationAfterMinutes: event.target.value }))
            }
            placeholder="Escalation after minutes"
          />
          <input
            className={inputClassName}
            type="number"
            min="1"
            value={config.defaultProposalValidityDays}
            onChange={(event) =>
              setConfig((current) => ({ ...current, defaultProposalValidityDays: event.target.value }))
            }
            placeholder="Proposal validity days"
          />
          <input
            className={`${inputClassName} md:col-span-2 xl:col-span-4`}
            value={Array.isArray(config.defaultPlanOptions) ? config.defaultPlanOptions.join(', ') : config.defaultPlanOptions}
            onChange={(event) => setConfig((current) => ({ ...current, defaultPlanOptions: event.target.value }))}
            placeholder="starter, growth, enterprise"
          />
        </div>

        <div className="mt-6 flex flex-wrap gap-3">
          {DAYS.map(([value, label]) => (
            <button
              key={value}
              type="button"
              onClick={() => toggleWorkingDay(Number(value))}
              className={`rounded-full px-4 py-2 text-xs font-semibold uppercase tracking-[0.18em] transition ${
                config.workingDays.includes(Number(value))
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-50 text-slate-600 ring-1 ring-slate-200'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="mt-6 flex flex-wrap gap-3">
          <label className="inline-flex items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700">
            <input
              checked={config.mandatoryNextFollowUp}
              type="checkbox"
              onChange={(event) =>
                setConfig((current) => ({ ...current, mandatoryNextFollowUp: event.target.checked }))
              }
            />
            Require next follow-up until the deal is won or lost
          </label>
          <label className="inline-flex items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700">
            <input
              checked={config.allowDiscounts}
              type="checkbox"
              onChange={(event) => setConfig((current) => ({ ...current, allowDiscounts: event.target.checked }))}
            />
            Allow discounted proposals
          </label>
        </div>
      </SectionCard>

      <SectionCard className="p-6">
        <SectionHeader
          eyebrow="Pipeline Stages"
          title="Configurable sales stages"
          description="These stage definitions drive the Kanban board, probability, follow-up rules, and terminal outcomes."
          actions={
            <button
              type="button"
              onClick={addStage}
              className="inline-flex items-center gap-2 rounded-2xl border border-slate-200 px-4 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
            >
              <Plus className="h-4 w-4" />
              Add stage
            </button>
          }
        />

        <div className="mt-6 space-y-4">
          {config.stages.map((stage, index) => (
            <div key={`${stage.key}-${index}`} className="rounded-[1.75rem] border border-slate-200 bg-slate-50 p-5">
              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
                <input
                  className={inputClassName}
                  value={stage.key}
                  onChange={(event) => updateStage(index, 'key', event.target.value)}
                  placeholder="Stage key"
                />
                <input
                  className={inputClassName}
                  value={stage.name}
                  onChange={(event) => updateStage(index, 'name', event.target.value)}
                  placeholder="Stage name"
                />
                <input
                  className={inputClassName}
                  type="number"
                  value={stage.order}
                  onChange={(event) => updateStage(index, 'order', event.target.value)}
                  placeholder="Order"
                />
                <input
                  className={inputClassName}
                  type="number"
                  min="0"
                  max="100"
                  value={stage.probability}
                  onChange={(event) => updateStage(index, 'probability', event.target.value)}
                  placeholder="Probability"
                />
                <input
                  className={`${inputClassName} md:col-span-2`}
                  value={stage.description}
                  onChange={(event) => updateStage(index, 'description', event.target.value)}
                  placeholder="Description"
                />
                <select
                  className={inputClassName}
                  value={stage.autoTaskType}
                  onChange={(event) => updateStage(index, 'autoTaskType', event.target.value)}
                >
                  {['', 'followup', 'demo', 'proposal', 'onboarding'].map((value) => (
                    <option key={value || 'none'} value={value}>
                      {value || 'none'}
                    </option>
                  ))}
                </select>
                <input
                  className={inputClassName}
                  type="number"
                  min="0"
                  value={stage.autoTaskOffsetHours}
                  onChange={(event) => updateStage(index, 'autoTaskOffsetHours', event.target.value)}
                  placeholder="Auto task offset hours"
                />
                <select
                  className={inputClassName}
                  value={stage.terminalType}
                  onChange={(event) => updateStage(index, 'terminalType', event.target.value)}
                >
                  {['active', 'won', 'lost', 'onboarding'].map((value) => (
                    <option key={value} value={value}>
                      {value}
                    </option>
                  ))}
                </select>
                <select
                  className={inputClassName}
                  value={stage.defaultPriority}
                  onChange={(event) => updateStage(index, 'defaultPriority', event.target.value)}
                >
                  {['low', 'medium', 'high', 'urgent'].map((value) => (
                    <option key={value} value={value}>
                      {value}
                    </option>
                  ))}
                </select>
              </div>

              <div className="mt-4 flex flex-wrap gap-3">
                <label className="inline-flex items-center gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-700">
                  <input
                    checked={stage.requireNotesOnEntry === true}
                    type="checkbox"
                    onChange={(event) => updateStage(index, 'requireNotesOnEntry', event.target.checked)}
                  />
                  Require notes on entry
                </label>
                <label className="inline-flex items-center gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-700">
                  <input
                    checked={stage.requireNextFollowUp === true}
                    type="checkbox"
                    onChange={(event) => updateStage(index, 'requireNextFollowUp', event.target.checked)}
                  />
                  Require next follow-up
                </label>
                <button
                  type="button"
                  onClick={() =>
                    setConfig((current) => ({
                      ...current,
                      stages: current.stages.filter((_, stageIndex) => stageIndex !== index),
                    }))
                  }
                  className="inline-flex items-center gap-2 rounded-2xl border border-rose-200 px-4 py-3 text-sm font-semibold text-rose-700 transition hover:bg-rose-50"
                >
                  <Trash2 className="h-4 w-4" />
                  Remove
                </button>
              </div>
            </div>
          ))}
        </div>
      </SectionCard>

      <SectionCard className="p-6">
        <SectionHeader
          eyebrow="Automation Rules"
          title="Rule-based sales workflow automation"
          description="These rules power reminder creation, stale-deal risk flags, proposal follow-up, and onboarding handoff alerts."
          actions={
            <button
              type="button"
              onClick={addRule}
              className="inline-flex items-center gap-2 rounded-2xl border border-slate-200 px-4 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
            >
              <Plus className="h-4 w-4" />
              Add rule
            </button>
          }
        />

        <div className="mt-6 space-y-4">
          {config.automationRules.map((rule, index) => (
            <div key={`${rule.key}-${index}`} className="rounded-[1.75rem] border border-slate-200 bg-slate-50 p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap gap-2">
                  <StatusPill tone={rule.isActive ? 'completed' : 'lost'}>
                    {rule.isActive ? 'active' : 'inactive'}
                  </StatusPill>
                  <StatusPill tone="pending">{rule.triggerEvent || 'trigger missing'}</StatusPill>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setConfig((current) => ({
                      ...current,
                      automationRules: current.automationRules.filter((_, ruleIndex) => ruleIndex !== index),
                    }))
                  }
                  className="inline-flex items-center gap-2 rounded-2xl border border-rose-200 px-4 py-3 text-sm font-semibold text-rose-700 transition hover:bg-rose-50"
                >
                  <Trash2 className="h-4 w-4" />
                  Remove
                </button>
              </div>

              <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
                <input
                  className={inputClassName}
                  value={rule.key}
                  onChange={(event) => updateRule(index, 'key', event.target.value)}
                  placeholder="Rule key"
                />
                <input
                  className={inputClassName}
                  value={rule.name}
                  onChange={(event) => updateRule(index, 'name', event.target.value)}
                  placeholder="Rule name"
                />
                <input
                  className={inputClassName}
                  value={rule.triggerEvent}
                  onChange={(event) => updateRule(index, 'triggerEvent', event.target.value)}
                  placeholder="Trigger event"
                />
                <select
                  className={inputClassName}
                  value={rule.taskType}
                  onChange={(event) => updateRule(index, 'taskType', event.target.value)}
                >
                  {['', 'followup', 'demo', 'proposal', 'onboarding'].map((value) => (
                    <option key={value || 'none'} value={value}>
                      {value || 'none'}
                    </option>
                  ))}
                </select>
                <input
                  className={inputClassName}
                  type="number"
                  min="0"
                  value={rule.offsetDays}
                  onChange={(event) => updateRule(index, 'offsetDays', event.target.value)}
                  placeholder="Task offset days"
                />
                <input
                  className={inputClassName}
                  type="number"
                  min="0"
                  value={rule.markAtRiskAfterDays}
                  onChange={(event) => updateRule(index, 'markAtRiskAfterDays', event.target.value)}
                  placeholder="At-risk after days"
                />
                <input
                  className={`${inputClassName} md:col-span-2`}
                  value={Array.isArray(rule.notifyRoleKeys) ? rule.notifyRoleKeys.join(', ') : rule.notifyRoleKeys}
                  onChange={(event) => updateRule(index, 'notifyRoleKeys', event.target.value)}
                  placeholder="sales_manager, onboarding_manager"
                />
              </div>

              <div className="mt-4 flex flex-wrap gap-3">
                <label className="inline-flex items-center gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-700">
                  <input
                    checked={rule.requireLostReason === true}
                    type="checkbox"
                    onChange={(event) => updateRule(index, 'requireLostReason', event.target.checked)}
                  />
                  Require lost reason
                </label>
                <label className="inline-flex items-center gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-700">
                  <input
                    checked={rule.isActive !== false}
                    type="checkbox"
                    onChange={(event) => updateRule(index, 'isActive', event.target.checked)}
                  />
                  Rule active
                </label>
              </div>
            </div>
          ))}
        </div>
      </SectionCard>
    </div>
  );
}
