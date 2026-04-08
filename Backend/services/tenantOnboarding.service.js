const Applicant = require('../models/Applicant');
const Branch = require('../models/Branch');
const Company = require('../models/Company');
const CountryWorkflow = require('../models/CountryWorkflow');
const Course = require('../models/Course');
const Lead = require('../models/Lead');
const Notification = require('../models/Notification');
const NotificationTemplate = require('../models/NotificationTemplate');
const Role = require('../models/Role');
const SLAConfig = require('../models/SLAConfig');
const Student = require('../models/Student');
const University = require('../models/University');
const {
  DEFAULT_ROLE_TEMPLATES,
  getRoleTemplate,
  mergeFieldAccess,
  mergePermissionSets,
  normalizeRoleKey,
} = require('../constants/rbac');
const {
  DEFAULT_APPLICATION_STAGE_OPTIONS,
  DEFAULT_COUNTRY_WORKFLOWS,
  DEFAULT_LEAD_STAGE_OPTIONS,
  normalizeCountry,
  normalizeStage,
} = require('./countryWorkflow.service');

const normalizeList = (value = []) =>
  Array.isArray(value)
    ? [...new Set(value.map((item) => String(item || '').trim()).filter(Boolean))]
    : [
      ...new Set(
        String(value || '')
          .split(',')
          .map((item) => item.trim())
          .filter(Boolean)
      ),
    ];

const normalizeNumber = (value, fallback = 0) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

const normalizeBoolean = (value, fallback = false) =>
  typeof value === 'boolean' ? value : fallback;

const normalizeKey = (value, fallback = 'item') =>
  String(value || fallback)
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '') || fallback;

const normalizeLabel = (value, fallback = '') => {
  const cleaned = String(value || fallback)
    .trim()
    .replace(/_/g, ' ');

  return cleaned.replace(/\b\w/g, (char) => char.toUpperCase());
};

const parseStageCollection = (value = [], fallbackStages = []) => {
  const items = Array.isArray(value) && value.length ? value : normalizeList(value);
  const source = items.length ? items : fallbackStages;

  return source
    .map((item, index) => normalizeStage(item, index + 1))
    .filter(Boolean);
};

const parseChecklistCollection = (value = [], fallbackItems = []) => {
  const source =
    Array.isArray(value) && value.length
      ? value
      : Array.isArray(fallbackItems) && fallbackItems.length
        ? fallbackItems
        : normalizeList(value);

  return source
    .map((item) => {
      if (!item) {
        return null;
      }

      if (typeof item === 'string') {
        return {
          name: item,
          required: true,
          description: '',
        };
      }

      if (!item?.name) {
        return null;
      }

      return {
        name: String(item.name).trim(),
        required: item.required !== false,
        description: String(item.description || '').trim(),
      };
    })
    .filter(Boolean);
};

const buildDefaultLeadStages = (businessModel = 'consultancy') =>
  businessModel === 'test_prep'
    ? [
      { key: 'enquiry', label: 'Enquiry', order: 1 },
      { key: 'class_demo', label: 'Class Demo', order: 2 },
      { key: 'enrolled', label: 'Enrolled', order: 3 },
    ]
    : [
      { key: 'enquiry', label: 'Enquiry', order: 1 },
      { key: 'counselling', label: 'Counselling', order: 2 },
      { key: 'documents', label: 'Documents', order: 3 },
      { key: 'application', label: 'Application', order: 4 },
      { key: 'visa', label: 'Visa', order: 5 },
    ];

const buildDefaultApplicationStages = (businessModel = 'consultancy') =>
  businessModel === 'test_prep'
    ? [
      { key: 'draft', label: 'Draft', order: 1 },
      { key: 'confirmed', label: 'Confirmed', order: 2 },
      { key: 'completed', label: 'Completed', order: 3 },
    ]
    : [
      { key: 'draft', label: 'Draft', order: 1 },
      { key: 'submitted', label: 'Submitted', order: 2 },
      { key: 'offer', label: 'Offer', order: 3 },
      { key: 'visa', label: 'Visa', order: 4 },
      { key: 'completed', label: 'Completed', order: 5 },
    ];

const buildChecklistDefaults = (businessModel = 'consultancy') =>
  businessModel === 'test_prep'
    ? [
      { name: 'Placement Test', required: true, description: '' },
      { name: 'Photo', required: true, description: '' },
      { name: 'Fee Confirmation', required: false, description: '' },
    ]
    : [
      { name: 'Passport', required: true, description: '' },
      { name: 'Academic Transcript', required: true, description: '' },
      { name: 'English Score', required: true, description: '' },
      { name: 'Statement of Purpose', required: false, description: '' },
    ];

const buildWorkflowDefaults = ({
  country,
  businessModel = 'consultancy',
  followUpStyle = 'balanced',
  followUpRules = {},
  slaRules = {},
}) => {
  const defaultCountryWorkflow = DEFAULT_COUNTRY_WORKFLOWS.find(
    (workflow) => workflow.country === country
  );
  const defaultLeadStages =
    defaultCountryWorkflow?.leadStages ||
    buildDefaultLeadStages(businessModel) ||
    DEFAULT_LEAD_STAGE_OPTIONS;
  const defaultApplicationStages =
    defaultCountryWorkflow?.applicationStages ||
    buildDefaultApplicationStages(businessModel) ||
    DEFAULT_APPLICATION_STAGE_OPTIONS;
  const defaultChecklist =
    defaultCountryWorkflow?.documentChecklist || buildChecklistDefaults(businessModel);

  const recurringHours =
    followUpStyle === 'intensive' ? 24 : followUpStyle === 'light_touch' ? 72 : 48;
  const initialHours =
    followUpStyle === 'intensive' ? 2 : followUpStyle === 'light_touch' ? 12 : 6;

  return {
    country,
    leadStages: parseStageCollection(defaultLeadStages, DEFAULT_LEAD_STAGE_OPTIONS),
    applicationStages: parseStageCollection(
      defaultApplicationStages,
      DEFAULT_APPLICATION_STAGE_OPTIONS
    ),
    documentChecklist: parseChecklistCollection(defaultChecklist),
    followUpRules: {
      initialHours: normalizeNumber(
        followUpRules.initialHours,
        defaultCountryWorkflow?.followUpRules?.initialHours || initialHours
      ),
      recurringHours: normalizeNumber(
        followUpRules.recurringHours,
        defaultCountryWorkflow?.followUpRules?.recurringHours || recurringHours
      ),
      overdueReminderHours: normalizeNumber(
        followUpRules.overdueReminderHours,
        defaultCountryWorkflow?.followUpRules?.overdueReminderHours || 24
      ),
      cadenceLabel:
        String(
          followUpRules.cadenceLabel ||
            defaultCountryWorkflow?.followUpRules?.cadenceLabel ||
            normalizeLabel(followUpStyle, 'Balanced')
        ).trim() || 'Balanced',
    },
    slaRules: {
      firstResponseHours: normalizeNumber(
        slaRules.firstResponseHours,
        defaultCountryWorkflow?.slaRules?.firstResponseHours || 4
      ),
      firstFollowUpHours: normalizeNumber(
        slaRules.firstFollowUpHours,
        defaultCountryWorkflow?.slaRules?.firstFollowUpHours || 8
      ),
      offerDecisionHours: normalizeNumber(
        slaRules.offerDecisionHours,
        defaultCountryWorkflow?.slaRules?.offerDecisionHours || 72
      ),
    },
  };
};

const normalizeWorkflowInput = ({
  workflow = {},
  businessModel = 'consultancy',
  followUpStyle = 'balanced',
  defaultSlaConfig = {},
}) => {
  const country = normalizeCountry(workflow.country);
  if (!country) {
    return null;
  }

  const defaults = buildWorkflowDefaults({
    country,
    businessModel,
    followUpStyle,
    followUpRules: workflow.followUpRules || {},
    slaRules: workflow.slaRules || defaultSlaConfig,
  });

  return {
    country,
    leadStages: parseStageCollection(workflow.leadStages, defaults.leadStages),
    applicationStages: parseStageCollection(
      workflow.applicationStages,
      defaults.applicationStages
    ),
    documentChecklist: parseChecklistCollection(
      workflow.documentChecklist,
      defaults.documentChecklist
    ),
    followUpRules: {
      initialHours: normalizeNumber(
        workflow.followUpRules?.initialHours,
        defaults.followUpRules.initialHours
      ),
      recurringHours: normalizeNumber(
        workflow.followUpRules?.recurringHours,
        defaults.followUpRules.recurringHours
      ),
      overdueReminderHours: normalizeNumber(
        workflow.followUpRules?.overdueReminderHours,
        defaults.followUpRules.overdueReminderHours
      ),
      cadenceLabel:
        String(
          workflow.followUpRules?.cadenceLabel || defaults.followUpRules.cadenceLabel || ''
        ).trim() || defaults.followUpRules.cadenceLabel,
    },
    slaRules: {
      firstResponseHours: normalizeNumber(
        workflow.slaRules?.firstResponseHours,
        defaults.slaRules.firstResponseHours
      ),
      firstFollowUpHours: normalizeNumber(
        workflow.slaRules?.firstFollowUpHours,
        defaults.slaRules.firstFollowUpHours
      ),
      offerDecisionHours: normalizeNumber(
        workflow.slaRules?.offerDecisionHours,
        defaults.slaRules.offerDecisionHours
      ),
    },
    metadata: workflow.metadata && typeof workflow.metadata === 'object' ? workflow.metadata : {},
  };
};

const ensureNotificationTemplates = async ({
  companyId,
  company,
  actorUserId,
  workflowSetup = {},
}) => {
  const cadence = String(workflowSetup.notificationCadence || 'weekday').trim().toLowerCase();
  const supportEmail = company?.settings?.supportEmail || company?.email || '';
  const digestDescription =
    cadence === 'daily'
      ? 'a daily summary'
      : cadence === 'custom'
        ? 'a configurable summary'
        : 'a weekday summary';

  const templates = [
    {
      key: 'followup_overdue_alert',
      name: 'Follow-up Overdue Alert',
      channel: 'in_app',
      module: 'followups',
      subject: 'Overdue follow-up needs attention',
      body:
        'A follow-up for {{leadName}} is overdue. Review the queue and reschedule or complete it.',
      variables: ['leadName', 'assigneeName', 'dueDate'],
      metadata: {
        source: 'onboarding_wizard',
        remindersEnabled: normalizeBoolean(workflowSetup.overdueReminders, true),
      },
    },
    {
      key: 'owner_digest',
      name: 'Operations Digest',
      channel: 'email',
      module: 'reports',
      subject: `${company.name} operations digest`,
      body: `Send ${digestDescription} to ${supportEmail || 'the tenant owner'} with queue health, new leads, and application status changes.`,
      variables: ['companyName', 'dateRange', 'summary'],
      metadata: {
        source: 'onboarding_wizard',
        cadence,
      },
    },
  ];

  let createdCount = 0;
  for (const template of templates) {
    await NotificationTemplate.findOneAndUpdate(
      { companyId, key: template.key },
      {
        $set: {
          scope: 'tenant',
          name: template.name,
          channel: template.channel,
          module: template.module,
          subject: template.subject,
          body: template.body,
          variables: template.variables,
          isActive: true,
          updatedBy: actorUserId,
          metadata: template.metadata,
        },
        $setOnInsert: {
          companyId,
          key: template.key,
          createdBy: actorUserId,
        },
      },
      { upsert: true, new: true, runValidators: true }
    );
    createdCount += 1;
  }

  return {
    cadence,
    templatesCreated: createdCount,
  };
};

const applyOrganizationSetup = async ({
  company,
  headOfficeBranch,
  branchInputs = [],
  organizationSetup = {},
}) => {
  const countriesServed = normalizeList(organizationSetup.countriesServed);
  const destinationCountries = normalizeList(organizationSetup.destinationCountries);
  const branchVisibilityMode =
    String(organizationSetup.branchVisibilityMode || '').trim().toLowerCase() === 'shared'
      ? 'shared'
      : 'isolated';
  const customDomain = String(organizationSetup.customDomain || '').trim().toLowerCase();
  const headOfficeName = String(organizationSetup.headOfficeName || '').trim();

  company.settings = {
    ...(company.settings?.toObject ? company.settings.toObject() : company.settings || {}),
    branchVisibilityMode,
    allowCustomDomain: Boolean(customDomain),
    customDomain: customDomain || undefined,
  };
  company.metadata = {
    ...(company.metadata || {}),
    organizationSetup: {
      branchVisibilityMode,
      countriesServed,
      destinationCountries,
      headOfficeName: headOfficeName || headOfficeBranch?.name || 'Head Office',
    },
  };
  await company.save();

  if (headOfficeBranch) {
    headOfficeBranch.name = headOfficeName || headOfficeBranch.name || 'Head Office';
    headOfficeBranch.location =
      headOfficeBranch.location ||
      [headOfficeBranch.city, headOfficeBranch.country].filter(Boolean).join(', ');
    headOfficeBranch.metadata = {
      ...(headOfficeBranch.metadata || {}),
      countriesServed,
      destinationCountries,
      source: 'onboarding_wizard',
    };
    await headOfficeBranch.save();
  }

  let configuredBranches = headOfficeBranch ? 1 : 0;
  for (const input of Array.isArray(branchInputs) ? branchInputs : []) {
    if (!input?.name) {
      continue;
    }

    const branch = await Branch.findOne({
      companyId: company._id,
      name: String(input.name).trim(),
    });
    if (!branch) {
      continue;
    }

    branch.address = String(input.address || branch.address || '').trim();
    branch.metadata = {
      ...(branch.metadata || {}),
      countriesServed: normalizeList(input.countriesServed),
      destinationCountries: normalizeList(input.destinationCountries),
      source: 'onboarding_wizard',
    };
    await branch.save();
    configuredBranches += 1;
  }

  return {
    branchVisibilityMode,
    countriesServed,
    destinationCountries,
    configuredBranches,
  };
};

const applyRoleSetup = async ({
  companyId,
  roleSetup = {},
  recommendation = null,
}) => {
  const requestedRoleKeys = normalizeList(roleSetup.enabledRoleKeys).map((roleKey) =>
    normalizeRoleKey(roleKey)
  );
  const recommendedRoleKeys = Array.isArray(recommendation?.roles)
    ? recommendation.roles.map((role) => normalizeRoleKey(role?.roleKey))
    : [];
  const selectedRoleKeys = [
    'head_office_admin',
    ...(
      requestedRoleKeys.length
        ? requestedRoleKeys
        : recommendedRoleKeys.length
          ? recommendedRoleKeys
          : ['frontdesk', 'follow_up_team', 'application_officer']
    ),
  ].filter(Boolean);
  const activeRoleKeys = [...new Set(selectedRoleKeys)];

  let activatedCount = 0;
  for (const template of DEFAULT_ROLE_TEMPLATES.filter((item) => item.category !== 'platform')) {
    const roleTemplate = getRoleTemplate(template.key) || template;
    const isActive = activeRoleKeys.includes(roleTemplate.key);
    await Role.findOneAndUpdate(
      { companyId, key: roleTemplate.key },
      {
        $set: {
          name: roleTemplate.name,
          description: roleTemplate.description,
          category: roleTemplate.category,
          isSystem: true,
          isHeadOffice: Boolean(roleTemplate.isHeadOffice),
          managerEnabled: Boolean(roleTemplate.managerEnabled),
          permissions: mergePermissionSets(roleTemplate.permissions || []),
          fieldAccess: mergeFieldAccess(roleTemplate.fieldAccess || {}),
          isActive,
          metadata: {
            source: 'onboarding_wizard',
          },
        },
        $setOnInsert: {
          companyId,
          key: roleTemplate.key,
        },
      },
      { upsert: true, new: true, runValidators: true }
    );
    if (isActive) {
      activatedCount += 1;
    }
  }

  return {
    activeRoleKeys,
    activatedCount,
  };
};

const applyWorkflowSetup = async ({
  company,
  actorUserId,
  organizationSetup = {},
  onboardingProfile = {},
  workflowSetup = {},
  recommendation = null,
}) => {
  const businessModel = String(onboardingProfile.businessModel || 'consultancy')
    .trim()
    .toLowerCase();
  const followUpStyle = String(
    workflowSetup.followUpStyle || onboardingProfile.followUpProcessStyle || 'balanced'
  )
    .trim()
    .toLowerCase();

  const defaultSlaConfig = {
    firstResponseHours: normalizeNumber(workflowSetup.slaConfig?.firstResponseHours, 4),
    firstFollowUpHours: normalizeNumber(workflowSetup.slaConfig?.firstFollowUpHours, 8),
    maxHoursBetweenFollowUps: normalizeNumber(
      workflowSetup.slaConfig?.maxHoursBetweenFollowUps,
      48
    ),
    overdueReminderHours: normalizeNumber(
      workflowSetup.slaConfig?.overdueReminderHours,
      24
    ),
    transferApprovalHours: normalizeNumber(
      workflowSetup.slaConfig?.transferApprovalHours,
      24
    ),
    transferApprovalRequired: normalizeBoolean(
      workflowSetup.slaConfig?.transferApprovalRequired,
      false
    ),
  };

  const destinationCountries = [
    ...normalizeList(organizationSetup.destinationCountries),
    ...normalizeList(onboardingProfile.targetDestinationCountries),
  ];
  const uniqueDestinationCountries = [...new Set(destinationCountries)];

  await SLAConfig.findOneAndUpdate(
    { companyId: company._id },
    {
      $set: {
        companyId: company._id,
        ...defaultSlaConfig,
        isActive: true,
        metadata: {
          source: 'onboarding_wizard',
          followUpStyle,
        },
      },
    },
    { upsert: true, new: true, runValidators: true }
  );

  company.settings = {
    ...(company.settings?.toObject ? company.settings.toObject() : company.settings || {}),
    transferApprovalRequired: defaultSlaConfig.transferApprovalRequired,
  };
  company.metadata = {
    ...(company.metadata || {}),
    workflowSetup: {
      followUpStyle,
      notificationCadence: String(workflowSetup.notificationCadence || 'weekday')
        .trim()
        .toLowerCase(),
      destinationCountries: uniqueDestinationCountries,
    },
  };
  await company.save();

  const explicitWorkflows = Array.isArray(workflowSetup.countryWorkflows)
    ? workflowSetup.countryWorkflows
    : [];
  const recommendedWorkflows =
    workflowSetup.useRecommendedWorkflows !== false && Array.isArray(recommendation?.workflows)
      ? recommendation.workflows
      : [];

  const seedWorkflows = explicitWorkflows.length
    ? explicitWorkflows
    : recommendedWorkflows.length
      ? recommendedWorkflows
      : uniqueDestinationCountries.map((country) => ({
        country,
      }));

  let workflowCount = 0;
  for (const workflowInput of seedWorkflows) {
    const workflow = normalizeWorkflowInput({
      workflow: workflowInput,
      businessModel,
      followUpStyle,
      defaultSlaConfig,
    });
    if (!workflow) {
      continue;
    }

    await CountryWorkflow.findOneAndUpdate(
      { companyId: company._id, country: workflow.country },
      {
        $set: {
          leadStages: workflow.leadStages,
          applicationStages: workflow.applicationStages,
          documentChecklist: workflow.documentChecklist,
          followUpRules: workflow.followUpRules,
          slaRules: workflow.slaRules,
          isActive: true,
          metadata: {
            ...(workflow.metadata || {}),
            source: explicitWorkflows.length ? 'onboarding_wizard' : 'onboarding_recommendation',
          },
        },
        $setOnInsert: {
          companyId: company._id,
          country: workflow.country,
        },
      },
      { upsert: true, new: true, runValidators: true }
    );
    workflowCount += 1;
  }

  const notificationSummary = await ensureNotificationTemplates({
    companyId: company._id,
    company,
    actorUserId,
    workflowSetup,
  });

  return {
    followUpStyle,
    workflowCount,
    destinationCountries: uniqueDestinationCountries,
    notificationSummary,
  };
};

const seedStarterData = async ({
  company,
  headOfficeBranch,
  adminUser,
  starterData = {},
  workflowSummary = {},
}) => {
  const includeCatalog = normalizeBoolean(starterData.includeSampleCatalog, false);
  const includeLeads = normalizeBoolean(starterData.includeSampleLeads, false);
  const includeStudents = normalizeBoolean(starterData.includeSampleStudents, false);

  if (!includeCatalog && !includeLeads && !includeStudents) {
    return {
      catalog: { universities: 0, courses: 0 },
      leads: 0,
      students: 0,
      applicants: 0,
      notifications: 0,
    };
  }

  const sampleCountries =
    workflowSummary.destinationCountries?.length > 0
      ? workflowSummary.destinationCountries
      : ['Australia', 'United Kingdom'];
  const primaryCountry = sampleCountries[0] || 'Australia';
  const secondaryCountry = sampleCountries[1] || 'United Kingdom';
  const companyKey = normalizeKey(company.companyId || company.name, 'tenant');

  let universitiesCreated = 0;
  let coursesCreated = 0;
  let notificationsCreated = 0;

  const upsertUniversity = async (name, country, city) => {
    const university = await University.findOneAndUpdate(
      { companyId: company._id, name, country },
      {
        $set: {
          city,
          website: `https://${normalizeKey(name, 'university')}.example.com`,
          intakeMonths: ['January', 'May', 'September'],
          englishRequirements: 'IELTS 6.0 overall',
          isActive: true,
          metadata: {
            source: 'onboarding_starter_data',
          },
        },
        $setOnInsert: {
          companyId: company._id,
        },
      },
      { upsert: true, new: true, runValidators: true }
    );
    universitiesCreated += 1;
    return university;
  };

  let universityOne = null;
  let universityTwo = null;
  if (includeCatalog || includeStudents) {
    universityOne = await upsertUniversity(
      `${normalizeLabel(primaryCountry)} International University`,
      primaryCountry,
      normalizeLabel(primaryCountry)
    );
    universityTwo = await upsertUniversity(
      `${normalizeLabel(secondaryCountry)} Applied Sciences Institute`,
      secondaryCountry,
      normalizeLabel(secondaryCountry)
    );

    const coursePayloads = [
      {
        universityId: universityOne._id,
        name: 'MSc Business Analytics',
        level: 'Postgraduate',
        discipline: 'Business',
        feeAmount: 22000,
        country: primaryCountry,
      },
      {
        universityId: universityTwo._id,
        name: 'BSc Computer Science',
        level: 'Bachelor',
        discipline: 'Technology',
        feeAmount: 18000,
        country: secondaryCountry,
      },
    ];

    for (const coursePayload of coursePayloads) {
      await Course.findOneAndUpdate(
        {
          companyId: company._id,
          universityId: coursePayload.universityId,
          name: coursePayload.name,
          level: coursePayload.level,
        },
        {
          $set: {
            discipline: coursePayload.discipline,
            feeAmount: coursePayload.feeAmount,
            currency: company.settings?.currency || 'USD',
            intakeMonths: ['January', 'May', 'September'],
            englishRequirement: 'IELTS 6.0 overall',
            country: coursePayload.country,
            campus: 'Main Campus',
            isActive: true,
            metadata: {
              source: 'onboarding_starter_data',
            },
          },
          $setOnInsert: {
            companyId: company._id,
          },
        },
        { upsert: true, new: true, runValidators: true }
      );
      coursesCreated += 1;
    }
  }

  let leadsCreated = 0;
  if (includeLeads) {
    const leadConfigs = [
      {
        firstName: 'Aarav',
        lastName: 'Shrestha',
        email: `aarav.${companyKey}@example.com`,
        phone: `98010${companyKey.slice(-4)}1`,
        preferredCountries: [primaryCountry],
        interestedCourse: 'Business Analytics',
        courseLevel: 'Postgraduate',
        status: 'contacted',
        followUps: [
          {
            scheduledAt: new Date(Date.now() - 4 * 60 * 60 * 1000),
            scheduledBy: adminUser._id,
            type: 'call',
            notes: 'Starter pipeline call scheduled during onboarding.',
            status: 'overdue',
            counsellorName: adminUser.name,
          },
        ],
      },
      {
        firstName: 'Maya',
        lastName: 'Gurung',
        email: `maya.${companyKey}@example.com`,
        phone: `98010${companyKey.slice(-4)}2`,
        preferredCountries: [secondaryCountry],
        interestedCourse: 'Computer Science',
        courseLevel: 'Bachelor',
        status: 'qualified',
        followUps: [
          {
            scheduledAt: new Date(Date.now() + 18 * 60 * 60 * 1000),
            scheduledBy: adminUser._id,
            type: 'meeting',
            notes: 'Document checklist review.',
            status: 'pending',
            counsellorName: adminUser.name,
          },
        ],
      },
    ];

    for (const leadConfig of leadConfigs) {
      await Lead.findOneAndUpdate(
        { companyId: company._id, email: leadConfig.email },
        {
          $set: {
            branchId: headOfficeBranch?._id || null,
            activeBranchId: headOfficeBranch?._id || null,
            branchName: headOfficeBranch?.name || 'Head Office',
            createdByUser: adminUser._id,
            ownerUserId: adminUser._id,
            assignedCounsellor: adminUser._id,
            assignedTo: adminUser._id,
            primaryAssigneeId: adminUser._id,
            assigneeIds: [adminUser._id],
            firstName: leadConfig.firstName,
            lastName: leadConfig.lastName,
            name: `${leadConfig.firstName} ${leadConfig.lastName}`.trim(),
            phone: leadConfig.phone,
            mobile: leadConfig.phone,
            source: 'website',
            sourceType: 'manual_entry',
            serviceType: 'consultancy',
            status: leadConfig.status,
            pipelineStage: leadConfig.status,
            preferredCountries: leadConfig.preferredCountries,
            interestedCountry: leadConfig.preferredCountries[0],
            interestedCourse: leadConfig.interestedCourse,
            courseLevel: leadConfig.courseLevel,
            preferredStudyLevel: leadConfig.courseLevel,
            followUps: leadConfig.followUps,
            notes: [
              {
                content: 'Starter lead created from onboarding seed.',
                createdBy: adminUser._id,
              },
            ],
            activities: [
              {
                type: 'lead_created',
                description: 'Lead created by onboarding starter data.',
                performedBy: adminUser._id,
              },
            ],
            metadata: {
              source: 'onboarding_starter_data',
            },
          },
          $setOnInsert: {
            companyId: company._id,
          },
        },
        { upsert: true, new: true, runValidators: true }
      );
      leadsCreated += 1;
    }
  }

  let studentsCreated = 0;
  let applicantsCreated = 0;
  if (includeStudents) {
    const student = await Student.findOneAndUpdate(
      { companyId: company._id, email: `riya.${companyKey}@example.com` },
      {
        $set: {
          branchId: headOfficeBranch?._id || null,
          branchName: headOfficeBranch?.name || 'Head Office',
          createdByUser: adminUser._id,
          assignedCounselor: adminUser._id,
          fullName: 'Riya Sharma',
          firstName: 'Riya',
          lastName: 'Sharma',
          phone: `97010${companyKey.slice(-4)}3`,
          mobile: `97010${companyKey.slice(-4)}3`,
          interestedCountries: [primaryCountry],
          interestedCourses: ['MSc Business Analytics'],
          interestedCourse: 'MSc Business Analytics',
          preferredLocation: primaryCountry,
          status: 'counseling',
          source: 'onboarding_starter_data',
          serviceType: 'consultancy',
          notes: [
            {
              content: 'Starter student created during tenant onboarding.',
              createdBy: adminUser._id,
            },
          ],
          metadata: {
            source: 'onboarding_starter_data',
          },
        },
        $setOnInsert: {
          companyId: company._id,
        },
      },
      { upsert: true, new: true, runValidators: true }
    );
    studentsCreated += 1;

    await Applicant.findOneAndUpdate(
      {
        companyId: company._id,
        studentId: student._id,
        universityName:
          universityOne?.name || `${normalizeLabel(primaryCountry)} International University`,
      },
      {
        $set: {
          branchId: headOfficeBranch?._id || null,
          createdByUser: adminUser._id,
          universityName:
            universityOne?.name || `${normalizeLabel(primaryCountry)} International University`,
          country: primaryCountry,
          courseName: 'MSc Business Analytics',
          intake: {
            month: 'September',
            year: new Date().getFullYear(),
          },
          applicationFee: {
            amount: 50,
            currency: company.settings?.currency || 'USD',
            status: 'pending',
          },
          tuitionFee: {
            amount: 22000,
            currency: company.settings?.currency || 'USD',
          },
          status: 'draft',
          stage: 'draft',
          timeline: [
            {
              stage: 'draft',
              label: 'Draft',
              notes: 'Starter application seeded during onboarding.',
              changedBy: adminUser._id,
            },
          ],
          documents: [
            {
              name: 'Passport',
              required: true,
              status: 'pending',
            },
          ],
          assignedOfficer: adminUser._id,
          metadata: {
            source: 'onboarding_starter_data',
          },
        },
        $setOnInsert: {
          companyId: company._id,
        },
      },
      { upsert: true, new: true, runValidators: true }
    );
    applicantsCreated += 1;
  }

  await Notification.findOneAndUpdate(
    {
      companyId: company._id,
      user: adminUser._id,
      title: 'Tenant onboarding complete',
    },
    {
      $set: {
        branchId: headOfficeBranch?._id || null,
        type: 'system',
        message: 'Core defaults, roles, workflows, and starter records are ready for review.',
        entityType: 'tenant_onboarding',
        metadata: {
          source: 'onboarding_wizard',
          sampleCatalog: includeCatalog,
          sampleLeads: includeLeads,
          sampleStudents: includeStudents,
        },
        read: false,
      },
      $setOnInsert: {
        companyId: company._id,
        user: adminUser._id,
      },
    },
    { upsert: true, new: true, runValidators: true }
  );
  notificationsCreated += 1;

  return {
    catalog: {
      universities: universitiesCreated,
      courses: coursesCreated,
    },
    leads: leadsCreated,
    students: studentsCreated,
    applicants: applicantsCreated,
    notifications: notificationsCreated,
  };
};

const applyTenantOnboardingConfiguration = async ({
  company,
  headOfficeBranch,
  adminUser,
  branchInputs = [],
  organizationSetup = {},
  onboardingProfile = {},
  workflowSetup = {},
  roleSetup = {},
  starterData = {},
  recommendation = null,
  actorUserId = null,
}) => {
  const organizationSummary = await applyOrganizationSetup({
    company,
    headOfficeBranch,
    branchInputs,
    organizationSetup,
  });
  const roleSummary = await applyRoleSetup({
    companyId: company._id,
    roleSetup,
    recommendation,
  });
  const workflowSummary = await applyWorkflowSetup({
    company,
    actorUserId,
    organizationSetup,
    onboardingProfile,
    workflowSetup,
    recommendation,
  });
  const starterDataSummary = await seedStarterData({
    company,
    headOfficeBranch,
    adminUser,
    starterData,
    workflowSummary,
  });

  await Company.findByIdAndUpdate(company._id, {
    metadata: {
      ...(company.metadata || {}),
      organizationSetup: {
        ...organizationSummary,
      },
      roleSetup: {
        activeRoleKeys: roleSummary.activeRoleKeys,
      },
      workflowSetup: {
        followUpStyle: workflowSummary.followUpStyle,
        notificationCadence: workflowSummary.notificationSummary.cadence,
        destinationCountries: workflowSummary.destinationCountries,
      },
      starterData: starterDataSummary,
    },
  });

  return {
    organizationSummary,
    roleSummary,
    workflowSummary,
    starterDataSummary,
  };
};

module.exports = {
  applyTenantOnboardingConfiguration,
};
