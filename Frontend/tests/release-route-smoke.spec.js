const { test, expect } = require('@playwright/test');

const baseURL = process.env.BASE_URL || process.env.QA_FRONTEND_URL || 'http://127.0.0.1:3010';
const apiBaseURL =
  process.env.QA_API_URL || process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:5001/api';
const ownerEmail =
  process.env.QA_SUPERADMIN_EMAIL ||
  process.env.QA_EMAIL ||
  'platform.owner@trusteducationdemo.com';
const ownerPassword =
  process.env.QA_SUPERADMIN_PASSWORD ||
  process.env.QA_PASSWORD ||
  'Trust@2026!';
const explicitTenantAdminEmail = process.env.QA_TENANT_ADMIN_EMAIL || '';
const explicitTenantAdminPassword = process.env.QA_TENANT_ADMIN_PASSWORD || '';
const hasExplicitTenantAdminCredentials = Boolean(
  explicitTenantAdminEmail && explicitTenantAdminPassword
);
const tenantDashboardHeading = (page) =>
  page.getByRole('heading', { name: /^Tenant Dashboard$/i });

function attachRuntimeCapture(page, bucket) {
  page.on('pageerror', (error) => {
    bucket.pageErrors.push(String(error));
  });

  page.on('console', (message) => {
    const text = message.text();
    const isExpectedNavigationAbort =
      text.includes('Failed to fetch RSC payload') &&
      text.includes('Falling back to browser navigation');

    if (
      message.type() === 'error' &&
      !text.includes('401 (Unauthorized)') &&
      !isExpectedNavigationAbort
    ) {
      bucket.consoleErrors.push(text);
    }
  });

  page.on('response', async (response) => {
    const url = response.url();
    if (!url.includes('/api/') || response.status() < 500) {
      return;
    }

    let body = '';
    try {
      body = await response.text();
    } catch (error) {
      body = String(error);
    }

    bucket.apiFailures.push({
      url,
      status: response.status(),
      body: body.slice(0, 400),
    });
  });
}

const loginHeading = (page) =>
  page.locator('h1').filter({ hasText: /Run the tenant workspace with confidence/i });

async function login(page, email, password, expectedUrlPattern) {
  await page.goto(`${baseURL}/login`, { waitUntil: 'networkidle' });
  await expect(loginHeading(page)).toBeVisible();

  await page.getByPlaceholder('you@company.com').fill(email);
  await page.getByPlaceholder('Enter your secure password').fill(password);
  await page.getByRole('button', { name: /Access workspace/i }).click();

  await page.waitForURL(expectedUrlPattern, { timeout: 30000 });
}

async function apiLogin(request, email, password) {
  const response = await request.post(`${apiBaseURL}/auth/login`, {
    data: {
      email,
      password,
    },
  });

  expect(response.ok(), await response.text()).toBeTruthy();
  const payload = await response.json();
  const token = payload?.data?.token;
  expect(token).toBeTruthy();
  return token;
}

async function apiResolveTenantToken(request) {
  if (hasExplicitTenantAdminCredentials) {
    return apiLogin(request, explicitTenantAdminEmail, explicitTenantAdminPassword);
  }

  const superAdminToken = await apiLogin(request, ownerEmail, ownerPassword);
  const overviewResponse = await apiGet(request, superAdminToken, '/super-admin/overview');
  const tenants = Array.isArray(overviewResponse?.data?.tenants)
    ? overviewResponse.data.tenants
    : [];
  const activeTenant =
    tenants.find((tenant) => String(tenant?.status || '').toLowerCase() === 'active') || tenants[0];

  expect(activeTenant?.id).toBeTruthy();

  const impersonationResponse = await apiPost(
    request,
    superAdminToken,
    `/super-admin/tenants/${activeTenant.id}/impersonate`,
    {}
  );

  const tenantToken = impersonationResponse?.data?.token;
  expect(tenantToken).toBeTruthy();
  return tenantToken;
}

async function apiGet(request, token, path) {
  const response = await request.get(`${apiBaseURL}${path}`, {
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/json',
    },
  });

  expect(response.ok(), await response.text()).toBeTruthy();
  return response.json();
}

async function apiPost(request, token, path, data) {
  const response = await request.post(`${apiBaseURL}${path}`, {
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/json',
    },
    data,
  });

  expect(response.ok(), await response.text()).toBeTruthy();
  return response.json();
}

async function establishTenantBrowserSession(page) {
  if (hasExplicitTenantAdminCredentials) {
    await login(page, explicitTenantAdminEmail, explicitTenantAdminPassword, /\/tenant\/dashboard/);
    return;
  }

  await login(page, ownerEmail, ownerPassword, /\/platform\/dashboard/);
  await page.goto(`${baseURL}/platform/tenants`, { waitUntil: 'networkidle' });

  const impersonateButton = page.getByRole('button', { name: /^Impersonate$/ }).first();
  await expect(impersonateButton).toBeVisible();
  await impersonateButton.click();

  await page.waitForURL(/\/tenant\/dashboard/, { timeout: 30000 });
}

test.describe('release route smoke', () => {
  test('platform owner routes preserve redirects and impersonation flow', async ({
    browser,
    request,
  }) => {
    test.setTimeout(120000);

    const superAdminToken = await apiLogin(request, ownerEmail, ownerPassword);
    const overviewResponse = await apiGet(request, superAdminToken, '/super-admin/overview');
    const availableTenants = Array.isArray(overviewResponse?.data?.tenants)
      ? overviewResponse.data.tenants
      : [];
    const loginPinnedTenant =
      availableTenants.find((tenant) => String(tenant?.status || '').toLowerCase() === 'active') ||
      availableTenants[0];

    expect(loginPinnedTenant?.id).toBeTruthy();

    const context = await browser.newContext({
      baseURL,
      viewport: { width: 1440, height: 900 },
    });
    const page = await context.newPage();
    const runtime = {
      pageErrors: [],
      consoleErrors: [],
      apiFailures: [],
    };

    attachRuntimeCapture(page, runtime);

    await page.goto(`${baseURL}/tenant/dashboard`, { waitUntil: 'networkidle' });
    await page.waitForURL(/\/login/, { timeout: 30000 });
    await expect(loginHeading(page)).toBeVisible();

    await page.goto(`${baseURL}/login?companyId=${loginPinnedTenant.id}`, {
      waitUntil: 'networkidle',
    });
    await expect(loginHeading(page)).toBeVisible();

    await page.getByPlaceholder('you@company.com').fill(ownerEmail);
    await page.getByPlaceholder('Enter your secure password').fill(ownerPassword);
    await page.getByRole('button', { name: /Access workspace/i }).click();

    await page.waitForURL(/\/platform\/dashboard/, { timeout: 30000 });
    await expect(
      page.getByRole('heading', {
        name: /Executive visibility across tenant health, billing pressure, and launch readiness\./i,
      })
    ).toBeVisible();

    const savedLoginPreferences = await page.evaluate(() =>
      window.localStorage.getItem('trust-education-login-preferences')
    );
    expect(JSON.parse(savedLoginPreferences || '{}')).toEqual(
      expect.objectContaining({
        email: ownerEmail,
        companyId: '',
        remember: true,
      })
    );

    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForURL(/\/platform\/dashboard/, { timeout: 30000 });
    await expect(
      page.getByRole('heading', {
        name: /Executive visibility across tenant health, billing pressure, and launch readiness\./i,
      })
    ).toBeVisible();

    await page.goto(`${baseURL}/platform/tenants`, { waitUntil: 'networkidle' });
    await expect(page.getByText(/Owner Tenant Registry/i)).toBeVisible();
    await expect(
      page.getByText(/Manage tenant health, billing pressure, and launch readiness/i)
    ).toBeVisible();

    const impersonateButton = page.getByRole('button', { name: /^Impersonate$/ }).first();
    await expect(impersonateButton).toBeVisible();
    await impersonateButton.click();

    await page.waitForURL(/\/tenant\/dashboard/, { timeout: 30000 });
    await expect(tenantDashboardHeading(page)).toBeVisible();

    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForURL(/\/tenant\/dashboard/, { timeout: 30000 });
    await expect(tenantDashboardHeading(page)).toBeVisible();

    await page.goto(`${baseURL}/platform/dashboard`, { waitUntil: 'networkidle' });
    await page.waitForURL(/\/tenant\/dashboard/, { timeout: 30000 });
    await expect(tenantDashboardHeading(page)).toBeVisible();

    expect(runtime.pageErrors, `Page errors: ${runtime.pageErrors.join('\n')}`).toEqual([]);
    expect(runtime.consoleErrors, `Console errors: ${runtime.consoleErrors.join('\n')}`).toEqual(
      []
    );
    expect(
      runtime.apiFailures,
      `API failures: ${JSON.stringify(runtime.apiFailures, null, 2)}`
    ).toEqual([]);

    await context.close();
  });

  test('tenant admin workflows load, validate, and stay responsive', async ({
    browser,
    request,
  }) => {
    test.setTimeout(180000);

    const tenantToken = await apiResolveTenantToken(request);
    const leadPayload = await apiGet(request, tenantToken, '/leads?limit=10');
    const primaryLead = leadPayload?.data?.leads?.[0];
    const leadId = primaryLead?._id;
    const leadName = String(
      primaryLead?.name || primaryLead?.fullName || primaryLead?.leadName || ''
    );
    expect(leadId).toBeTruthy();
    const studentPayload = await apiGet(request, tenantToken, '/students?limit=10');
    const primaryStudent = studentPayload?.data?.students?.[0];
    const studentId = primaryStudent?._id;
    expect(studentId).toBeTruthy();

    const followUpPayload = await apiGet(request, tenantToken, '/leads/followups?status=pending&limit=50');
    const followUps = Array.isArray(followUpPayload?.data?.followUps)
      ? followUpPayload.data.followUps
      : [];
    let targetFollowUp = followUps.find((item) => item?._id && (item?.leadId?._id || item?.leadId));
    let targetLeadId = String(targetFollowUp?.leadId?._id || targetFollowUp?.leadId || leadId || '');
    let targetLeadName = String(targetFollowUp?.leadName || leadName || '');
    let targetFollowUpId = String(targetFollowUp?._id || '');

    if (!targetFollowUpId) {
      expect(targetLeadId).toBeTruthy();
      expect(targetLeadName).toBeTruthy();

      const createdFollowUp = await apiPost(
        request,
        tenantToken,
        `/leads/${targetLeadId}/followup`,
        {
          scheduledAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
          type: 'call',
          notes: 'Release route smoke seeded follow-up',
        }
      );

      targetFollowUpId = String(createdFollowUp?.data?.followUp?._id || '');
      expect(targetFollowUpId).toBeTruthy();
      targetFollowUp = {
        _id: targetFollowUpId,
        leadId: targetLeadId,
        leadName: targetLeadName,
      };
    }

    expect(targetFollowUp).toBeTruthy();
    expect(targetLeadId).toBeTruthy();
    expect(targetLeadName).toBeTruthy();

    const context = await browser.newContext({
      baseURL,
      viewport: { width: 1440, height: 900 },
    });
    const page = await context.newPage();
    const runtime = {
      pageErrors: [],
      consoleErrors: [],
      apiFailures: [],
    };

    attachRuntimeCapture(page, runtime);

    await establishTenantBrowserSession(page);
    await expect(tenantDashboardHeading(page)).toBeVisible();

    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForURL(/\/tenant\/dashboard/, { timeout: 30000 });
    await expect(tenantDashboardHeading(page)).toBeVisible();

    await page.goto(`${baseURL}/platform/dashboard`, { waitUntil: 'networkidle' });
    await page.waitForURL(/\/tenant\/dashboard/, { timeout: 30000 });
    await expect(tenantDashboardHeading(page)).toBeVisible();

    await page.goto(`${baseURL}/tenant/cash-received`, { waitUntil: 'networkidle' });
    await expect(page.getByRole('heading', { name: /Accountant Workspace/i })).toBeVisible();
    await expect(page.getByText(/Invoice ledger/i)).toBeVisible();

    await page.goto(`${baseURL}/tenant/students/${studentId}`, { waitUntil: 'networkidle' });
    await expect(page.getByRole('heading', { name: /Student Profile/i })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Workflow Snapshot' })).toBeVisible();

    await page.goto(`${baseURL}/tenant/leads`, { waitUntil: 'networkidle' });
    await expect(page.getByRole('heading', { name: /^Lead Queues$/i })).toBeVisible();
    await expect(
      page.getByRole('heading', { name: /Work the lead system from queues, not pipeline cards/i })
    ).toBeVisible();

    const quickViewButton = page.getByRole('button', { name: /Quick view/i }).first();
    await expect(quickViewButton).toBeVisible();
    await quickViewButton.click();
    await expect(page.getByText(/Follow-up Timeline/i)).toBeVisible();
    await page.getByLabel('Close drawer').click();

    await page.getByRole('button', { name: /Follow-Ups Today/i }).click();
    await expect(page).toHaveURL(/queue=follow_ups_today/);

    await page.getByLabel(/Hot only/i).check();
    await page.getByRole('button', { name: /Apply filters/i }).click();
    await expect(page).toHaveURL(/hotOnly=1/);
    await expect(
      page.getByText(/No leads matched the selected queue/i)
    ).toBeVisible();

    await page.goto(`${baseURL}/tenant/leads/${leadId}`, { waitUntil: 'networkidle' });
    await expect(page.getByRole('button', { name: /Schedule follow-up/i })).toBeVisible();
    await expect(page.getByText(/Workflow posture/i)).toBeVisible();

    await page.goto(`${baseURL}/tenant/follow-ups`, { waitUntil: 'networkidle' });
    await expect(page.getByRole('heading', { name: /^Follow-ups$/i })).toBeVisible();
    await page.getByPlaceholder(/Search lead, email, phone, counsellor, or branch/i).fill(
      targetLeadName
    );
    await page.getByRole('button', { name: /^Apply$/i }).click();

    const targetCard = page
      .locator('article')
      .filter({ hasText: targetLeadName })
      .filter({
        has: page.getByRole('button', { name: /Complete & schedule next/i }),
      })
      .first();
    await expect(targetCard).toBeVisible();
    await expect(
      targetCard.getByRole('button', { name: /Complete & schedule next/i })
    ).toBeVisible();

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`${baseURL}/tenant/leads`, { waitUntil: 'networkidle' });
    await expect(page.getByRole('heading', { name: /^Lead Queues$/i })).toBeVisible();
    await expect(page.getByText(/Operational Queues/i)).toBeVisible();

    expect(runtime.pageErrors, `Page errors: ${runtime.pageErrors.join('\n')}`).toEqual([]);
    expect(runtime.consoleErrors, `Console errors: ${runtime.consoleErrors.join('\n')}`).toEqual(
      []
    );
    expect(
      runtime.apiFailures,
      `API failures: ${JSON.stringify(runtime.apiFailures, null, 2)}`
    ).toEqual([]);

    await context.close();
  });
});
