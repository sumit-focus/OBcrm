const { test, expect } = require('@playwright/test');

const baseURL = process.env.BASE_URL || process.env.QA_FRONTEND_URL || 'http://localhost:3000';
const ownerEmail =
  process.env.QA_SUPERADMIN_EMAIL ||
  process.env.QA_EMAIL ||
  'owner@trusteducation.com';
const ownerPassword =
  process.env.QA_SUPERADMIN_PASSWORD ||
  process.env.QA_PASSWORD ||
  'StrongPassword123!';

function attachRuntimeCapture(page, bucket) {
  page.on('pageerror', (error) => {
    bucket.pageErrors.push(String(error));
  });

  page.on('console', (message) => {
    if (
      message.type() === 'error' &&
      !message.text().includes('401 (Unauthorized)')
    ) {
      bucket.consoleErrors.push(message.text());
    }
  });

  page.on('response', async (response) => {
    const url = response.url();
    if (!url.includes('/api/') || response.status() < 400) {
      return;
    }

    if (response.status() === 401 && url.includes('/api/auth/me')) {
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

async function loginAsOwner(page) {
  await page.goto(`${baseURL}/login`, { waitUntil: 'networkidle' });
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();

  await page.locator('input[name="email"]').fill(ownerEmail);
  await page.locator('input[name="email"]').blur();
  await page.locator('input[name="password"]').fill(ownerPassword);
  await page.locator('input[name="password"]').blur();
  await expect(page.getByRole('button', { name: /continue to workspace/i })).toBeEnabled();
  await page.getByRole('button', { name: /continue to workspace/i }).click();

  await page.waitForURL(/\/platform\/dashboard/, { timeout: 30000 });
  await expect(page.getByRole('heading', { name: /multi-tenant saas overview/i })).toBeVisible();
}

test.describe('release route smoke', () => {
  test('legacy owner and tenant routes resolve to working pages', async ({ page }) => {
    test.setTimeout(120000);

    const runtime = {
      pageErrors: [],
      consoleErrors: [],
      apiFailures: [],
    };

    attachRuntimeCapture(page, runtime);

    await loginAsOwner(page);

    await page.goto(`${baseURL}/tenant/dashboard`, { waitUntil: 'networkidle' });
    await page.waitForURL(/\/platform\/dashboard/, { timeout: 30000 });
    await expect(
      page.getByRole('heading', { name: /multi-tenant saas overview/i })
    ).toBeVisible();

    await page.goto(`${baseURL}/superadmin/roles`, { waitUntil: 'networkidle' });
    await page.waitForURL(/\/platform\/settings\?panel=roles/, { timeout: 30000 });
    await expect(
      page.getByRole('heading', { name: /owner-side role boundaries/i })
    ).toBeVisible();

    await page.goto(`${baseURL}/owner/roles`, { waitUntil: 'networkidle' });
    await page.waitForURL(/\/platform\/settings\?panel=roles/, { timeout: 30000 });
    await expect(
      page.getByRole('heading', { name: /owner-side role boundaries/i })
    ).toBeVisible();

    await page.goto(`${baseURL}/super-admin/users`, { waitUntil: 'networkidle' });
    await page.waitForURL(/\/platform\/settings\?panel=team/, { timeout: 30000 });
    await expect(
      page.getByRole('heading', { name: /owner-side access and support roster/i })
    ).toBeVisible();

    await page.goto(`${baseURL}/platform/import`, { waitUntil: 'networkidle' });
    await page.waitForURL(/\/platform\/onboarding/, { timeout: 30000 });
    await expect(
      page.getByRole('heading', { name: /create a new consultancy tenant/i })
    ).toBeVisible();

    await page.goto(`${baseURL}/platform/tenants`, { waitUntil: 'networkidle' });
    await expect(
      page.getByRole('heading', { name: /commercial tenant management/i })
    ).toBeVisible();

    const impersonateButton = page.getByRole('button', { name: /^Impersonate$/ }).first();
    await expect(impersonateButton).toBeVisible();
    await impersonateButton.click();

    await page.waitForURL(/\/tenant\/dashboard/, { timeout: 30000 });
    await expect(page.getByText(/operational snapshot for follow-ups/i)).toBeVisible();

    await page.goto(`${baseURL}/platform/dashboard`, { waitUntil: 'networkidle' });
    await page.waitForURL(/\/tenant\/dashboard/, { timeout: 30000 });
    await expect(page.getByText(/operational snapshot for follow-ups/i)).toBeVisible();

    await page.goto(`${baseURL}/tenant/users`, { waitUntil: 'networkidle' });
    await page.waitForURL(/\/tenant\/settings\?panel=users/, { timeout: 30000 });
    await expect(page.getByRole('heading', { name: /^Users$/ })).toBeVisible();
    await expect(page.locator('#users-section')).toBeVisible();

    await page.goto(`${baseURL}/admin/users`, { waitUntil: 'networkidle' });
    await page.waitForURL(/\/tenant\/settings\?panel=users/, { timeout: 30000 });
    await expect(page.getByRole('heading', { name: /^Users$/ })).toBeVisible();

    await page.goto(`${baseURL}/tenant/branches`, { waitUntil: 'networkidle' });
    await page.waitForURL(/\/tenant\/settings\?panel=branches/, { timeout: 30000 });
    await expect(page.getByRole('heading', { name: /^Branches$/ })).toBeVisible();
    await expect(page.locator('#branches-section')).toBeVisible();

    await page.goto(`${baseURL}/admin/branches`, { waitUntil: 'networkidle' });
    await page.waitForURL(/\/tenant\/settings\?panel=branches/, { timeout: 30000 });
    await expect(page.getByRole('heading', { name: /^Branches$/ })).toBeVisible();

    await page.goto(`${baseURL}/tenant/funnel`, { waitUntil: 'networkidle' });
    await page.waitForURL(/\/tenant\/pipeline/, { timeout: 30000 });
    await expect(page.getByRole('heading', { name: /lead pipeline/i })).toBeVisible();

    await page.goto(`${baseURL}/applications/lookup`, { waitUntil: 'networkidle' });
    await page.waitForURL(/\/tenant\/applications\/lookup/, { timeout: 30000 });
    await expect(page.getByRole('heading', { name: /application lookup/i })).toBeVisible();

    await page.goto(`${baseURL}/tenant/settings/followup-rules`, { waitUntil: 'networkidle' });
    await expect(page.getByRole('heading', { name: /follow-up rules/i })).toBeVisible();

    await page.goto(`${baseURL}/tenant/workflow-engine`, { waitUntil: 'networkidle' });
    await expect(page.getByRole('heading', { name: /workflow engine/i })).toBeVisible();

    expect(runtime.pageErrors, `Page errors: ${runtime.pageErrors.join('\n')}`).toEqual([]);
    expect(runtime.consoleErrors, `Console errors: ${runtime.consoleErrors.join('\n')}`).toEqual([]);
    expect(
      runtime.apiFailures,
      `API failures: ${JSON.stringify(runtime.apiFailures, null, 2)}`
    ).toEqual([]);
  });
});
