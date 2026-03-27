'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import AppShell from '@/components/app/app-shell';
import { FilterToolbar, InlineStats, SectionCard, SectionHeader } from '@/components/app/design-system';
import { ErrorState, LoadingState, StatusPill } from '@/components/app/shared';
import { authAPI, funnelAPI } from '@/services/api';

const blankStage = {
  id: '',
  key: '',
  name: '',
  order: 1,
  color: '#1d4ed8',
  responsibleRole: '',
  responsibleUserId: '',
  completionRequirements: '',
  nextStageKey: '',
  slaHours: 24,
  autoCreateFollowup: false,
  autoCreateTask: false,
  notifyOnEntry: true,
  notifyOnCompletion: false,
  terminalStage: false,
  description: '',
};

export default function WorkflowEnginePage() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [stages, setStages] = useState<any[]>([]);
  const [users, setUsers] = useState<any[]>([]);
  const [selectedStageId, setSelectedStageId] = useState('');
  const [form, setForm] = useState<any>(blankStage);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [settingsResponse, usersResponse] = await Promise.all([
        funnelAPI.getSettings(),
        authAPI.getUsers({ compact: 'dashboard' }),
      ]);

      const stageRows = Array.isArray(settingsResponse.data?.data?.stages)
        ? settingsResponse.data.data.stages
        : [];
      const userRows = Array.isArray(usersResponse.data?.data?.users)
        ? usersResponse.data.data.users
        : [];

      setStages(stageRows);
      setUsers(userRows);

      const firstStage = stageRows[0];
      if (firstStage) {
        setSelectedStageId(String(firstStage._id));
        setForm({
          id: String(firstStage._id),
          key: firstStage.key || '',
          name: firstStage.name || '',
          order: firstStage.order || 1,
          color: firstStage.color || '#1d4ed8',
          responsibleRole: firstStage.responsibleRole || '',
          responsibleUserId: firstStage.responsibleUserId?._id || firstStage.responsibleUserId || '',
          completionRequirements: Array.isArray(firstStage.completionRequirements)
            ? firstStage.completionRequirements.join(', ')
            : '',
          nextStageKey: firstStage.nextStageKey || '',
          slaHours: firstStage.slaHours || 24,
          autoCreateFollowup: firstStage.autoCreateFollowup === true,
          autoCreateTask: firstStage.autoCreateTask === true,
          notifyOnEntry: firstStage.notifyOnEntry !== false,
          notifyOnCompletion: firstStage.notifyOnCompletion === true,
          terminalStage: firstStage.terminalStage === true || firstStage.isTerminal === true,
          description: firstStage.metadata?.description || '',
        });
      } else {
        setSelectedStageId('');
        setForm(blankStage);
      }
    } catch (requestError: any) {
      setError(
        requestError?.response?.data?.message ||
          requestError?.message ||
          'Failed to load workflow engine settings.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const stats = useMemo(
    () => [
      {
        label: 'Stages',
        value: stages.length,
        helper: 'Ordered lead journey steps',
      },
      {
        label: 'Auto Follow-up',
        value: stages.filter((stage) => stage.autoCreateFollowup).length,
        helper: 'Stages that create the next task automatically',
      },
      {
        label: 'Terminal Stages',
        value: stages.filter((stage) => stage.terminalStage || stage.isTerminal).length,
        helper: 'Stages that close the loop safely',
      },
      {
        label: 'Notifications',
        value: stages.filter((stage) => stage.notifyOnEntry || stage.notifyOnCompletion).length,
        helper: 'Stages with automatic handoff alerts',
      },
    ],
    [stages]
  );

  const handleSelectStage = (stage: any) => {
    setSelectedStageId(String(stage._id));
    setForm({
      id: String(stage._id),
      key: stage.key || '',
      name: stage.name || '',
      order: stage.order || 1,
      color: stage.color || '#1d4ed8',
      responsibleRole: stage.responsibleRole || '',
      responsibleUserId: stage.responsibleUserId?._id || stage.responsibleUserId || '',
      completionRequirements: Array.isArray(stage.completionRequirements)
        ? stage.completionRequirements.join(', ')
        : '',
      nextStageKey: stage.nextStageKey || '',
      slaHours: stage.slaHours || 24,
      autoCreateFollowup: stage.autoCreateFollowup === true,
      autoCreateTask: stage.autoCreateTask === true,
      notifyOnEntry: stage.notifyOnEntry !== false,
      notifyOnCompletion: stage.notifyOnCompletion === true,
      terminalStage: stage.terminalStage === true || stage.isTerminal === true,
      description: stage.metadata?.description || '',
    });
  };

  const handleSave = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      const payload = {
        id: form.id || undefined,
        key: form.key,
        name: form.name,
        order: Number(form.order || 1),
        color: form.color,
        responsibleRole: form.responsibleRole,
        responsibleUserId: form.responsibleUserId || null,
        completionRequirements: String(form.completionRequirements || '')
          .split(',')
          .map((item) => item.trim())
          .filter(Boolean),
        nextStageKey: form.nextStageKey || '',
        slaHours: Number(form.slaHours || 0),
        autoCreateFollowup: form.autoCreateFollowup,
        autoCreateTask: form.autoCreateTask,
        notifyOnEntry: form.notifyOnEntry,
        notifyOnCompletion: form.notifyOnCompletion,
        terminalStage: form.terminalStage,
        isTerminal: form.terminalStage,
        metadata: {
          description: form.description,
        },
      };

      if (form.id) {
        await funnelAPI.updateStage(form.id, payload);
      } else {
        await funnelAPI.saveStage(payload);
      }

      await loadData();
    } catch (requestError: any) {
      setError(
        requestError?.response?.data?.message ||
          requestError?.message ||
          'Failed to save workflow stage.'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppShell
      title="Workflow Engine"
      description="Configure lead stages, handoff ownership, follow-up automation, and notification behavior from the tenant-scoped funnel engine."
      actions={
        <>
          <Link href="/tenant/settings/followup-rules" className="ds-button-secondary">
            Follow-up rules
          </Link>
          <button
            type="button"
            onClick={() => {
              setSelectedStageId('');
              setForm({
                ...blankStage,
                order: stages.length + 1,
              });
            }}
            className="ds-button-primary"
          >
            Add stage
          </button>
        </>
      }
    >
      {loading ? <LoadingState label="Loading workflow engine..." /> : null}
      {!loading && error ? <ErrorState message={error} onRetry={loadData} /> : null}

      {!loading && !error ? (
        <div className="space-y-6">
          <SectionCard tone="muted">
            <SectionHeader
              eyebrow="Lead Engine"
              title="Stage orchestration"
              description="Each stage can define who owns the lead next, what must be completed, when tasks or follow-ups are created, and who receives automatic handoff notifications."
            />
            <InlineStats className="mt-6" items={stats} />
          </SectionCard>

          <div className="grid gap-6 xl:grid-cols-[340px_minmax(0,1fr)]">
            <SectionCard>
              <SectionHeader
                eyebrow="Stages"
                title="Lead journey"
                description="Select a stage to edit its handoff and automation behavior."
              />
              <div className="mt-6 space-y-3">
                {stages.map((stage) => {
                  const isActive = String(stage._id) === selectedStageId;
                  return (
                    <button
                      key={stage._id}
                      type="button"
                      onClick={() => handleSelectStage(stage)}
                      className={`w-full rounded-2xl border p-4 text-left transition ${
                        isActive
                          ? 'border-slate-900 bg-slate-900 text-white'
                          : 'border-slate-200 bg-white text-slate-900 hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div>
                          <p className="text-sm font-semibold">{stage.name}</p>
                          <p className={`text-xs ${isActive ? 'text-white/70' : 'text-slate-500'}`}>
                            {stage.key}
                          </p>
                        </div>
                        <StatusPill tone={stage.terminalStage || stage.isTerminal ? 'overdue' : 'completed'}>
                          {stage.terminalStage || stage.isTerminal ? 'Terminal' : 'Active'}
                        </StatusPill>
                      </div>
                    </button>
                  );
                })}
              </div>
            </SectionCard>

            <form className="space-y-6" onSubmit={handleSave}>
              <SectionCard>
                <SectionHeader
                  eyebrow="Stage Setup"
                  title={form.name || 'New stage'}
                  description="Save the responsible role, user override, completion rules, and notification behavior."
                />
                <div className="mt-6 grid gap-4 lg:grid-cols-3">
                  <label className="space-y-2">
                    <span className="text-sm font-semibold text-slate-700">Stage name</span>
                    <input
                      className="ds-field"
                      value={form.name}
                      onChange={(event) => setForm((current: any) => ({ ...current, name: event.target.value }))}
                    />
                  </label>
                  <label className="space-y-2">
                    <span className="text-sm font-semibold text-slate-700">Stage key</span>
                    <input
                      className="ds-field"
                      value={form.key}
                      onChange={(event) => setForm((current: any) => ({ ...current, key: event.target.value }))}
                    />
                  </label>
                  <label className="space-y-2">
                    <span className="text-sm font-semibold text-slate-700">Order</span>
                    <input
                      type="number"
                      min={1}
                      className="ds-field"
                      value={form.order}
                      onChange={(event) =>
                        setForm((current: any) => ({ ...current, order: Number(event.target.value || 1) }))
                      }
                    />
                  </label>
                  <label className="space-y-2">
                    <span className="text-sm font-semibold text-slate-700">Color</span>
                    <input
                      type="color"
                      className="h-12 rounded-2xl border border-slate-200 bg-white px-2"
                      value={form.color}
                      onChange={(event) => setForm((current: any) => ({ ...current, color: event.target.value }))}
                    />
                  </label>
                  <label className="space-y-2">
                    <span className="text-sm font-semibold text-slate-700">Responsible role</span>
                    <input
                      className="ds-field"
                      value={form.responsibleRole}
                      onChange={(event) =>
                        setForm((current: any) => ({ ...current, responsibleRole: event.target.value }))
                      }
                      placeholder="application_officer, manager, counselor"
                    />
                  </label>
                  <label className="space-y-2">
                    <span className="text-sm font-semibold text-slate-700">Responsible user override</span>
                    <select
                      className="ds-field"
                      value={form.responsibleUserId}
                      onChange={(event) =>
                        setForm((current: any) => ({ ...current, responsibleUserId: event.target.value }))
                      }
                    >
                      <option value="">Auto-resolve by role</option>
                      {users.map((user) => (
                        <option key={user._id} value={user._id}>
                          {user.name} ({user.role || user.primaryRoleKey || 'user'})
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="space-y-2">
                    <span className="text-sm font-semibold text-slate-700">Next stage key</span>
                    <input
                      className="ds-field"
                      value={form.nextStageKey}
                      onChange={(event) =>
                        setForm((current: any) => ({ ...current, nextStageKey: event.target.value }))
                      }
                    />
                  </label>
                  <label className="space-y-2">
                    <span className="text-sm font-semibold text-slate-700">SLA hours</span>
                    <input
                      type="number"
                      min={0}
                      className="ds-field"
                      value={form.slaHours}
                      onChange={(event) =>
                        setForm((current: any) => ({ ...current, slaHours: Number(event.target.value || 0) }))
                      }
                    />
                  </label>
                  <label className="space-y-2 lg:col-span-3">
                    <span className="text-sm font-semibold text-slate-700">Completion requirements</span>
                    <input
                      className="ds-field"
                      value={form.completionRequirements}
                      onChange={(event) =>
                        setForm((current: any) => ({
                          ...current,
                          completionRequirements: event.target.value,
                        }))
                      }
                      placeholder="note, document checklist, assign counsellor"
                    />
                  </label>
                  <label className="space-y-2 lg:col-span-3">
                    <span className="text-sm font-semibold text-slate-700">Description</span>
                    <textarea
                      rows={4}
                      className="ds-field"
                      value={form.description}
                      onChange={(event) =>
                        setForm((current: any) => ({ ...current, description: event.target.value }))
                      }
                    />
                  </label>
                </div>
              </SectionCard>

              <SectionCard>
                <SectionHeader
                  eyebrow="Automation"
                  title="Stage entry behavior"
                  description="Control whether the stage auto-creates follow-ups or tasks and whether the next owner gets notified immediately."
                />
                <FilterToolbar className="mt-6">
                  <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                    {[
                      ['autoCreateFollowup', 'Auto-create follow-up'],
                      ['autoCreateTask', 'Auto-create task'],
                      ['notifyOnEntry', 'Notify on entry'],
                      ['notifyOnCompletion', 'Notify on completion'],
                      ['terminalStage', 'Terminal stage'],
                    ].map(([field, label]) => (
                      <label
                        key={field}
                        className="flex items-start gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4"
                      >
                        <input
                          type="checkbox"
                          className="mt-1"
                          checked={Boolean(form[field])}
                          onChange={(event) =>
                            setForm((current: any) => ({ ...current, [field]: event.target.checked }))
                          }
                        />
                        <span className="text-sm font-semibold text-slate-900">{label}</span>
                      </label>
                    ))}
                  </div>
                </FilterToolbar>

                <div className="mt-6 flex justify-end">
                  <button
                    type="submit"
                    disabled={saving}
                    className="ds-button-primary disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {saving ? 'Saving stage...' : 'Save stage'}
                  </button>
                </div>
              </SectionCard>
            </form>
          </div>
        </div>
      ) : null}
    </AppShell>
  );
}
