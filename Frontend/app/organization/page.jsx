'use client';

import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { Building2, CreditCard, Globe2, ShieldCheck, Users, Workflow } from 'lucide-react';
import AppShell from '@/components/app/app-shell';
import {
  ErrorState,
  LoadingState,
  MetricCard,
  StatusPill,
} from '@/components/app/shared';
import { useAuth } from '@/context/AuthContext';
import { organizationAPI } from '@/services/api';
import { hasPermission } from '@/services/access';

const inputClassName =
  'w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-900 outline-none transition focus:border-teal-500 focus:bg-white';

const emptyWorkflowForm = {
  country: '',
  leadStages: 'enquiry, counselling, docs, lodge, visa',
  applicationStages: 'draft, submitted, offer, visa, completed',
  documentChecklist: 'Passport, Academic Transcript, English Test Score',
  initialHours: 8,
  recurringHours: 48,
  overdueReminderHours: 24,
  cadenceLabel: '',
  firstResponseHours: 4,
  firstFollowUpHours: 8,
  offerDecisionHours: 72,
};

const WORKING_DAY_OPTIONS = [
  { label: 'Sun', value: 0 },
  { label: 'Mon', value: 1 },
  { label: 'Tue', value: 2 },
  { label: 'Wed', value: 3 },
  { label: 'Thu', value: 4 },
  { label: 'Fri', value: 5 },
  { label: 'Sat', value: 6 },
];

const PANEL_COPY = {
  branches: {
    title: 'Branches',
    description:
      'Review branch visibility, head office structure, and location coverage inside the tenant workspace.',
    focusSection: 'branches',
  },
  users: {
    title: 'Users',
    description:
      'Review tenant staff, role coverage, branch assignment, and access status from one workspace view.',
    focusSection: 'users',
  },
  roles: {
    title: 'Roles & Access',
    description:
      'Review tenant role coverage, permission bundles, and access structure from one workspace view.',
    focusSection: 'roles',
  },
};

export default function OrganizationPage() {
  const searchParams = useSearchParams();
  const currentPanel = searchParams?.get('panel') || '';
  const panelCopy = PANEL_COPY[currentPanel] || null;
  const title = panelCopy?.title || 'Organization';
  const description =
    panelCopy?.description ||
    'Tenant setup, branch hierarchy, RBAC structure, SLA policies, and the recent audit trail for enterprise operations.';
  const focusSection = panelCopy?.focusSection || '';
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [summary, setSummary] = useState(null);
  const [slaForm, setSlaForm] = useState({
    firstResponseHours: 4,
    firstFollowUpHours: 8,
    maxHoursBetweenFollowUps: 48,
    overdueReminderHours: 24,
    transferApprovalHours: 24,
    transferApprovalRequired: false,
    workingDays: [],
    workingHoursStart: '',
    workingHoursEnd: '',
  });
  const [workflowForm, setWorkflowForm] = useState(emptyWorkflowForm);
  const [savingWorkflow, setSavingWorkflow] = useState(false);
  const canEditSettings =
    hasPermission(user, 'settings', 'edit') || hasPermission(user, 'settings', 'manage');

  const loadSummary = async () => {
    setLoading(true);
    setError('');
    try {
      const response = await organizationAPI.getSummary();
      const data = response.data?.data;
      setSummary(data);
      if (data?.slaConfig) {
        setSlaForm({
          firstResponseHours: data.slaConfig.firstResponseHours || 4,
          firstFollowUpHours: data.slaConfig.firstFollowUpHours || 8,
          maxHoursBetweenFollowUps: data.slaConfig.maxHoursBetweenFollowUps || 48,
          overdueReminderHours: data.slaConfig.overdueReminderHours || 24,
          transferApprovalHours: data.slaConfig.transferApprovalHours || 24,
          transferApprovalRequired: Boolean(data.slaConfig.transferApprovalRequired),
          workingDays: Array.isArray(data.slaConfig.workingDays)
            ? data.slaConfig.workingDays
            : [],
          workingHoursStart: data.slaConfig.workingHoursStart || '',
          workingHoursEnd: data.slaConfig.workingHoursEnd || '',
        });
      }
      if (data?.countryWorkflows?.length) {
        const firstWorkflow = data.countryWorkflows[0];
        setWorkflowForm({
          country: firstWorkflow.country || '',
          leadStages: (firstWorkflow.leadStages || []).map((stage) => stage.label).join(', '),
          applicationStages: (firstWorkflow.applicationStages || [])
            .map((stage) => stage.label)
            .join(', '),
          documentChecklist: (firstWorkflow.documentChecklist || [])
            .map((item) => item.name)
            .join(', '),
          initialHours: firstWorkflow.followUpRules?.initialHours || 8,
          recurringHours: firstWorkflow.followUpRules?.recurringHours || 48,
          overdueReminderHours: firstWorkflow.followUpRules?.overdueReminderHours || 24,
          cadenceLabel: firstWorkflow.followUpRules?.cadenceLabel || '',
          firstResponseHours: firstWorkflow.slaRules?.firstResponseHours || 4,
          firstFollowUpHours: firstWorkflow.slaRules?.firstFollowUpHours || 8,
          offerDecisionHours: firstWorkflow.slaRules?.offerDecisionHours || 72,
        });
      }
    } catch (requestError) {
      setError(
        requestError?.response?.data?.message ||
          requestError?.message ||
          'Failed to load organization workspace.'
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSummary();
  }, []);

  useEffect(() => {
    if (!focusSection || loading || typeof window === 'undefined') {
      return;
    }

    window.requestAnimationFrame(() => {
      const section = document.getElementById(`${focusSection}-section`);
      section?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }, [focusSection, loading]);

  const cards = useMemo(
    () => [
      {
        label: 'Branches',
        value: summary?.counts?.branches || 0,
        helper: 'Consultancy branch network',
        icon: Building2,
        accent: 'bg-slate-900',
      },
      {
        label: 'Users',
        value: summary?.counts?.users || 0,
        helper: `${summary?.counts?.activeUsers || 0} active staff`,
        icon: Users,
        accent: 'bg-sky-600',
      },
      {
        label: 'Roles',
        value: summary?.counts?.roles || 0,
        helper: 'Seeded and custom roles',
        icon: ShieldCheck,
        accent: 'bg-emerald-600',
      },
      {
        label: 'Permission Bundles',
        value: summary?.counts?.permissionBundles || 0,
        helper: 'Extra access overlays',
        icon: Workflow,
        accent: 'bg-amber-600',
      },
      {
        label: 'Country Workflows',
        value: summary?.counts?.countryWorkflows || 0,
        helper: summary?.subscription?.plan
          ? `${summary.subscription.plan} workflow engine`
          : 'Tenant workflow variants',
        icon: Globe2,
        accent: 'bg-teal-600',
      },
    ],
    [summary]
  );

  const handleSaveSla = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      await organizationAPI.updateSlaConfig(slaForm);
      await loadSummary();
    } catch (requestError) {
      setError(
        requestError?.response?.data?.message ||
          requestError?.message ||
          'Failed to save SLA configuration.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleSaveWorkflow = async (event) => {
    event.preventDefault();
    setSavingWorkflow(true);
    setError('');
    try {
      await organizationAPI.saveCountryWorkflow({
        country: workflowForm.country,
        leadStages: workflowForm.leadStages
          .split(',')
          .map((item, index) => ({
            key: item.trim().toLowerCase().replace(/\s+/g, '_'),
            label: item.trim(),
            order: index + 1,
          }))
          .filter((item) => item.label),
        applicationStages: workflowForm.applicationStages
          .split(',')
          .map((item, index) => ({
            key: item.trim().toLowerCase().replace(/\s+/g, '_'),
            label: item.trim(),
            order: index + 1,
          }))
          .filter((item) => item.label),
        documentChecklist: workflowForm.documentChecklist
          .split(',')
          .map((item) => ({
            name: item.trim(),
            required: true,
          }))
          .filter((item) => item.name),
        followUpRules: {
          initialHours: Number(workflowForm.initialHours || 0),
          recurringHours: Number(workflowForm.recurringHours || 0),
          overdueReminderHours: Number(workflowForm.overdueReminderHours || 0),
          cadenceLabel: workflowForm.cadenceLabel,
        },
        slaRules: {
          firstResponseHours: Number(workflowForm.firstResponseHours || 0),
          firstFollowUpHours: Number(workflowForm.firstFollowUpHours || 0),
          offerDecisionHours: Number(workflowForm.offerDecisionHours || 0),
        },
      });
      await loadSummary();
    } catch (requestError) {
      setError(
        requestError?.response?.data?.message ||
          requestError?.message ||
          'Failed to save country workflow.'
      );
    } finally {
      setSavingWorkflow(false);
    }
  };

  return (
    <AppShell
      title={title}
      description={description}
    >
      {loading ? <LoadingState label="Loading organization workspace..." /> : null}

      {!loading ? (
        <div className="space-y-8">
          {error ? <ErrorState message={error} onRetry={loadSummary} /> : null}

          <div className="grid gap-4 xl:grid-cols-5">
            {cards.map((card) => (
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

          <div className="grid gap-6 xl:grid-cols-[1.15fr_0.85fr]">
            <section
              id="branches-section"
              className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm"
            >
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
                Branch Visibility
              </p>
              <h3 className="mt-2 text-xl font-semibold text-slate-900">
                Consultancy branch structure
              </h3>
              <div className="mt-6 overflow-x-auto">
                <table className="w-full min-w-[620px] text-left">
                  <thead className="border-b border-slate-200 text-xs uppercase tracking-[0.2em] text-slate-500">
                    <tr>
                      <th className="pb-3">Branch</th>
                      <th className="pb-3">Code</th>
                      <th className="pb-3">Location</th>
                      <th className="pb-3">Visibility</th>
                      <th className="pb-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(summary?.branches || []).map((branch) => (
                      <tr key={branch._id}>
                        <td className="py-4 font-semibold text-slate-900">{branch.name}</td>
                        <td className="py-4 text-sm text-slate-600">{branch.code || '-'}</td>
                        <td className="py-4 text-sm text-slate-600">
                          {[branch.city, branch.country].filter(Boolean).join(', ') ||
                            branch.location ||
                            '-'}
                        </td>
                        <td className="py-4">
                          <StatusPill tone={branch.isHeadOffice ? 'converted' : 'pending'}>
                            {branch.isHeadOffice ? 'Head Office' : branch.visibility || 'branch'}
                          </StatusPill>
                        </td>
                        <td className="py-4">
                          <StatusPill tone={branch.isActive ? 'completed' : 'lost'}>
                            {branch.isActive ? 'Active' : 'Inactive'}
                          </StatusPill>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            <section
              id="roles-section"
              className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm"
            >
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
                SLA Policy
              </p>
              <h3 className="mt-2 text-xl font-semibold text-slate-900">
                Service-level guardrails
              </h3>
              <form className="mt-6 space-y-4" onSubmit={handleSaveSla}>
                {[
                  ['firstResponseHours', 'First response hours'],
                  ['firstFollowUpHours', 'First follow-up hours'],
                  ['maxHoursBetweenFollowUps', 'Max hours between follow-ups'],
                  ['overdueReminderHours', 'Overdue reminder hours'],
                  ['transferApprovalHours', 'Transfer approval hours'],
                ].map(([field, label]) => (
                  <label key={field} className="block space-y-2">
                    <span className="text-sm font-semibold text-slate-700">{label}</span>
                    <input
                      type="number"
                      min="1"
                      className={inputClassName}
                      value={slaForm[field]}
                      onChange={(event) =>
                        setSlaForm((current) => ({
                          ...current,
                          [field]: Number(event.target.value || 0),
                        }))
                      }
                    />
                  </label>
                ))}
                <label className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700">
                  <input
                    type="checkbox"
                    checked={slaForm.transferApprovalRequired}
                    onChange={(event) =>
                      setSlaForm((current) => ({
                        ...current,
                        transferApprovalRequired: event.target.checked,
                      }))
                    }
                  />
                  Require approval before inter-branch transfer completes
                </label>
                <div className="space-y-2">
                  <span className="text-sm font-semibold text-slate-700">Working days</span>
                  <div className="flex flex-wrap gap-2">
                    {WORKING_DAY_OPTIONS.map((day) => {
                      const checked = slaForm.workingDays.includes(day.value);
                      return (
                        <label
                          key={day.value}
                          className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-700"
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(event) =>
                              setSlaForm((current) => ({
                                ...current,
                                workingDays: event.target.checked
                                  ? [...current.workingDays, day.value].sort()
                                  : current.workingDays.filter((item) => item !== day.value),
                              }))
                            }
                          />
                          {day.label}
                        </label>
                      );
                    })}
                  </div>
                  <p className="text-xs text-slate-500">
                    Leave all unchecked to skip working-day restrictions.
                  </p>
                </div>
                <div className="grid gap-4 md:grid-cols-2">
                  <label className="block space-y-2">
                    <span className="text-sm font-semibold text-slate-700">Working hours start</span>
                    <input
                      type="time"
                      className={inputClassName}
                      value={slaForm.workingHoursStart}
                      onChange={(event) =>
                        setSlaForm((current) => ({
                          ...current,
                          workingHoursStart: event.target.value,
                        }))
                      }
                    />
                  </label>
                  <label className="block space-y-2">
                    <span className="text-sm font-semibold text-slate-700">Working hours end</span>
                    <input
                      type="time"
                      className={inputClassName}
                      value={slaForm.workingHoursEnd}
                      onChange={(event) =>
                        setSlaForm((current) => ({
                          ...current,
                          workingHoursEnd: event.target.value,
                        }))
                      }
                    />
                  </label>
                </div>
                <button
                  type="submit"
                  disabled={saving || !canEditSettings}
                  className="rounded-xl bg-slate-900 px-4 py-3 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60"
                >
                  {saving ? 'Saving...' : 'Save SLA Settings'}
                </button>
              </form>
            </section>
          </div>

          <div className="grid gap-6 xl:grid-cols-[1fr_1fr]">
            <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
                    Country Workflows
                  </p>
                  <h3 className="mt-2 text-xl font-semibold text-slate-900">
                    Country-specific counselling operations
                  </h3>
                </div>
                <div className="inline-flex items-center gap-2 rounded-full bg-teal-50 px-3 py-1 text-xs font-semibold text-teal-700">
                  <Globe2 className="h-4 w-4" />
                  Dynamic country rules
                </div>
              </div>

              <div className="mt-6 grid gap-4 lg:grid-cols-[280px_minmax(0,1fr)]">
                <div className="space-y-3">
                  {(summary?.countryWorkflows || []).map((workflow) => (
                    <button
                      key={workflow._id}
                      type="button"
                      onClick={() =>
                        setWorkflowForm({
                          country: workflow.country || '',
                          leadStages: (workflow.leadStages || [])
                            .map((stage) => stage.label)
                            .join(', '),
                          applicationStages: (workflow.applicationStages || [])
                            .map((stage) => stage.label)
                            .join(', '),
                          documentChecklist: (workflow.documentChecklist || [])
                            .map((item) => item.name)
                            .join(', '),
                          initialHours: workflow.followUpRules?.initialHours || 8,
                          recurringHours: workflow.followUpRules?.recurringHours || 48,
                          overdueReminderHours:
                            workflow.followUpRules?.overdueReminderHours || 24,
                          cadenceLabel: workflow.followUpRules?.cadenceLabel || '',
                          firstResponseHours: workflow.slaRules?.firstResponseHours || 4,
                          firstFollowUpHours: workflow.slaRules?.firstFollowUpHours || 8,
                          offerDecisionHours: workflow.slaRules?.offerDecisionHours || 72,
                        })
                      }
                      className="w-full rounded-2xl border border-slate-200 p-4 text-left transition hover:border-teal-300 hover:bg-teal-50/60"
                    >
                      <p className="font-semibold text-slate-900">{workflow.country}</p>
                      <p className="mt-1 text-sm text-slate-500">
                        {(workflow.leadStages || []).map((stage) => stage.label).join(' -> ')}
                      </p>
                    </button>
                  ))}
                </div>

                <form className="space-y-4" onSubmit={handleSaveWorkflow}>
                  <label className="block space-y-2">
                    <span className="text-sm font-semibold text-slate-700">Country</span>
                    <input
                      className={inputClassName}
                      value={workflowForm.country}
                      onChange={(event) =>
                        setWorkflowForm((current) => ({
                          ...current,
                          country: event.target.value,
                        }))
                      }
                    />
                  </label>
                  {[
                    ['leadStages', 'Lead stages (comma separated)'],
                    ['applicationStages', 'Application stages (comma separated)'],
                    ['documentChecklist', 'Document checklist (comma separated)'],
                  ].map(([field, label]) => (
                    <label key={field} className="block space-y-2">
                      <span className="text-sm font-semibold text-slate-700">{label}</span>
                      <textarea
                        rows={3}
                        className={inputClassName}
                        value={workflowForm[field]}
                        onChange={(event) =>
                          setWorkflowForm((current) => ({
                            ...current,
                            [field]: event.target.value,
                          }))
                        }
                      />
                    </label>
                  ))}
                  <div className="grid gap-4 md:grid-cols-2">
                    {[
                      ['initialHours', 'Initial follow-up hours'],
                      ['recurringHours', 'Recurring follow-up hours'],
                      ['overdueReminderHours', 'Overdue reminder hours'],
                      ['firstResponseHours', 'First response SLA'],
                      ['firstFollowUpHours', 'First follow-up SLA'],
                      ['offerDecisionHours', 'Offer decision SLA'],
                    ].map(([field, label]) => (
                      <label key={field} className="block space-y-2">
                        <span className="text-sm font-semibold text-slate-700">{label}</span>
                        <input
                          type="number"
                          min="1"
                          className={inputClassName}
                          value={workflowForm[field]}
                          onChange={(event) =>
                            setWorkflowForm((current) => ({
                              ...current,
                              [field]: Number(event.target.value || 0),
                            }))
                          }
                        />
                      </label>
                    ))}
                  </div>
                  <label className="block space-y-2">
                    <span className="text-sm font-semibold text-slate-700">Cadence label</span>
                    <input
                      className={inputClassName}
                      value={workflowForm.cadenceLabel}
                      onChange={(event) =>
                        setWorkflowForm((current) => ({
                          ...current,
                          cadenceLabel: event.target.value,
                        }))
                      }
                    />
                  </label>
                <button
                  type="submit"
                  disabled={savingWorkflow || !canEditSettings}
                  className="rounded-xl bg-slate-900 px-4 py-3 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60"
                >
                  {savingWorkflow ? 'Saving...' : 'Save Workflow'}
                </button>
                </form>
              </div>
            </section>

            <section
              id="users-section"
              className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm"
            >
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
                    Billing & Plan
                  </p>
                  <h3 className="mt-2 text-xl font-semibold text-slate-900">
                    Subscription limits and feature access
                  </h3>
                </div>
                <div className="inline-flex items-center gap-2 rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700">
                  <CreditCard className="h-4 w-4" />
                  Owner-controlled billing
                </div>
              </div>

              <div className="mt-6 space-y-4">
                <div className="grid gap-4 md:grid-cols-2">
                  <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                    <p className="text-sm font-semibold text-slate-700">Current plan</p>
                    <p className="mt-2 text-lg font-semibold text-slate-900">
                      {summary?.subscription?.plan || 'Plan not set'}
                    </p>
                    <p className="mt-1 text-sm text-slate-500">
                      {summary?.subscription?.billingCycle || 'Billing cycle unavailable'}
                    </p>
                  </div>
                  <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                    <p className="text-sm font-semibold text-slate-700">Billing status</p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      <StatusPill
                        tone={
                          summary?.subscription?.status === 'active'
                            ? 'completed'
                            : summary?.subscription?.status === 'trial'
                              ? 'due_today'
                              : 'overdue'
                        }
                      >
                        {summary?.subscription?.status || 'unknown'}
                      </StatusPill>
                      {summary?.subscription?.paymentStatus ? (
                        <StatusPill tone="pending">
                          {summary.subscription.paymentStatus}
                        </StatusPill>
                      ) : null}
                    </div>
                    <p className="mt-3 text-sm text-slate-500">
                      Renewal:{' '}
                      {summary?.subscription?.renewalDate
                        ? new Date(summary.subscription.renewalDate).toLocaleDateString()
                        : summary?.subscription?.nextInvoiceDate
                          ? new Date(summary.subscription.nextInvoiceDate).toLocaleDateString()
                          : 'Not scheduled'}
                    </p>
                  </div>
                </div>

                <div className="grid gap-4 md:grid-cols-2">
                  <div className="rounded-2xl border border-slate-200 p-4">
                    <p className="text-sm font-semibold text-slate-900">Usage snapshot</p>
                    <div className="mt-3 space-y-2 text-sm text-slate-600">
                      <p>
                        Users: {summary?.subscription?.usage?.activeUsers || 0}/
                        {summary?.subscription?.userLimit || 0}
                      </p>
                      <p>
                        Branches: {summary?.subscription?.usage?.branches || 0}/
                        {summary?.subscription?.branchLimit || 0}
                      </p>
                      <p>
                        Leads this month: {summary?.subscription?.usage?.leadsThisMonth || 0}/
                        {summary?.subscription?.leadLimitMonthly || 0}
                      </p>
                      <p>
                        Applications this month:{' '}
                        {summary?.subscription?.usage?.applicationsThisMonth || 0}/
                        {summary?.subscription?.applicationLimitMonthly || 0}
                      </p>
                    </div>
                  </div>
                  <div className="rounded-2xl border border-slate-200 p-4">
                    <p className="text-sm font-semibold text-slate-900">Feature entitlements</p>
                    {Object.entries(summary?.subscription?.featureAccess || {}).length ? (
                      <div className="mt-3 flex flex-wrap gap-2">
                        {Object.entries(summary?.subscription?.featureAccess || {}).map(
                          ([key, value]) => (
                            <StatusPill key={key} tone={value ? 'completed' : 'lost'}>
                              {key}
                            </StatusPill>
                          )
                        )}
                      </div>
                    ) : (
                      <p className="mt-3 text-sm text-slate-500">
                        Feature entitlements will appear here once the subscription is configured.
                      </p>
                    )}
                  </div>
                </div>

                <div className="grid gap-4 md:grid-cols-2">
                  <div className="rounded-2xl border border-slate-200 p-4">
                    <p className="text-sm font-semibold text-slate-900">Subscription invoices</p>
                    <div className="mt-3 space-y-2 text-sm text-slate-600">
                      <p>
                        Paid: {summary?.subscriptionInvoiceSummary?.paidCount || 0}
                      </p>
                      <p>
                        Pending: {summary?.subscriptionInvoiceSummary?.pendingCount || 0}
                      </p>
                      <p>
                        Overdue: {summary?.subscriptionInvoiceSummary?.overdueCount || 0}
                      </p>
                    </div>
                  </div>
                  <div className="rounded-2xl border border-slate-200 p-4">
                    <p className="text-sm font-semibold text-slate-900">Recent billing notices</p>
                    {(summary?.subscriptionInvoices || []).length ? (
                      <div className="mt-3 space-y-2 text-sm text-slate-600">
                        {(summary.subscriptionInvoices || []).slice(0, 3).map((invoice) => (
                          <div
                            key={invoice._id}
                            className="flex items-center justify-between gap-3 rounded-2xl bg-slate-50 px-3 py-2"
                          >
                            <div>
                              <p className="font-medium text-slate-900">{invoice.invoiceNumber}</p>
                              <p className="text-xs text-slate-500">
                                Due {new Date(invoice.dueDate).toLocaleDateString()}
                              </p>
                            </div>
                            <StatusPill
                              tone={
                                invoice.status === 'paid'
                                  ? 'completed'
                                  : invoice.status === 'overdue'
                                    ? 'overdue'
                                    : 'pending'
                              }
                            >
                              {invoice.status}
                            </StatusPill>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="mt-3 text-sm text-slate-500">
                        Owner-issued subscription invoices will appear here when billing is active.
                      </p>
                    )}
                  </div>
                </div>

                {summary?.subscription?.limitStatus?.warnings?.length ? (
                  <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
                    <p className="font-semibold">Plan usage notice</p>
                    <div className="mt-2 space-y-1">
                      {summary.subscription.limitStatus.warnings.map((warning) => (
                        <p key={warning.key}>- {warning.message}</p>
                      ))}
                    </div>
                  </div>
                ) : null}

                <div className="rounded-2xl bg-slate-50 p-4 text-sm text-slate-600">
                  Subscription pricing, activation, suspension, upgrades, and invoice controls are
                  managed by the Platform Owner control center. Tenant admins can review plan,
                  invoice, and status details here but cannot change commercial settings directly.
                </div>
              </div>
            </section>
          </div>

          <div className="grid gap-6 xl:grid-cols-[1fr_1fr]">
            <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
                Role Matrix
              </p>
              <h3 className="mt-2 text-xl font-semibold text-slate-900">
                Default and custom roles
              </h3>
              <div className="mt-6 space-y-3">
                {(summary?.roles || []).map((role) => (
                  <div key={role._id} className="rounded-2xl border border-slate-200 p-4">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <p className="font-semibold text-slate-900">{role.name}</p>
                        <p className="mt-1 text-sm text-slate-500">
                          {role.description || 'Role description not set'}
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {role.isSystem ? <StatusPill tone="completed">System</StatusPill> : null}
                        {role.isHeadOffice ? <StatusPill tone="converted">Head Office</StatusPill> : null}
                        {role.managerEnabled ? <StatusPill tone="due_today">Manager</StatusPill> : null}
                      </div>
                    </div>
                    <p className="mt-3 text-xs font-semibold uppercase tracking-[0.15em] text-slate-500">
                      {role.permissions?.length || 0} permission groups
                    </p>
                  </div>
                ))}
              </div>
            </section>

            <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
                User Access
              </p>
              <h3 className="mt-2 text-xl font-semibold text-slate-900">
                Tenant staff roster
              </h3>
              <div className="mt-6 overflow-x-auto">
                <table className="w-full min-w-[620px] text-left">
                  <thead className="border-b border-slate-200 text-xs uppercase tracking-[0.2em] text-slate-500">
                    <tr>
                      <th className="pb-3">User</th>
                      <th className="pb-3">Role</th>
                      <th className="pb-3">Branch</th>
                      <th className="pb-3">Access</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(summary?.users || []).map((user) => (
                      <tr key={user._id}>
                        <td className="py-4">
                          <p className="font-semibold text-slate-900">{user.name}</p>
                          <p className="text-sm text-slate-500">{user.email}</p>
                        </td>
                        <td className="py-4 text-sm text-slate-600">
                          {user.primaryRoleKey || user.role}
                        </td>
                        <td className="py-4 text-sm text-slate-600">
                          {user.branchId?.name || (user.isHeadOffice ? 'Head Office' : 'Unassigned')}
                        </td>
                        <td className="py-4">
                          <div className="flex flex-wrap gap-2">
                            <StatusPill tone={user.isActive ? 'completed' : 'lost'}>
                              {user.isActive ? 'Active' : 'Inactive'}
                            </StatusPill>
                            {user.isHeadOffice ? <StatusPill tone="converted">Head Office</StatusPill> : null}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </div>

          <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
              Audit Trail
            </p>
            <h3 className="mt-2 text-xl font-semibold text-slate-900">
              Recent sensitive activity
            </h3>
            <div className="mt-6 space-y-3">
              {(summary?.recentAuditLogs || []).map((log) => (
                <div key={log._id} className="rounded-2xl border border-slate-200 p-4">
                  <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
                    <div>
                      <p className="font-semibold text-slate-900">
                        {log.action} on {log.resource}
                      </p>
                      <p className="mt-1 text-sm text-slate-500">
                        {log.userName || 'System'} / {new Date(log.createdAt).toLocaleString()}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {log.module ? <StatusPill tone="pending">{log.module}</StatusPill> : null}
                      <StatusPill tone={log.status === 'failure' ? 'lost' : 'completed'}>
                        {log.status || 'success'}
                      </StatusPill>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      ) : null}
    </AppShell>
  );
}
