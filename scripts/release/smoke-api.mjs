#!/usr/bin/env node
import { parseArgs, requestJson, writeJsonFile } from './utils.mjs';

const args = parseArgs();

const apiBaseUrl = String(args.url || process.env.QA_API_URL || '').replace(/\/+$/, '');
const superAdminEmail = String(
  args.email || process.env.QA_SUPERADMIN_EMAIL || process.env.QA_EMAIL || ''
).trim();
const superAdminPassword = String(
  args.password || process.env.QA_SUPERADMIN_PASSWORD || process.env.QA_PASSWORD || ''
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

const request = async (relativePath, options = {}) => {
  const response = await requestJson(`${apiBaseUrl}${relativePath}`, {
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

const authHeaders = (token) => ({
  Authorization: `Bearer ${token}`,
});

const selectTenants = (overviewResponse) => {
  const tenants = Array.isArray(overviewResponse?.data?.tenants)
    ? overviewResponse.data.tenants
    : [];

  const activeTenants = tenants.filter((tenant) => tenant.status === 'active');

  const primaryTenant =
    activeTenants.find((tenant) => String(tenant.id) === primaryTenantId) || activeTenants[0];
  const secondaryTenant =
    activeTenants.find((tenant) => String(tenant.id) === secondaryTenantId) ||
    activeTenants.find((tenant) => String(tenant.id) !== String(primaryTenant?.id));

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

  const healthResponse = await request('/health');
  logStep('backend-health', {
    message: `${healthResponse.status} (${healthResponse.mongo})`,
  });

  const apiHealthResponse = await request('/api/health');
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

  if (enableMutation) {
    const branchesResponse = await request('/branches', {
      headers: authHeaders(tenantToken),
    });

    const branchId = String(branchesResponse?.data?.[0]?._id || branchesResponse?.data?.[0]?.id || '');
    if (!branchId) {
      fail('branch-load', 'Tenant branch data is required for mutation smoke tests.');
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
        preferredCountries: ['Australia'],
        campaign: 'release-smoke',
      }),
    });

    createdLeadId = String(createLeadResponse?.data?.lead?._id || '');
    if (!createdLeadId) {
      fail('lead-create', 'Lead creation did not return a lead id.');
    }
    logStep('lead-create', { message: createdLeadId });

    const stagesResponse = await request('/funnel/settings/stages', {
      headers: authHeaders(tenantToken),
    });

    const stages = Array.isArray(stagesResponse?.data?.stages) ? stagesResponse.data.stages : [];
    const targetStage =
      stages.find((stage) => String(stage.key || '').toLowerCase() !== 'new') || stages[1];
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

    await request(`/leads/${createdLeadId}/followups/${followUpId}/complete`, {
      method: 'POST',
      headers: authHeaders(tenantToken),
      body: JSON.stringify({
        completionNotes: 'Release smoke completion',
        outcomeType: 'other',
        completionMethod: 'call',
      }),
    });
    logStep('follow-up-complete', { message: followUpId });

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
