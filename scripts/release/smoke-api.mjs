#!/usr/bin/env node
import { parseArgs, requestJson, writeJsonFile } from './utils.mjs';

const args = parseArgs();

const rawBaseUrl = String(args.url || process.env.QA_API_URL || '').replace(/\/+$/, '');
const serviceBaseUrl = rawBaseUrl.replace(/\/api$/i, '');
const apiBaseUrl = /\/api$/i.test(rawBaseUrl) ? rawBaseUrl : `${serviceBaseUrl}/api`;
const superAdminEmail = String(
  args.email || process.env.QA_SUPERADMIN_EMAIL || process.env.QA_EMAIL || ''
).trim();
const superAdminPassword = String(
  args.password || process.env.QA_SUPERADMIN_PASSWORD || process.env.QA_PASSWORD || ''
).trim();
const staffEmail = String(
  args['staff-email'] || process.env.QA_STAFF_EMAIL || ''
).trim();
const staffPassword = String(
  args['staff-password'] || process.env.QA_STAFF_PASSWORD || ''
).trim();
const primaryTenantId = String(
  args['primary-tenant'] || process.env.QA_PRIMARY_TENANT_ID || ''
).trim();
const secondaryTenantId = String(
  args['secondary-tenant'] || process.env.QA_SECONDARY_TENANT_ID || ''
).trim();
const enableMutation =
  String(args.mutation || process.env.QA_ENABLE_MUTATION || 'true').trim().toLowerCase() !==
  'false';
const artifactPath = String(args.artifact || process.env.SMOKE_ARTIFACT_PATH || '').trim();

if (!apiBaseUrl) {
  console.error('FAIL smoke api: QA_API_URL or --url is required.');
  process.exit(1);
}

if (!superAdminEmail || !superAdminPassword) {
  console.error(
    'FAIL smoke api: QA_SUPERADMIN_EMAIL and QA_SUPERADMIN_PASSWORD are required.'
  );
  process.exit(1);
}

const results = [];
let selectedPrimaryTenant = null;
let selectedSecondaryTenant = null;
let createdLeadId = '';
let tenantToken = '';
let staffToken = '';

const logStep = (name, detail = {}) => {
  const payload = {
    name,
    ...detail,
  };
  results.push(payload);
  console.log(`PASS ${name}${detail.message ? ` - ${detail.message}` : ''}`);
};

const fail = (name, error) => {
  const payload = {
    status: 'FAIL',
    failedStep: name,
    message: error instanceof Error ? error.message : String(error),
    results,
  };
  writeJsonFile(artifactPath, payload);
  console.error(JSON.stringify(payload, null, 2));
  process.exit(1);
};

const requestWithStatus = async (relativePath, options = {}) => {
  const response = await requestJson(`${apiBaseUrl}${relativePath}`, {
    ...options,
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
  });

  return response;
};

const requestService = async (relativePath, options = {}) => {
  const response = await requestJson(`${serviceBaseUrl}${relativePath}`, {
    ...options,
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
  });

  if (!response.ok) {
    const bodyMessage =
      typeof response.body === 'object' && response.body
        ? response.body.message || response.body.error || JSON.stringify(response.body)
        : String(response.body || response.statusText);
    throw new Error(
      `${options.method || 'GET'} ${relativePath} failed with ${response.status}: ${bodyMessage}`
    );
  }

  return response.body;
};

const request = async (relativePath, options = {}) => {
  const response = await requestWithStatus(relativePath, options);

  if (!response.ok) {
    const bodyMessage =
      typeof response.body === 'object' && response.body
        ? response.body.message || response.body.error || JSON.stringify(response.body)
        : String(response.body || response.statusText);
    throw new Error(
      `${options.method || 'GET'} ${relativePath} failed with ${response.status}: ${bodyMessage}`
    );
  }

  return response.body;
};

const authHeaders = (token) => ({
  Authorization: `Bearer ${token}`,
});

const selectTenants = (overviewResponse) => {
  const tenants = Array.isArray(overviewResponse?.data?.tenants)
    ? overviewResponse.data.tenants
    : [];

  const activeTenants = tenants.filter((tenant) => tenant.status === 'active');
  const customerTenants = activeTenants.filter((tenant) => {
    const searchableText = `${tenant?.name || ''} ${tenant?.company?.name || ''} ${
      tenant?.company?.email || ''
    }`.toLowerCase();
    return !searchableText.includes('platform');
  });
  const tenantPool = customerTenants.length >= 2 ? customerTenants : activeTenants;

  const primaryTenant =
    tenantPool.find((tenant) => String(tenant.id) === primaryTenantId) || tenantPool[0];
  const secondaryTenant =
    tenantPool.find((tenant) => String(tenant.id) === secondaryTenantId) ||
    tenantPool.find((tenant) => String(tenant.id) !== String(primaryTenant?.id));

  if (!primaryTenant?.id) {
    throw new Error('No active tenant is available for smoke validation.');
  }

  if (!secondaryTenant?.id) {
    throw new Error(
      'Cross-tenant isolation validation requires at least two active tenants or QA_SECONDARY_TENANT_ID.'
    );
  }

  return {
    primaryTenant,
    secondaryTenant,
  };
};

try {
  const invalidLoginResponse = await requestWithStatus('/auth/login', {
    method: 'POST',
    body: JSON.stringify({
      email: `release-smoke-invalid-${Date.now()}@trusteducation.invalid`,
      password: 'WrongPassword123!',
    }),
  });

  if (invalidLoginResponse.status !== 401) {
    fail(
      'invalid-login-rejected',
      `Expected invalid credentials to return 401, received ${invalidLoginResponse.status}.`
    );
  }
  logStep('invalid-login-rejected', {
    message: `blocked with ${invalidLoginResponse.status}`,
  });

  const loginResponse = await request('/auth/login', {
    method: 'POST',
    body: JSON.stringify({
      email: superAdminEmail,
      password: superAdminPassword,
    }),
  });

  const superAdminToken = loginResponse?.data?.token;
  if (!superAdminToken) {
    fail('superadmin-login', 'Login response did not include a token.');
  }
  logStep('superadmin-login', { message: superAdminEmail });

  const healthResponse = await requestService('/health');
  logStep('backend-health', {
    message: `${healthResponse.status} (${healthResponse.mongo})`,
  });

  const apiHealthResponse = await requestService('/api/health');
  logStep('backend-api-health', {
    message: `${apiHealthResponse.status} (${apiHealthResponse.mongo})`,
  });

  const meResponse = await request('/auth/me', {
    headers: authHeaders(superAdminToken),
  });
  logStep('superadmin-profile', {
    message: `${meResponse?.data?.email || meResponse?.data?.user?.email || 'loaded'}`,
  });

  const overviewResponse = await request('/super-admin/overview', {
    headers: authHeaders(superAdminToken),
  });
  logStep('platform-overview', {
    message: `${overviewResponse?.data?.kpis?.totalTenants || 0} tenants`,
  });

  const { primaryTenant, secondaryTenant } = selectTenants(overviewResponse);
  selectedPrimaryTenant = primaryTenant;
  selectedSecondaryTenant = secondaryTenant;

  const staleCompanyLoginResponse = await request('/auth/login', {
    method: 'POST',
    body: JSON.stringify({
      email: superAdminEmail,
      password: superAdminPassword,
      companyId: selectedPrimaryTenant.id,
    }),
  });

  const staleCompanyToken = staleCompanyLoginResponse?.data?.token;
  if (!staleCompanyToken) {
    fail(
      'superadmin-login-stale-company',
      'Platform login with a stale tenant companyId did not return a token.'
    );
  }

  if (staleCompanyLoginResponse?.data?.redirectPath !== '/platform/dashboard') {
    fail(
      'superadmin-login-stale-company',
      `Expected stale-company platform login to redirect to /platform/dashboard, received ${
        staleCompanyLoginResponse?.data?.redirectPath || 'nothing'
      }.`
    );
  }

  if (
    String(staleCompanyLoginResponse?.data?.user?.workspaceZone || '').toLowerCase() !== 'platform'
  ) {
    fail(
      'superadmin-login-stale-company',
      'Platform login with a stale tenant companyId did not resolve to the platform workspace.'
    );
  }

  const staleCompanyProfileResponse = await request('/auth/me', {
    headers: authHeaders(staleCompanyToken),
  });

  if (
    String(staleCompanyProfileResponse?.data?.workspaceZone || '').toLowerCase() !== 'platform'
  ) {
    fail(
      'superadmin-profile-stale-company',
      'Profile hydration after stale-company platform login did not stay in the platform workspace.'
    );
  }

  logStep('superadmin-login-stale-company', {
    message: `${selectedPrimaryTenant.id} -> platform`,
  });

  const platformBlockedResponse = await requestJson(`${apiBaseUrl}/leads`, {
    headers: authHeaders(superAdminToken),
  });
  if (platformBlockedResponse.status !== 403) {
    fail(
      'platform-route-protection',
      `Expected platform user access to /leads to be blocked with 403, received ${platformBlockedResponse.status}.`
    );
  }
  logStep('platform-route-protection', {
    message: 'platform users blocked from tenant routes',
  });

  const impersonationResponse = await request(
    `/super-admin/tenants/${selectedPrimaryTenant.id}/impersonate`,
    {
      method: 'POST',
      headers: authHeaders(superAdminToken),
    }
  );

  tenantToken = impersonationResponse?.data?.token;
  if (!tenantToken) {
    fail('tenant-impersonation', 'Tenant impersonation did not return a token.');
  }
  logStep('tenant-impersonation', {
    message: `${selectedPrimaryTenant.name} (${selectedPrimaryTenant.id})`,
  });

  const tenantProfileResponse = await request('/auth/me', {
    headers: authHeaders(tenantToken),
  });
  logStep('tenant-profile', {
    message: tenantProfileResponse?.data?.workspaceZone || 'tenant',
  });

  const tenantBlockedResponse = await requestJson(`${apiBaseUrl}/super-admin/overview`, {
    headers: authHeaders(tenantToken),
  });
  if (tenantBlockedResponse.status !== 403) {
    fail(
      'tenant-route-protection',
      `Expected tenant user access to /super-admin/overview to be blocked with 403, received ${tenantBlockedResponse.status}.`
    );
  }
  logStep('tenant-route-protection', {
    message: 'tenant users blocked from platform routes',
  });

  const queueSummaryBeforeResponse = await request('/leads/queues', {
    headers: authHeaders(tenantToken),
  });
  logStep('tenant-queue-summary', {
    message: `${queueSummaryBeforeResponse?.data?.queues?.length || 0} queues`,
  });

  const invoiceResponse = await request('/invoices', {
    headers: authHeaders(tenantToken),
  });
  const invoiceList = Array.isArray(invoiceResponse?.data) ? invoiceResponse.data : [];
  logStep('tenant-invoices', {
    message: `${invoiceList.length} invoices`,
  });

  const notificationResponse = await request('/notifications?limit=5', {
    headers: authHeaders(tenantToken),
  });
  const notificationList = Array.isArray(notificationResponse?.data?.notifications)
    ? notificationResponse.data.notifications
    : [];
  logStep('tenant-notifications', {
    message: `${notificationList.length} notifications`,
  });

  const followUpSummaryResponse = await request('/leads/followups/summary', {
    headers: authHeaders(tenantToken),
  });
  if (!followUpSummaryResponse?.data?.counts) {
    fail('tenant-followup-summary', 'Follow-up summary response did not include counts.');
  }
  logStep('tenant-followup-summary', {
    message: JSON.stringify(followUpSummaryResponse.data.counts),
  });

  if (staffEmail && staffPassword) {
    const staffLoginResponse = await request('/auth/login', {
      method: 'POST',
      body: JSON.stringify({
        email: staffEmail,
        password: staffPassword,
      }),
    });

    staffToken = staffLoginResponse?.data?.token;
    if (!staffToken) {
      fail('staff-login', 'Staff login did not return a token.');
    }
    logStep('staff-login', { message: staffEmail });

    const staffLeadsResponse = await request('/leads?limit=5', {
      headers: authHeaders(staffToken),
    });
    const visibleStaffLeads = Array.isArray(staffLeadsResponse?.data?.leads)
      ? staffLeadsResponse.data.leads
      : [];
    logStep('staff-leads-access', {
      message: `${visibleStaffLeads.length} leads`,
    });

    const staffFinanceResponse = await requestWithStatus('/invoices', {
      headers: authHeaders(staffToken),
    });
    if (staffFinanceResponse.status !== 403) {
      fail(
        'staff-finance-protection',
        `Expected staff access to /invoices to be blocked with 403, received ${staffFinanceResponse.status}.`
      );
    }
    logStep('staff-finance-protection', {
      message: 'staff users blocked from finance routes',
    });
  }

  if (enableMutation) {
    const branchesResponse = await request('/branches', {
      headers: authHeaders(tenantToken),
    });

    const branchId = String(branchesResponse?.data?.[0]?._id || branchesResponse?.data?.[0]?.id || '');
    if (!branchId) {
      fail('branch-load', 'Tenant branch data is required for mutation smoke tests.');
    }

    const usersResponse = await request('/auth/users?limit=20', {
      headers: authHeaders(tenantToken),
    });
    const visibleUsers = Array.isArray(usersResponse?.data?.users)
      ? usersResponse.data.users
      : Array.isArray(usersResponse?.data)
        ? usersResponse.data
        : [];
    const assigneeId = String(
      visibleUsers.find((user) => user?._id || user?.id)?._id ||
        visibleUsers.find((user) => user?._id || user?.id)?.id ||
        ''
    );
    if (!assigneeId) {
      fail('user-load', 'Tenant user data is required for mutation smoke tests.');
    }

    const uniqueSuffix = Date.now();
    const createLeadResponse = await request('/leads', {
      method: 'POST',
      headers: authHeaders(tenantToken),
      body: JSON.stringify({
        name: `Release Smoke Lead ${uniqueSuffix}`,
        email: `release-smoke-${uniqueSuffix}@trusteducation.test`,
        mobile: `98${String(uniqueSuffix).slice(-8)}`,
        interestedFor: 'Release Validation',
        courseLevel: 'Bachelor',
        stream: 'Business',
        branchId,
        primaryAssigneeId: assigneeId,
        preferredCountries: ['Australia'],
        campaign: 'release-smoke',
      }),
    });

    createdLeadId = String(createLeadResponse?.data?.lead?._id || '');
    if (!createdLeadId) {
      fail('lead-create', 'Lead creation did not return a lead id.');
    }
    logStep('lead-create', { message: createdLeadId });

    const invalidMoveResponse = await requestWithStatus(`/funnel/leads/${createdLeadId}/move`, {
      method: 'POST',
      headers: authHeaders(tenantToken),
      body: JSON.stringify({
        stageKey: 'stage_that_does_not_exist',
      }),
    });
    if (![400, 404].includes(invalidMoveResponse.status)) {
      fail(
        'pipeline-move-validation',
        `Expected invalid stage move to fail with 400 or 404, received ${invalidMoveResponse.status}.`
      );
    }
    logStep('pipeline-move-validation', {
      message: `blocked with ${invalidMoveResponse.status}`,
    });

    const stagesResponse = await request('/funnel/settings/stages', {
      headers: authHeaders(tenantToken),
    });

    const stages = Array.isArray(stagesResponse?.data?.stages) ? stagesResponse.data.stages : [];
    const targetStage =
      stages.find((stage) =>
        ['qualified', 'counselling_scheduled', 'application_started'].includes(
          String(stage.key || '').toLowerCase()
        )
      ) ||
      stages.find((stage) => String(stage.key || '').toLowerCase() !== 'new') ||
      stages[1];
    if (!targetStage?._id && !targetStage?.id && !targetStage?.key) {
      fail('pipeline-move', 'No target funnel stage was available for the pipeline move test.');
    }

    await request(`/funnel/leads/${createdLeadId}/move`, {
      method: 'POST',
      headers: authHeaders(tenantToken),
      body: JSON.stringify({
        stageId: targetStage._id || targetStage.id,
        stageKey: targetStage.key,
      }),
    });
    logStep('pipeline-move', {
      message: String(targetStage.key || targetStage.name || 'moved'),
    });

    const leadAfterMoveResponse = await request(`/leads/${createdLeadId}`, {
      headers: authHeaders(tenantToken),
    });
    const updatedLead =
      leadAfterMoveResponse?.data?.lead || leadAfterMoveResponse?.data || leadAfterMoveResponse;
    const updatedStageKey = String(
      updatedLead?.stage || updatedLead?.status || updatedLead?.pipelineStage || ''
    ).toLowerCase();
    if (updatedStageKey !== String(targetStage.key || '').toLowerCase()) {
      fail(
        'pipeline-move-persisted',
        `Expected lead stage ${String(targetStage.key || '').toLowerCase()}, received ${updatedStageKey || 'unknown'}.`
      );
    }
    logStep('pipeline-move-persisted', {
      message: updatedStageKey,
    });

    const interestedQueueResponse = await request('/leads?queue=interested_leads&limit=100', {
      headers: authHeaders(tenantToken),
    });
    const interestedLeadIds = Array.isArray(interestedQueueResponse?.data?.leads)
      ? interestedQueueResponse.data.leads.map((lead) => String(lead?._id || ''))
      : [];
    if (!interestedLeadIds.includes(createdLeadId)) {
      fail(
        'queue-sync-after-move',
        'Created lead was not returned from the interested lead queue after the stage move.'
      );
    }
    logStep('queue-sync-after-move', {
      message: 'lead visible in interested queue',
    });

    const followUpResponse = await request(`/leads/${createdLeadId}/followup`, {
      method: 'POST',
      headers: authHeaders(tenantToken),
      body: JSON.stringify({
        scheduledAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
        type: 'call',
        notes: 'Release smoke follow-up',
      }),
    });

    const followUpId = String(followUpResponse?.data?.followUp?._id || '');
    if (!followUpId) {
      fail('follow-up-create', 'Follow-up creation did not return an id.');
    }
    logStep('follow-up-create', { message: followUpId });

    const invalidCompletionResponse = await requestWithStatus(
      `/leads/${createdLeadId}/followups/${followUpId}/complete`,
      {
        method: 'POST',
        headers: authHeaders(tenantToken),
        body: JSON.stringify({
          completionNotes: 'Validation should require a next follow-up date.',
          actionType: 'next_followup',
          completionMethod: 'call',
        }),
      }
    );
    if (invalidCompletionResponse.status !== 400) {
      fail(
        'follow-up-next-action-validation',
        `Expected follow-up completion without a next date to fail with 400, received ${invalidCompletionResponse.status}.`
      );
    }
    logStep('follow-up-next-action-validation', {
      message: 'next follow-up date required',
    });

    const nextFollowUpDate = new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString();
    await request(`/leads/${createdLeadId}/followups/${followUpId}/complete`, {
      method: 'POST',
      headers: authHeaders(tenantToken),
      body: JSON.stringify({
        completionNotes: 'Release smoke completion',
        actionType: 'next_followup',
        nextFollowUpDate,
        completionMethod: 'call',
      }),
    });
    logStep('follow-up-complete', { message: followUpId });

    const followUpsAfterCompletion = await request(`/leads/${createdLeadId}/followups`, {
      headers: authHeaders(tenantToken),
    });
    const visibleFollowUps = Array.isArray(followUpsAfterCompletion?.data?.followUps)
      ? followUpsAfterCompletion.data.followUps
      : [];
    const completedFollowUp = visibleFollowUps.find(
      (followUp) => String(followUp?._id || '') === followUpId
    );
    const successorFollowUp = visibleFollowUps.find(
      (followUp) =>
        String(followUp?._id || '') !== followUpId &&
        String(followUp?.status || '').toLowerCase() === 'pending'
    );

    if (String(completedFollowUp?.status || '').toLowerCase() !== 'completed') {
      fail('follow-up-complete-persisted', 'Completed follow-up did not persist as completed.');
    }
    if (!successorFollowUp?._id) {
      fail(
        'follow-up-next-action-created',
        'Completing the follow-up did not create the required successor follow-up.'
      );
    }
    logStep('follow-up-next-action-created', {
      message: String(successorFollowUp._id),
    });

    const secondImpersonationResponse = await request(
      `/super-admin/tenants/${selectedSecondaryTenant.id}/impersonate`,
      {
        method: 'POST',
        headers: authHeaders(superAdminToken),
      }
    );

    const secondTenantToken = secondImpersonationResponse?.data?.token;
    if (!secondTenantToken) {
      fail('cross-tenant-impersonation', 'Second tenant impersonation did not return a token.');
    }

    const isolationResponse = await requestJson(`${apiBaseUrl}/leads/${createdLeadId}`, {
      headers: authHeaders(secondTenantToken),
    });
    if (![403, 404].includes(isolationResponse.status)) {
      fail(
        'cross-tenant-isolation',
        `Expected cross-tenant access to be blocked with 403 or 404, received ${isolationResponse.status}.`
      );
    }
    logStep('cross-tenant-isolation', {
      message: `${selectedPrimaryTenant.id} -> ${selectedSecondaryTenant.id} blocked`,
    });
  } else {
    logStep('mutation-skipped', {
      message: 'QA_ENABLE_MUTATION=false',
    });
  }

  if (createdLeadId && tenantToken) {
    await request(`/leads/${createdLeadId}`, {
      method: 'DELETE',
      headers: authHeaders(tenantToken),
    }).catch(() => {
      // Cleanup failure should not hide the primary smoke result.
    });
  }

  const successPayload = {
    status: 'PASS',
    apiBaseUrl,
    enableMutation,
    primaryTenantId: selectedPrimaryTenant?.id || '',
    secondaryTenantId: selectedSecondaryTenant?.id || '',
    results,
  };

  writeJsonFile(artifactPath, successPayload);
  console.log(JSON.stringify(successPayload, null, 2));
} catch (error) {
  fail('smoke-api', error);
}
