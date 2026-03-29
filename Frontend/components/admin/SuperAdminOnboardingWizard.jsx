'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, ArrowRight, RefreshCcw, Sparkles, Wand2 } from 'lucide-react';
import {
  ErrorState,
  LoadingState,
  StatusPill,
  formatRoleLabel,
} from '@/components/app/shared';
import { superAdminAPI } from '@/services/api';

const STEPS = [
  'Create Tenant',
  'Brand Setup',
  'Organization Setup',
  'Admin User Setup',
  'Workflow Setup',
  'Role & Access',
  'Starter Data',
  'Review & Activate',
];

const ROLE_OPTIONS = [
  {
    key: 'head_office_admin',
    label: 'Tenant Admin',
    description: 'Full tenant-wide control for approvals, settings, billing visibility, and users.',
  },
  {
    key: 'frontdesk',
    label: 'Frontdesk',
    description: 'First-response intake, document capture, and enquiry handling.',
  },
  {
    key: 'follow_up_team',
    label: 'Counsellor / Follow-up',
    description: 'Lead nurturing, counselling, reminders, and follow-up queues.',
  },
  {
    key: 'application_officer',
    label: 'Application Officer',
    description: 'Application processing, checklists, and document completion.',
  },
  {
    key: 'accountant',
    label: 'Accountant',
    description: 'Billing, invoice, commission, and finance visibility.',
  },
  {
    key: 'branch_manager',
    label: 'Branch Manager',
    description: 'Branch-level oversight for multi-branch operations and workload visibility.',
  },
  {
    key: 'agent',
    label: 'Agent',
    description: 'Agent-side intake and limited portal access for referred prospects.',
  },
];

const inputClassName =
  'w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-900 outline-none transition focus:border-teal-500 focus:bg-white';

const textareaClassName = `${inputClassName} min-h-[120px] resize-y`;

const createEmptyBranch = () => ({
  name: '',
  code: '',
  city: '',
  country: '',
  email: '',
  contactNumber: '',
  address: '',
  countriesServed: '',
  destinationCountries: '',
  visibility: 'branch',
});

const createEmptyWorkflow = (country = '') => ({
  country,
  leadStages: '',
  applicationStages: '',
  documentChecklist: '',
  initialHours: 6,
  recurringHours: 48,
  overdueReminderHours: 24,
  firstResponseHours: 4,
  firstFollowUpHours: 8,
  offerDecisionHours: 72,
});

const normalizeList = (value = '') =>
  String(value || '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);

const buildPassword = () => {
  const alphabet =
    'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%&*?';
  const values = new Uint32Array(14);

  if (globalThis.crypto?.getRandomValues) {
    globalThis.crypto.getRandomValues(values);
  } else {
    values.forEach((_, index) => {
      values[index] = Math.floor(Math.random() * alphabet.length);
    });
  }

  return Array.from(values, (value) => alphabet[value % alphabet.length]).join('');
};

const mergeWorkflowWithRecommendation = (workflow = {}) => ({
  ...createEmptyWorkflow(workflow.country || ''),
  country: workflow.country || '',
  leadStages: Array.isArray(workflow.leadStages) ? workflow.leadStages.join(', ') : '',
  applicationStages: Array.isArray(workflow.applicationStages)
    ? workflow.applicationStages.join(', ')
    : '',
  documentChecklist: Array.isArray(workflow.documentChecklist)
    ? workflow.documentChecklist
        .map((item) => (typeof item === 'string' ? item : item?.name))
        .filter(Boolean)
        .join(', ')
    : '',
  initialHours: workflow.followUpRules?.initialHours ?? 6,
  recurringHours: workflow.followUpRules?.recurringHours ?? 48,
  overdueReminderHours: workflow.followUpRules?.overdueReminderHours ?? 24,
  firstResponseHours: workflow.slaRules?.firstResponseHours ?? 4,
  firstFollowUpHours: workflow.slaRules?.firstFollowUpHours ?? 8,
  offerDecisionHours: workflow.slaRules?.offerDecisionHours ?? 72,
});

const createInitialForm = () => ({
  consultancy: {
    name: '',
    email: '',
    phone: '',
    country: 'Nepal',
    timezone: 'Asia/Kathmandu',
    website: '',
    description: '',
    currency: 'USD',
  },
  plan: {
    key: 'starter',
    status: 'trial',
    billingCycle: 'monthly',
  },
  activation: {
    activateWorkspace: true,
  },
  branding: {
    primaryColor: '#0f766e',
    secondaryColor: '#0f172a',
    accentColor: '#2dd4bf',
    fontFamily: 'DM Sans',
    logo: '',
    supportEmail: '',
    loginHeading: 'Sign in to your education operations workspace',
    loginSubheading:
      'Manage counselling, applications, billing, and branch operations from one tenant-safe CRM.',
  },
  organizationSetup: {
    headOfficeName: 'Head Office',
    countriesServed: '',
    destinationCountries: '',
    branchVisibilityMode: 'isolated',
    customDomain: '',
  },
  adminUser: {
    name: '',
    email: '',
    password: '',
    phone: '',
    countries: '',
  },
  onboardingProfile: {
    serviceOfferings: 'Study Abroad, Visa Support',
    businessModel: 'consultancy',
    teamSize: 5,
    rolesNeeded: '',
    workflowPreference: 'country_driven',
    followUpProcessStyle: 'balanced',
    targetDestinationCountries: '',
  },
  templateKey: '',
  workflowSetup: {
    useRecommendedWorkflows: true,
    notificationCadence: 'weekday',
    overdueReminders: true,
    countryWorkflows: [],
    slaConfig: {
      firstResponseHours: 4,
      firstFollowUpHours: 8,
      maxHoursBetweenFollowUps: 48,
      overdueReminderHours: 24,
      transferApprovalHours: 24,
      transferApprovalRequired: false,
    },
  },
  roleSetup: {
    enabledRoleKeys: ['head_office_admin', 'frontdesk', 'follow_up_team', 'application_officer'],
  },
  starterData: {
    includeSampleCatalog: false,
    includeSampleLeads: false,
    includeSampleStudents: false,
  },
  branches: [createEmptyBranch()],
});

export default function SuperAdminOnboardingWizard() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [generatingRecommendation, setGeneratingRecommendation] = useState(false);
  const [error, setError] = useState('');
  const [step, setStep] = useState(0);
  const [templates, setTemplates] = useState([]);
  const [billingPlans, setBillingPlans] = useState([]);
  const [recommendation, setRecommendation] = useState(null);
  const [applyAiSetup, setApplyAiSetup] = useState(true);
  const [form, setForm] = useState(createInitialForm);

  const selectedPlan = useMemo(
    () => billingPlans.find((plan) => plan.key === form.plan.key) || null,
    [billingPlans, form.plan.key]
  );

  const selectedTemplate = useMemo(
    () => templates.find((template) => template.key === form.templateKey) || null,
    [templates, form.templateKey]
  );

  const loadDependencies = async () => {
    setLoading(true);
    setError('');
    try {
      const [templatesResponse, plansResponse] = await Promise.all([
        superAdminAPI.getTemplates(),
        superAdminAPI.getBillingPlans(),
      ]);
      const nextTemplates = templatesResponse.data?.data?.templates || [];
      const nextPlans = plansResponse.data?.data?.plans || [];

      setTemplates(nextTemplates);
      setBillingPlans(nextPlans);
      setForm((current) => ({
        ...current,
        templateKey: current.templateKey || nextTemplates[0]?.key || '',
        plan: {
          ...current.plan,
          key: current.plan.key || nextPlans[0]?.key || 'starter',
        },
      }));
    } catch (requestError) {
      setError(
        requestError?.response?.data?.message ||
          requestError?.message ||
          'Failed to load onboarding dependencies.'
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDependencies();
  }, []);

  const updateSection = (section, field, value) => {
    setForm((current) => ({
      ...current,
      [section]: {
        ...current[section],
        [field]: value,
      },
    }));
  };

  const updateNestedSection = (section, nestedSection, field, value) => {
    setForm((current) => ({
      ...current,
      [section]: {
        ...current[section],
        [nestedSection]: {
          ...current[section][nestedSection],
          [field]: value,
        },
      },
    }));
  };

  const updateBranch = (index, field, value) => {
    setForm((current) => ({
      ...current,
      branches: current.branches.map((branch, branchIndex) =>
        branchIndex === index ? { ...branch, [field]: value } : branch
      ),
    }));
  };

  const addBranch = () => {
    setForm((current) => ({
      ...current,
      branches: [...current.branches, createEmptyBranch()],
    }));
  };

  const removeBranch = (index) => {
    setForm((current) => ({
      ...current,
      branches: current.branches.filter((_, branchIndex) => branchIndex !== index),
    }));
  };

  const updateWorkflow = (index, field, value) => {
    setForm((current) => ({
      ...current,
      workflowSetup: {
        ...current.workflowSetup,
        countryWorkflows: current.workflowSetup.countryWorkflows.map((workflow, workflowIndex) =>
          workflowIndex === index ? { ...workflow, [field]: value } : workflow
        ),
      },
    }));
  };

  const addWorkflow = (country = '') => {
    setForm((current) => ({
      ...current,
      workflowSetup: {
        ...current.workflowSetup,
        countryWorkflows: [...current.workflowSetup.countryWorkflows, createEmptyWorkflow(country)],
      },
    }));
  };

  const removeWorkflow = (index) => {
    setForm((current) => ({
      ...current,
      workflowSetup: {
        ...current.workflowSetup,
        countryWorkflows: current.workflowSetup.countryWorkflows.filter(
          (_, workflowIndex) => workflowIndex !== index
        ),
      },
    }));
  };

  const toggleRole = (roleKey) => {
    setForm((current) => {
      const activeRoles = new Set(current.roleSetup.enabledRoleKeys);
      if (roleKey === 'head_office_admin') {
        activeRoles.add('head_office_admin');
      } else if (activeRoles.has(roleKey)) {
        activeRoles.delete(roleKey);
      } else {
        activeRoles.add(roleKey);
      }

      return {
        ...current,
        roleSetup: {
          ...current.roleSetup,
          enabledRoleKeys: Array.from(activeRoles),
        },
      };
    });
  };

  const applyRecommendationToForm = () => {
    if (!recommendation) {
      return;
    }

    setForm((current) => ({
      ...current,
      onboardingProfile: {
        ...current.onboardingProfile,
        rolesNeeded:
          current.onboardingProfile.rolesNeeded ||
          (recommendation.roles || []).map((role) => formatRoleLabel(role.roleKey)).join(', '),
      },
      roleSetup: {
        ...current.roleSetup,
        enabledRoleKeys: [
          'head_office_admin',
          ...(recommendation.roles || []).map((role) => role.roleKey),
        ],
      },
      workflowSetup: {
        ...current.workflowSetup,
        countryWorkflows: (recommendation.workflows || []).map((workflow) =>
          mergeWorkflowWithRecommendation(workflow)
        ),
      },
    }));
  };

  const syncDestinationWorkflows = () => {
    const countries = [
      ...normalizeList(form.organizationSetup.destinationCountries),
      ...normalizeList(form.onboardingProfile.targetDestinationCountries),
    ];
    const uniqueCountries = [...new Set(countries)];

    if (!uniqueCountries.length) {
      return;
    }

    setForm((current) => {
      const existingCountries = new Set(
        current.workflowSetup.countryWorkflows.map((workflow) => workflow.country)
      );
      const nextWorkflows = [...current.workflowSetup.countryWorkflows];

      uniqueCountries.forEach((country) => {
        if (!existingCountries.has(country)) {
          nextWorkflows.push(createEmptyWorkflow(country));
        }
      });

      return {
        ...current,
        workflowSetup: {
          ...current.workflowSetup,
          countryWorkflows: nextWorkflows,
        },
      };
    });
  };

  const generateRecommendation = async () => {
    setGeneratingRecommendation(true);
    setError('');
    try {
      const response = await superAdminAPI.getOnboardingRecommendation({
        consultancy: form.consultancy,
        branches: form.branches,
        onboardingProfile: {
          ...form.onboardingProfile,
          targetDestinationCountries:
            form.organizationSetup.destinationCountries ||
            form.onboardingProfile.targetDestinationCountries,
          rolesNeeded:
            form.onboardingProfile.rolesNeeded ||
            form.roleSetup.enabledRoleKeys.map((roleKey) => formatRoleLabel(roleKey)).join(', '),
        },
        templateKey: form.templateKey,
      });
      setRecommendation(response.data?.data?.recommendation || null);
    } catch (requestError) {
      setError(
        requestError?.response?.data?.message ||
          requestError?.message ||
          'Failed to generate onboarding recommendations.'
      );
    } finally {
      setGeneratingRecommendation(false);
    }
  };

  const submitTenant = async () => {
    if (
      !form.consultancy.name ||
      !form.consultancy.email ||
      !form.adminUser.name ||
      !form.adminUser.email ||
      !form.adminUser.password
    ) {
      setError('Consultancy and admin details are required before activation.');
      return;
    }

    const payload = {
      consultancy: form.consultancy,
      plan: form.plan,
      activation: form.activation,
      branding: form.branding,
      organizationSetup: {
        ...form.organizationSetup,
        countriesServed: normalizeList(form.organizationSetup.countriesServed),
        destinationCountries: normalizeList(form.organizationSetup.destinationCountries),
      },
      adminUser: {
        ...form.adminUser,
        countries: normalizeList(form.adminUser.countries),
      },
      onboardingProfile: {
        ...form.onboardingProfile,
        targetDestinationCountries:
          form.organizationSetup.destinationCountries ||
          form.onboardingProfile.targetDestinationCountries,
      },
      templateKey: form.templateKey,
      workflowSetup: {
        ...form.workflowSetup,
        countryWorkflows: form.workflowSetup.countryWorkflows
          .filter((workflow) => workflow.country)
          .map((workflow) => ({
            country: workflow.country,
            leadStages: normalizeList(workflow.leadStages),
            applicationStages: normalizeList(workflow.applicationStages),
            documentChecklist: normalizeList(workflow.documentChecklist),
            followUpRules: {
              initialHours: Number(workflow.initialHours || 6),
              recurringHours: Number(workflow.recurringHours || 48),
              overdueReminderHours: Number(workflow.overdueReminderHours || 24),
            },
            slaRules: {
              firstResponseHours: Number(workflow.firstResponseHours || 4),
              firstFollowUpHours: Number(workflow.firstFollowUpHours || 8),
              offerDecisionHours: Number(workflow.offerDecisionHours || 72),
            },
          })),
      },
      roleSetup: {
        ...form.roleSetup,
        enabledRoleKeys: Array.from(new Set(form.roleSetup.enabledRoleKeys)),
      },
      starterData: form.starterData,
      branches: form.branches
        .filter((branch) => branch.name)
        .map((branch) => ({
          ...branch,
          countriesServed: normalizeList(branch.countriesServed),
          destinationCountries: normalizeList(branch.destinationCountries),
        })),
      aiSetup: {
        applyRecommendations: applyAiSetup,
        recommendation,
      },
    };

    setSaving(true);
    setError('');
    try {
      const response = await superAdminAPI.createTenant(payload);
      const tenantId = response.data?.data?.tenant?.id;
      router.push(tenantId ? `/platform/tenants/${tenantId}` : '/platform/tenants');
    } catch (requestError) {
      setError(
        requestError?.response?.data?.message ||
          requestError?.message ||
          'Failed to create tenant.'
      );
    } finally {
      setSaving(false);
    }
  };

  const selectedRolesCount = form.roleSetup.enabledRoleKeys.length;
  const starterSelections = Object.values(form.starterData).filter(Boolean).length;
  const configuredBranches = form.branches.filter((branch) => branch.name).length;

  if (loading) {
    return <LoadingState label="Preparing onboarding wizard..." />;
  }

  return (
    <div className="space-y-8">
      {error ? <ErrorState message={error} onRetry={loadDependencies} /> : null}

      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.25em] text-teal-700">
          Platform Owner Onboarding
        </p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight text-slate-950">
          Launch a new consultancy tenant
        </h1>
        <p className="mt-2 max-w-4xl text-sm leading-6 text-slate-600">
          Create the tenant, configure branding and organization defaults, choose workflow and
          access packages, and optionally preload safe starter data before activation.
        </p>
      </div>

      <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="grid gap-4 xl:grid-cols-8">
          {STEPS.map((label, index) => (
            <div key={label} className="rounded-2xl border border-slate-200 p-4">
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
                Step {index + 1}
              </p>
              <p className="mt-2 font-semibold text-slate-900">{label}</p>
              <div className="mt-3">
                <StatusPill
                  tone={index < step ? 'completed' : index === step ? 'due_today' : 'pending'}
                >
                  {index < step ? 'Done' : index === step ? 'Current' : 'Pending'}
                </StatusPill>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
        {step === 0 ? (
          <div className="grid gap-4 md:grid-cols-2">
            <input
              className={inputClassName}
              placeholder="Consultancy name"
              value={form.consultancy.name}
              onChange={(event) => updateSection('consultancy', 'name', event.target.value)}
            />
            <input
              className={inputClassName}
              placeholder="Company email"
              value={form.consultancy.email}
              onChange={(event) => updateSection('consultancy', 'email', event.target.value)}
            />
            <input
              className={inputClassName}
              placeholder="Contact phone"
              value={form.consultancy.phone}
              onChange={(event) => updateSection('consultancy', 'phone', event.target.value)}
            />
            <input
              className={inputClassName}
              placeholder="Website"
              value={form.consultancy.website}
              onChange={(event) => updateSection('consultancy', 'website', event.target.value)}
            />
            <input
              className={inputClassName}
              placeholder="Country"
              value={form.consultancy.country}
              onChange={(event) => updateSection('consultancy', 'country', event.target.value)}
            />
            <input
              className={inputClassName}
              placeholder="Timezone"
              value={form.consultancy.timezone}
              onChange={(event) => updateSection('consultancy', 'timezone', event.target.value)}
            />
            <input
              className={inputClassName}
              placeholder="Currency"
              value={form.consultancy.currency}
              onChange={(event) => updateSection('consultancy', 'currency', event.target.value)}
            />
            <select
              className={inputClassName}
              value={form.plan.key}
              onChange={(event) => updateSection('plan', 'key', event.target.value)}
            >
              {billingPlans.map((plan) => (
                <option key={plan.key} value={plan.key}>
                  {plan.name}
                </option>
              ))}
            </select>
            <select
              className={inputClassName}
              value={form.plan.status}
              onChange={(event) => updateSection('plan', 'status', event.target.value)}
            >
              <option value="trial">Trial</option>
              <option value="active">Active</option>
              <option value="past_due">Past due</option>
            </select>
            <select
              className={inputClassName}
              value={form.plan.billingCycle}
              onChange={(event) => updateSection('plan', 'billingCycle', event.target.value)}
            >
              <option value="monthly">Monthly</option>
              <option value="yearly">Yearly</option>
            </select>
            <label className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={form.activation.activateWorkspace}
                onChange={(event) =>
                  updateSection('activation', 'activateWorkspace', event.target.checked)
                }
              />
              Activate workspace immediately
            </label>
            <textarea
              className={`${textareaClassName} md:col-span-2`}
              placeholder="Consultancy description"
              value={form.consultancy.description}
              onChange={(event) =>
                updateSection('consultancy', 'description', event.target.value)
              }
            />
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-600 md:col-span-2">
              <p className="font-semibold text-slate-900">{selectedPlan?.name || 'Plan summary'}</p>
              <p className="mt-2">Users: {selectedPlan?.userLimit || 0}</p>
              <p>Branches: {selectedPlan?.branchLimit || 0}</p>
              <p>
                Workflow access:{' '}
                {selectedPlan?.featureAccess?.advancedWorkflows ? 'Advanced' : 'Core'}
              </p>
            </div>
          </div>
        ) : null}

        {step === 1 ? (
          <div className="grid gap-4 md:grid-cols-2">
            <input
              className={inputClassName}
              placeholder="Primary color"
              value={form.branding.primaryColor}
              onChange={(event) => updateSection('branding', 'primaryColor', event.target.value)}
            />
            <input
              className={inputClassName}
              placeholder="Secondary color"
              value={form.branding.secondaryColor}
              onChange={(event) => updateSection('branding', 'secondaryColor', event.target.value)}
            />
            <input
              className={inputClassName}
              placeholder="Accent color"
              value={form.branding.accentColor}
              onChange={(event) => updateSection('branding', 'accentColor', event.target.value)}
            />
            <input
              className={inputClassName}
              placeholder="Font family"
              value={form.branding.fontFamily}
              onChange={(event) => updateSection('branding', 'fontFamily', event.target.value)}
            />
            <input
              className={inputClassName}
              placeholder="Logo URL"
              value={form.branding.logo}
              onChange={(event) => updateSection('branding', 'logo', event.target.value)}
            />
            <input
              className={inputClassName}
              placeholder="Support email"
              value={form.branding.supportEmail}
              onChange={(event) => updateSection('branding', 'supportEmail', event.target.value)}
            />
            <input
              className={inputClassName}
              placeholder="Login heading"
              value={form.branding.loginHeading}
              onChange={(event) => updateSection('branding', 'loginHeading', event.target.value)}
            />
            <input
              className={inputClassName}
              placeholder="Custom domain"
              value={form.organizationSetup.customDomain}
              onChange={(event) =>
                updateSection('organizationSetup', 'customDomain', event.target.value)
              }
            />
            <textarea
              className={`${textareaClassName} md:col-span-2`}
              placeholder="Login subheading"
              value={form.branding.loginSubheading}
              onChange={(event) =>
                updateSection('branding', 'loginSubheading', event.target.value)
              }
            />
          </div>
        ) : null}

        {step === 2 ? (
          <div className="space-y-4">
            <div className="grid gap-4 md:grid-cols-2">
              <input
                className={inputClassName}
                placeholder="Head office name"
                value={form.organizationSetup.headOfficeName}
                onChange={(event) =>
                  updateSection('organizationSetup', 'headOfficeName', event.target.value)
                }
              />
              <select
                className={inputClassName}
                value={form.organizationSetup.branchVisibilityMode}
                onChange={(event) =>
                  updateSection('organizationSetup', 'branchVisibilityMode', event.target.value)
                }
              >
                <option value="isolated">Branch isolated</option>
                <option value="shared">Shared tenant visibility</option>
              </select>
              <input
                className={inputClassName}
                placeholder="Countries served (comma separated)"
                value={form.organizationSetup.countriesServed}
                onChange={(event) =>
                  updateSection('organizationSetup', 'countriesServed', event.target.value)
                }
              />
              <input
                className={inputClassName}
                placeholder="Destination countries (comma separated)"
                value={form.organizationSetup.destinationCountries}
                onChange={(event) => {
                  updateSection('organizationSetup', 'destinationCountries', event.target.value);
                  updateSection(
                    'onboardingProfile',
                    'targetDestinationCountries',
                    event.target.value
                  );
                }}
              />
            </div>

            {form.branches.map((branch, index) => (
              <div
                key={`${branch.name || 'branch'}-${index}`}
                className="grid gap-4 rounded-2xl border border-slate-200 p-4 md:grid-cols-3"
              >
                <input
                  className={inputClassName}
                  placeholder="Branch name"
                  value={branch.name}
                  onChange={(event) => updateBranch(index, 'name', event.target.value)}
                />
                <input
                  className={inputClassName}
                  placeholder="Code"
                  value={branch.code}
                  onChange={(event) => updateBranch(index, 'code', event.target.value)}
                />
                <input
                  className={inputClassName}
                  placeholder="City"
                  value={branch.city}
                  onChange={(event) => updateBranch(index, 'city', event.target.value)}
                />
                <input
                  className={inputClassName}
                  placeholder="Country"
                  value={branch.country}
                  onChange={(event) => updateBranch(index, 'country', event.target.value)}
                />
                <input
                  className={inputClassName}
                  placeholder="Branch email"
                  value={branch.email}
                  onChange={(event) => updateBranch(index, 'email', event.target.value)}
                />
                <input
                  className={inputClassName}
                  placeholder="Contact number"
                  value={branch.contactNumber}
                  onChange={(event) => updateBranch(index, 'contactNumber', event.target.value)}
                />
                <input
                  className={inputClassName}
                  placeholder="Address"
                  value={branch.address}
                  onChange={(event) => updateBranch(index, 'address', event.target.value)}
                />
                <input
                  className={inputClassName}
                  placeholder="Countries served"
                  value={branch.countriesServed}
                  onChange={(event) => updateBranch(index, 'countriesServed', event.target.value)}
                />
                <input
                  className={inputClassName}
                  placeholder="Destination countries"
                  value={branch.destinationCountries}
                  onChange={(event) =>
                    updateBranch(index, 'destinationCountries', event.target.value)
                  }
                />
                <div className="md:col-span-3 flex gap-3">
                  <button
                    type="button"
                    onClick={() => removeBranch(index)}
                    className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-100"
                  >
                    Remove Branch
                  </button>
                </div>
              </div>
            ))}

            <button
              type="button"
              onClick={addBranch}
              className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-100"
            >
              Add Branch
            </button>
          </div>
        ) : null}

        {step === 3 ? (
          <div className="grid gap-4 md:grid-cols-2">
            <input
              className={inputClassName}
              placeholder="Tenant admin full name"
              value={form.adminUser.name}
              onChange={(event) => updateSection('adminUser', 'name', event.target.value)}
            />
            <input
              className={inputClassName}
              placeholder="Tenant admin email"
              value={form.adminUser.email}
              onChange={(event) => updateSection('adminUser', 'email', event.target.value)}
            />
            <div className="md:col-span-2 grid gap-4 md:grid-cols-[1fr_auto]">
              <input
                className={inputClassName}
                placeholder="Temporary password"
                type="text"
                value={form.adminUser.password}
                onChange={(event) => updateSection('adminUser', 'password', event.target.value)}
              />
              <button
                type="button"
                onClick={() => updateSection('adminUser', 'password', buildPassword())}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-100"
              >
                <Wand2 className="h-4 w-4" />
                Generate Password
              </button>
            </div>
            <input
              className={inputClassName}
              placeholder="Tenant admin phone"
              value={form.adminUser.phone}
              onChange={(event) => updateSection('adminUser', 'phone', event.target.value)}
            />
            <input
              className={inputClassName}
              placeholder="Destination coverage for admin (comma separated)"
              value={form.adminUser.countries}
              onChange={(event) => updateSection('adminUser', 'countries', event.target.value)}
            />
          </div>
        ) : null}
      </section>

      <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
        {step === 4 ? (
          <div className="space-y-6">
            <div className="grid gap-4 md:grid-cols-2">
              <select
                className={inputClassName}
                value={form.onboardingProfile.businessModel}
                onChange={(event) =>
                  updateSection('onboardingProfile', 'businessModel', event.target.value)
                }
              >
                <option value="consultancy">Consultancy</option>
                <option value="test_prep">Test Prep</option>
                <option value="hybrid">Hybrid</option>
              </select>
              <select
                className={inputClassName}
                value={form.onboardingProfile.workflowPreference}
                onChange={(event) =>
                  updateSection('onboardingProfile', 'workflowPreference', event.target.value)
                }
              >
                <option value="country_driven">Country driven</option>
                <option value="branch_driven">Branch driven</option>
                <option value="centralized">Centralized</option>
              </select>
              <select
                className={inputClassName}
                value={form.onboardingProfile.followUpProcessStyle}
                onChange={(event) => {
                  updateSection(
                    'onboardingProfile',
                    'followUpProcessStyle',
                    event.target.value
                  );
                  updateSection('workflowSetup', 'followUpStyle', event.target.value);
                }}
              >
                <option value="balanced">Balanced follow-up</option>
                <option value="intensive">Intensive follow-up</option>
                <option value="light_touch">Light touch</option>
              </select>
              <select
                className={inputClassName}
                value={form.workflowSetup.notificationCadence}
                onChange={(event) =>
                  updateSection('workflowSetup', 'notificationCadence', event.target.value)
                }
              >
                <option value="weekday">Weekday digest</option>
                <option value="daily">Daily digest</option>
                <option value="custom">Custom cadence</option>
              </select>
              <input
                className={inputClassName}
                placeholder="Service offerings"
                value={form.onboardingProfile.serviceOfferings}
                onChange={(event) =>
                  updateSection('onboardingProfile', 'serviceOfferings', event.target.value)
                }
              />
              <input
                className={inputClassName}
                placeholder="Team size"
                type="number"
                value={form.onboardingProfile.teamSize}
                onChange={(event) =>
                  updateSection('onboardingProfile', 'teamSize', event.target.value)
                }
              />
              <label className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={form.workflowSetup.useRecommendedWorkflows}
                  onChange={(event) =>
                    updateSection(
                      'workflowSetup',
                      'useRecommendedWorkflows',
                      event.target.checked
                    )
                  }
                />
                Use AI-recommended workflows when available
              </label>
              <label className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={form.workflowSetup.slaConfig.transferApprovalRequired}
                  onChange={(event) =>
                    updateNestedSection(
                      'workflowSetup',
                      'slaConfig',
                      'transferApprovalRequired',
                      event.target.checked
                    )
                  }
                />
                Require transfer approvals
              </label>
            </div>

            <div>
              <p className="text-sm font-semibold text-slate-900">Template package</p>
              <div className="mt-3 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
                {templates.map((template) => (
                  <button
                    key={template.key}
                    type="button"
                    onClick={() => setForm((current) => ({ ...current, templateKey: template.key }))}
                    className={`rounded-2xl border p-4 text-left transition ${
                      form.templateKey === template.key
                        ? 'border-slate-900 bg-slate-900 text-white'
                        : 'border-slate-200 bg-slate-50 text-slate-900 hover:bg-slate-100'
                    }`}
                  >
                    <p className="font-semibold">{template.name}</p>
                    <p className="mt-2 text-sm opacity-80">{template.description}</p>
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={syncDestinationWorkflows}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-100"
              >
                <RefreshCcw className="h-4 w-4" />
                Build From Destination Countries
              </button>
              <button
                type="button"
                onClick={generateRecommendation}
                disabled={generatingRecommendation}
                className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-3 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60"
              >
                <Sparkles className="h-4 w-4" />
                {generatingRecommendation ? 'Generating...' : 'Generate Recommendations'}
              </button>
              <button
                type="button"
                onClick={applyRecommendationToForm}
                disabled={!recommendation}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-100 disabled:opacity-50"
              >
                Apply Suggested Roles & Workflows
              </button>
            </div>

            <div className="space-y-4">
              {form.workflowSetup.countryWorkflows.map((workflow, index) => (
                <div
                  key={`${workflow.country || 'workflow'}-${index}`}
                  className="grid gap-4 rounded-2xl border border-slate-200 p-4 md:grid-cols-3"
                >
                  <input
                    className={inputClassName}
                    placeholder="Country"
                    value={workflow.country}
                    onChange={(event) => updateWorkflow(index, 'country', event.target.value)}
                  />
                  <input
                    className={inputClassName}
                    placeholder="Lead stages"
                    value={workflow.leadStages}
                    onChange={(event) => updateWorkflow(index, 'leadStages', event.target.value)}
                  />
                  <input
                    className={inputClassName}
                    placeholder="Application stages"
                    value={workflow.applicationStages}
                    onChange={(event) =>
                      updateWorkflow(index, 'applicationStages', event.target.value)
                    }
                  />
                  <input
                    className={inputClassName}
                    placeholder="Document checklist"
                    value={workflow.documentChecklist}
                    onChange={(event) =>
                      updateWorkflow(index, 'documentChecklist', event.target.value)
                    }
                  />
                  <input
                    className={inputClassName}
                    placeholder="Initial follow-up hours"
                    type="number"
                    value={workflow.initialHours}
                    onChange={(event) => updateWorkflow(index, 'initialHours', event.target.value)}
                  />
                  <input
                    className={inputClassName}
                    placeholder="Recurring follow-up hours"
                    type="number"
                    value={workflow.recurringHours}
                    onChange={(event) =>
                      updateWorkflow(index, 'recurringHours', event.target.value)
                    }
                  />
                  <input
                    className={inputClassName}
                    placeholder="Overdue reminder hours"
                    type="number"
                    value={workflow.overdueReminderHours}
                    onChange={(event) =>
                      updateWorkflow(index, 'overdueReminderHours', event.target.value)
                    }
                  />
                  <input
                    className={inputClassName}
                    placeholder="First response hours"
                    type="number"
                    value={workflow.firstResponseHours}
                    onChange={(event) =>
                      updateWorkflow(index, 'firstResponseHours', event.target.value)
                    }
                  />
                  <input
                    className={inputClassName}
                    placeholder="First follow-up hours"
                    type="number"
                    value={workflow.firstFollowUpHours}
                    onChange={(event) =>
                      updateWorkflow(index, 'firstFollowUpHours', event.target.value)
                    }
                  />
                  <div className="md:col-span-3 flex items-center gap-3">
                    <input
                      className={inputClassName}
                      placeholder="Offer / decision hours"
                      type="number"
                      value={workflow.offerDecisionHours}
                      onChange={(event) =>
                        updateWorkflow(index, 'offerDecisionHours', event.target.value)
                      }
                    />
                    <button
                      type="button"
                      onClick={() => removeWorkflow(index)}
                      className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-100"
                    >
                      Remove Workflow
                    </button>
                  </div>
                </div>
              ))}
              <button
                type="button"
                onClick={() => addWorkflow('')}
                className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-100"
              >
                Add Workflow
              </button>
            </div>
          </div>
        ) : null}

        {step === 5 ? (
          <div className="space-y-4">
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {ROLE_OPTIONS.map((role) => {
                const active = form.roleSetup.enabledRoleKeys.includes(role.key);
                return (
                  <button
                    key={role.key}
                    type="button"
                    onClick={() => toggleRole(role.key)}
                    className={`rounded-2xl border p-4 text-left transition ${
                      active
                        ? 'border-teal-500 bg-teal-50 text-slate-900'
                        : 'border-slate-200 bg-slate-50 text-slate-900 hover:bg-slate-100'
                    }`}
                  >
                    <p className="font-semibold">{role.label}</p>
                    <p className="mt-2 text-sm text-slate-600">{role.description}</p>
                    <div className="mt-4">
                      <StatusPill tone={active ? 'completed' : 'pending'}>
                        {active ? 'Enabled' : 'Disabled'}
                      </StatusPill>
                    </div>
                  </button>
                );
              })}
            </div>
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-600">
              <p className="font-semibold text-slate-900">Access note</p>
              <p className="mt-2">
                This step activates the default role package for the tenant. Fine-grained
                permission tuning still remains available later in the tenant organization settings.
              </p>
            </div>
          </div>
        ) : null}

        {step === 6 ? (
          <div className="grid gap-4 md:grid-cols-3">
            <label className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={form.starterData.includeSampleCatalog}
                onChange={(event) =>
                  updateSection('starterData', 'includeSampleCatalog', event.target.checked)
                }
              />
              <p className="mt-3 font-semibold text-slate-900">Sample catalog</p>
              <p className="mt-2">
                Seed a small university and course catalog so counsellors can start testing flows.
              </p>
            </label>
            <label className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={form.starterData.includeSampleLeads}
                onChange={(event) =>
                  updateSection('starterData', 'includeSampleLeads', event.target.checked)
                }
              />
              <p className="mt-3 font-semibold text-slate-900">Sample leads & follow-ups</p>
              <p className="mt-2">
                Create a starter pipeline with follow-up records so the dashboard and queues are not empty.
              </p>
            </label>
            <label className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={form.starterData.includeSampleStudents}
                onChange={(event) =>
                  updateSection('starterData', 'includeSampleStudents', event.target.checked)
                }
              />
              <p className="mt-3 font-semibold text-slate-900">Sample students & applications</p>
              <p className="mt-2">
                Add one starter student and application record for application-stage testing.
              </p>
            </label>
          </div>
        ) : null}

        {step === 7 ? (
          <div className="space-y-4">
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
                  Tenant
                </p>
                <p className="mt-2 font-semibold text-slate-900">
                  {form.consultancy.name || 'Pending name'}
                </p>
                <p className="mt-2 text-sm text-slate-600">{form.consultancy.email || 'No email yet'}</p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
                  Commercial Plan
                </p>
                <p className="mt-2 font-semibold text-slate-900">
                  {applyAiSetup && recommendation?.plan?.key
                    ? `${recommendation.plan.key} (AI suggested)`
                    : selectedPlan?.name || form.plan.key}
                </p>
                <p className="mt-2 text-sm text-slate-600">
                  Workspace: {form.activation.activateWorkspace ? 'Active on creation' : 'Created inactive'}
                </p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
                  Setup Scope
                </p>
                <p className="mt-2 text-sm text-slate-600">Branches: {configuredBranches}</p>
                <p className="mt-2 text-sm text-slate-600">Workflow packs: {form.workflowSetup.countryWorkflows.length}</p>
                <p className="mt-2 text-sm text-slate-600">Roles enabled: {selectedRolesCount}</p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
                  Starter Data
                </p>
                <p className="mt-2 text-sm text-slate-600">
                  {starterSelections ? `${starterSelections} starter bundle(s) selected` : 'No starter data'}
                </p>
                <p className="mt-2 text-sm text-slate-600">
                  Template: {selectedTemplate?.name || form.templateKey || 'None'}
                </p>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-5">
              <p className="font-semibold text-slate-900">Activation summary</p>
              <p className="mt-3 text-sm text-slate-600">
                Branding, organization defaults, role package, workflow cadence, notification
                templates, and optional starter records will be applied through the existing tenant
                provisioning pipeline.
              </p>
              <p className="mt-3 text-sm text-slate-600">
                AI-assisted setup:{' '}
                {applyAiSetup && recommendation ? 'Approved for plan/template/dashboard assistance' : 'Not applied'}
              </p>
            </div>

            <button
              type="button"
              onClick={submitTenant}
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-3 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60"
            >
              <Sparkles className="h-4 w-4" />
              {saving ? 'Creating tenant...' : 'Create Tenant Workspace'}
            </button>
          </div>
        ) : null}
      </section>

      <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.25em] text-teal-700">
              AI-Assisted Setup
            </p>
            <h2 className="mt-2 text-xl font-semibold text-slate-950">
              Review structured onboarding recommendations
            </h2>
            <p className="mt-2 max-w-4xl text-sm leading-6 text-slate-600">
              Generate a suggested plan, template, roles, workflows, dashboard priorities, and
              quick actions from the tenant profile. Nothing is applied unless the Platform Owner
              approves it during activation.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={generateRecommendation}
              disabled={generatingRecommendation}
              className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-3 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60"
            >
              <Sparkles className="h-4 w-4" />
              {generatingRecommendation ? 'Generating...' : 'Generate Recommendations'}
            </button>
            <label className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={applyAiSetup}
                onChange={(event) => setApplyAiSetup(event.target.checked)}
              />
              Apply approved AI recommendations during activation
            </label>
          </div>
        </div>

        {recommendation ? (
          <div className="mt-6 space-y-5">
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
              <p className="font-semibold text-slate-900">{recommendation.summary}</p>
              <p className="mt-2 text-sm text-slate-500">
                Provider: {recommendation.provider} / confidence {recommendation.confidence}
              </p>
            </div>

            <div className="grid gap-4 xl:grid-cols-[0.9fr_1.1fr]">
              <div className="space-y-4">
                <div className="rounded-2xl border border-slate-200 p-4">
                  <p className="text-sm font-semibold text-slate-900">Recommended plan</p>
                  <p className="mt-2 text-lg font-semibold text-slate-950">
                    {recommendation.plan?.name || recommendation.plan?.key}
                  </p>
                  <p className="mt-1 text-sm text-slate-500">{recommendation.plan?.rationale}</p>
                </div>
                <div className="rounded-2xl border border-slate-200 p-4">
                  <p className="text-sm font-semibold text-slate-900">Template match</p>
                  <p className="mt-2 text-lg font-semibold text-slate-950">
                    {recommendation.template?.name || 'Custom setup'}
                  </p>
                  <p className="mt-1 text-sm text-slate-500">
                    {recommendation.template?.rationale || 'No direct template match found.'}
                  </p>
                </div>
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <div className="rounded-2xl border border-slate-200 p-4">
                  <p className="text-sm font-semibold text-slate-900">Role package</p>
                  <div className="mt-3 space-y-2 text-sm text-slate-600">
                    {(recommendation.roles || []).map((role) => (
                      <div key={role.roleKey}>
                        <p className="font-medium text-slate-900">{formatRoleLabel(role.roleKey)}</p>
                        <p>{role.reason}</p>
                      </div>
                    ))}
                  </div>
                </div>
                <div className="rounded-2xl border border-slate-200 p-4">
                  <p className="text-sm font-semibold text-slate-900">Quick actions</p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {(recommendation.quickActions || []).map((action) => (
                      <StatusPill key={action} tone="pending">
                        {formatRoleLabel(action)}
                      </StatusPill>
                    ))}
                  </div>
                  <p className="mt-4 text-sm font-semibold text-slate-900">Dashboard widgets</p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {(recommendation.dashboard?.widgets || []).map((widget) => (
                      <StatusPill key={widget.key} tone="converted">
                        {widget.title || widget.key}
                      </StatusPill>
                    ))}
                  </div>
                </div>
                <div className="rounded-2xl border border-slate-200 p-4 md:col-span-2">
                  <p className="text-sm font-semibold text-slate-900">Workflow defaults</p>
                  <div className="mt-3 space-y-3">
                    {(recommendation.workflows || []).map((workflow) => (
                      <div key={workflow.country} className="rounded-2xl bg-slate-50 p-3">
                        <p className="font-semibold text-slate-900">{workflow.country}</p>
                        <p className="mt-1 text-sm text-slate-500">
                          Lead: {(workflow.leadStages || []).join(' -> ')}
                        </p>
                        <p className="mt-1 text-sm text-slate-500">
                          Application: {(workflow.applicationStages || []).join(' -> ')}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="mt-6 rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-5 text-sm text-slate-600">
            Generate recommendations after filling the tenant profile to get a suggested plan,
            template, workflow bundle, and dashboard setup.
          </div>
        )}
      </section>

      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={() => setStep((current) => Math.max(current - 1, 0))}
          disabled={step === 0}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-100 disabled:opacity-50"
        >
          <ArrowLeft className="h-4 w-4" />
          Previous
        </button>
        <button
          type="button"
          onClick={() => setStep((current) => Math.min(current + 1, STEPS.length - 1))}
          disabled={step === STEPS.length - 1}
          className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-3 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-50"
        >
          Next
          <ArrowRight className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
