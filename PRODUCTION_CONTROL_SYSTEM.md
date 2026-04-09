# Trust Education Production Control System

## Architecture Summary

Production releases are now gated in five layers:

1. `release/*` branches run CI and preview validation.
2. `release/staging` is the only persistent backend preview lane on Render.
3. `main` is protected and must only receive validated pull requests.
4. A push to `main` triggers controlled production deployment verification:
   - Vercel production health must report the target commit.
   - Render production is deployed by hook to the exact commit SHA.
   - Backend health, API smoke, browser smoke, route protection, and tenant isolation must pass.
5. A production release is only marked healthy after verification and stable tagging. If verification fails, rollback automation targets the last known-good `prod-*` tag.

## Phase 1 Audit

### What already existed

- Frontend Vercel project linked to `Frontend/` with automatic production deploys.
- Backend Render blueprint with `/health` checks.
- Backend health endpoints at `/health` and `/api/health`.
- Substantial backend Jest coverage, including tenant isolation and platform/tenant route tests.
- Frontend preview smoke coverage in `Frontend/tests/release-route-smoke.spec.js`.

### What was broken

- Root `vercel.json` conflicted with the real Vercel root directory and was removed.
- Render production had `autoDeploy: true`, which allowed uncontrolled backend promotion from `main`.
- Render staging pointed at a stale feature branch.
- Frontend Jest was picking up Playwright specs, so unit tests were not reliable.
- Frontend standalone typecheck was coupled to `.next/types` and failed before build output existed.
- Backend release metadata was not exposed in health responses.
- Env validation was too weak for production release gating.
- A legacy backend auth controller had raw cookie handling inconsistent with the canonical auth module.

### What was missing

- Production deployment workflow.
- Rollback workflow.
- Stable release tagging.
- Release env guard.
- Route audit.
- Auth consistency check.
- Post-deploy smoke automation against production.
- Operator runbook and exact failure matrix.

### What was dangerous

- Direct backend auto-deploy from `main` without post-deploy validation.
- No previous-good release reference.
- No automated rollback path.
- No guarantee that frontend and backend were running the same commit.
- No hard guard against auth cookie drift.
- No persistent staging branch policy for backend preview.

### What should be removed

- Root-level `vercel.json`.
- Inactive workflow files stored outside `.github/workflows`.
- The stale Render staging branch target.

### What is now automated

- CI on `pull_request -> main` and `push -> release/**`.
- Preview validation on Vercel.
- Persistent staging verification on `release/staging`.
- Production deployment verification on `main`.
- Automatic rollback workflow invocation after failed production validation.
- Stable release tagging with immutable `prod-*` tags.

## Files Created Or Updated

### Workflows

- `.github/workflows/ci-release.yml`
  - Release branch CI, preview validation, and `release/staging` backend smoke validation.
- `.github/workflows/deploy-production.yml`
  - Controlled production verification, stable tagging, and failure-triggered rollback.
- `.github/workflows/rollback-or-fail.yml`
  - Rollback workflow for automatic and manual recovery.
- `.github/workflows/env-guard.yml`
  - Environment template and secret validation.
- `.github/workflows/route-audit.yml`
  - Critical Next.js route and redirect validation.

### Backend

- `Backend/src/config/runtimeMetadata.js`
  - Exposes version and commit metadata for health probes.
- `Backend/src/config/loadEnv.js`
  - Startup env validation for Mongo, JWT, frontend origins, and cookie config.
- `Backend/src/app/createApp.js`
  - Production health payloads with app/db/runtime details.
- `Backend/controllers/authController.js`
  - Legacy controller now delegates to the canonical auth module.
- `Backend/controllers/superAdmin.controller.js`
  - Preserves control-plane role identity for sales/onboarding flows while keeping platform access rules intact.
- `Backend/.env.example`
  - Documents required auth cookie env.

### Frontend

- `Frontend/app/api/release/health/route.ts`
  - Frontend deployment health endpoint with commit/environment metadata.
- `Frontend/jest.config.js`
  - Keeps unit tests isolated from Playwright specs.
- `Frontend/tsconfig.ci.json`
  - CI-safe typecheck entrypoint independent of `.next/types`.
- `Frontend/playwright.release.config.ts`
  - Dedicated release smoke configuration.
- `Frontend/tests/release-route-smoke.spec.js`
  - Preview/production browser validation for platform and tenant route protection.
- `Frontend/package.json`
  - Explicit unit/e2e/typecheck scripts.

### Release Tooling

- `scripts/release/auth-consistency-check.mjs`
  - Fails if auth cookies are mutated outside the canonical cookie module.
- `scripts/release/backend-startup-check.mjs`
  - Boots backend without Mongo to prove startup safety before merge.
- `scripts/release/env-guard.mjs`
  - Validates env templates and CI/production secrets.
- `scripts/release/route-audit.mjs`
  - Verifies critical Next.js routes and redirects in build output.
- `scripts/release/wait-for-health.mjs`
  - Polls health endpoints until service, health, and commit match.
- `scripts/release/verify-frontend.mjs`
  - Verifies frontend health directly.
- `scripts/release/verify-backend.mjs`
  - Verifies backend health directly.
- `scripts/release/smoke-api.mjs`
  - Verifies auth, role boundaries, lead creation, pipeline moves, follow-ups, and cross-tenant isolation with cleanup.
- `scripts/release/show-release-status.mjs`
  - Shows current frontend/backend production version state.
- `scripts/release/rollback-last-stable.mjs`
  - Rolls frontend and backend back to a known-good commit.
- `scripts/release/send-alert.mjs`
  - Sends release/rollback alerts to a webhook.
- `scripts/release/redeploy-production.ps1`
  - Windows-safe workflow dispatcher for production redeploy.
- `scripts/release/rollback-production.ps1`
  - Windows-safe workflow dispatcher for rollback.

### Repo-Level

- `package.json`
  - Release scripts for env guards, route audit, auth checks, verification, smoke, and rollback.
- `render.yaml`
  - Production auto-deploy disabled; staging aligned to `release/staging`.
- `.gitignore`
  - Ignores generated validation artifacts and Playwright reports.

## Workflow Model

### `ci-release.yml`

- Runs on `pull_request` to `main`.
- Runs on `push` to `release/**`.
- Validates:
  - backend dependency install
  - auth cookie consistency
  - backend boot
  - backend tests
  - frontend lint
  - frontend unit tests
  - frontend typecheck
  - frontend build
  - Vercel preview health
  - preview browser smoke
- On `release/staging`, additionally validates Render staging backend health and API smoke.

### `deploy-production.yml`

- Runs automatically on `push` to `main`.
- Supports manual redeploy with `workflow_dispatch`.
- Production sequence:
  1. Validate secrets.
  2. Resolve target SHA.
  3. Manually redeploy frontend only when operator-triggered.
  4. Trigger Render production deploy hook for the exact SHA.
  5. Wait for frontend production health to report the target SHA.
  6. Wait for backend production health to report the target SHA.
  7. Run API smoke tests.
  8. Run browser smoke tests.
  9. Record release status.
  10. Tag immutable stable release `prod-YYYYMMDD-HHMMSS-<sha7>`.
- If verification fails, `rollback-or-fail.yml` is called with `latest-stable`.

### `rollback-or-fail.yml`

- Can be called automatically or triggered manually.
- Rollback sequence:
  1. Resolve rollback target (`latest-stable`, `previous-stable`, SHA, or tag).
  2. Roll frontend back using the Vercel rollback API.
  3. Trigger backend redeploy on Render with `?ref=<sha>`.
  4. Wait for frontend and backend to report the rollback SHA.
  5. Re-run API smoke and browser smoke.
  6. Send alert.

## Branch Strategy And Protection

### Branches

- `feature/*` or `fix/*`
  - Developer work only. Never deploy production.
- `release/*`
  - Candidate validation branches.
- `release/staging`
  - Persistent backend staging lane for Render.
- `main`
  - Production-stable only.

### GitHub Protection Rules For `main`

- Require a pull request before merging.
- Require approvals: minimum 1, preferably 2 for privileged/auth changes.
- Dismiss stale approvals on new commits.
- Require conversation resolution before merge.
- Require status checks to pass before merging.
- Required checks:
  - `template-guard`
  - `ci-guard`
  - `route-audit`
  - `backend-validation`
  - `frontend-validation`
  - `preview-validation`
- Require branches to be up to date before merging.
- Include administrators.
- Restrict direct pushes.
- Block force pushes.
- Block branch deletion.

### Recommended Protection For `release/staging`

- Restrict pushes to release managers only.
- Require:
  - `backend-validation`
  - `frontend-validation`
  - `preview-validation`
  - `staging-backend-validation`

## Required Secrets

- `VERCEL_TOKEN`
- `VERCEL_ORG_ID`
- `VERCEL_PROJECT_ID`
- `FRONTEND_PRODUCTION_URL`
- `BACKEND_PRODUCTION_URL`
- `RENDER_PRODUCTION_DEPLOY_HOOK`
- `QA_SUPERADMIN_EMAIL`
- `QA_SUPERADMIN_PASSWORD`
- `QA_PRIMARY_TENANT_ID`
- `QA_SECONDARY_TENANT_ID`
- `BACKEND_STAGING_URL`
  - Recommended for `release/staging` verification.
- `ALERT_WEBHOOK_URL`
  - Optional but strongly recommended.

## Operator Commands

### Local / CI scripts

- `npm run release:env:templates`
- `npm run release:env:ci`
- `npm run release:env:production`
- `npm run release:routes`
- `npm run release:auth:consistency`
- `npm run release:backend:boot`
- `npm run release:verify:frontend`
- `npm run release:verify:backend`
- `npm run release:auth`
- `npm run release:isolation`
- `npm run release:smoke:api`
- `npm run release:smoke:web`
- `npm run release:smoke`
- `npm run release:verify`
- `npm run release:rollback`

### PowerShell-safe operator entry points

- `powershell -ExecutionPolicy Bypass -File .\scripts\release\redeploy-production.ps1 -TargetRef main`
- `powershell -ExecutionPolicy Bypass -File .\scripts\release\rollback-production.ps1 -TargetRef latest-stable`

### GitHub CLI equivalents

- `gh workflow run deploy-production.yml --ref main --field target_ref=main --field run_rollback_on_failure=true`
- `gh workflow run rollback-or-fail.yml --ref main --field target_ref=latest-stable --field reason="Manual rollback"`

## Production Runbook

### Safe release

1. Merge the validated release PR into `main`.
2. Wait for `deploy-production.yml`.
3. Confirm:
   - frontend health endpoint reports the release SHA
   - backend health endpoint reports the same SHA
   - API smoke passes
   - browser smoke passes
   - a new `prod-*` tag exists

### Verify production

1. `npm run release:verify`
2. `npm run release:verify:frontend`
3. `npm run release:verify:backend`
4. Review the latest `prod-*` tag and GitHub Actions artifacts.

### Manual redeploy

1. Dispatch `deploy-production.yml` with `target_ref=<sha-or-tag>`.
2. Use `scripts/release/redeploy-production.ps1` or `gh workflow run`.
3. Confirm the release SHA on both health endpoints.

### Rollback

1. Run `rollback-or-fail.yml` with `target_ref=latest-stable` or `previous-stable`.
2. Wait for both health endpoints to report the rollback SHA.
3. Confirm rollback smoke passes.
4. Investigate the failed release before any re-promotion.

### Failed deploy investigation

1. Review `production-deployment-artifacts` or `rollback-artifacts`.
2. Check whether failure class is:
   - build
   - deployment
   - health
   - auth
   - tenant isolation
3. Use:
   - `npm run release:verify`
   - `npm run release:verify:frontend`
   - `npm run release:verify:backend`
   - `npm run release:auth`
   - `npm run release:isolation`
4. If backend health is bad, inspect Render deploy logs and `RENDER_GIT_COMMIT`.
5. If frontend health is bad, inspect the Vercel production deployment and confirm commit alignment.

## Failure Matrix

- Frontend build fails
  - Release is blocked in CI or manual production redeploy fails. No stable tag is created.
- Backend startup/test fails
  - Release branch is blocked before merge.
- Preview validation fails
  - PR must not merge to `main`.
- Render deployment fails
  - Production workflow fails, alert fires, rollback workflow is invoked.
- Frontend production health never reaches target SHA
  - Production workflow fails, alert fires, rollback workflow is invoked.
- Backend production health never reaches target SHA
  - Production workflow fails, alert fires, rollback workflow is invoked.
- API smoke fails
  - Release is marked unhealthy, rollback workflow is invoked.
- Browser smoke fails
  - Release is marked unhealthy, rollback workflow is invoked.
- Cross-tenant isolation fails
  - Treat as critical security failure. Release is unhealthy and rollback is mandatory.
- Rollback fails
  - Alert fires. Manual platform intervention is required immediately.

## Platform-Specific Rollback Behavior

### Vercel frontend

- Automatic path:
  - Roll back to the production deployment that matches the last known-good tag SHA using the Vercel rollback API.
- Manual fallback:
  - Dispatch `deploy-production.yml` with a known-good tag or SHA.

### Render backend

- Automatic path:
  - POST to the Render production deploy hook with `?ref=<last-good-sha>`.
- Important rule:
  - Production `autoDeploy` is disabled so rollback is not overwritten by an automatic redeploy from `main`.

### GitHub main branch release

- Stable tags are only created after production verification succeeds.
- The rollback source of truth is the latest good `prod-*` tag, not the tip of `main`.

## Known Limitations

- Full backend lint remains blocked by existing repository debt outside this release hardening change. The release gate therefore relies on startup validation, automated tests, route audit, auth consistency, preview verification, and production smoke instead of pretending repo-wide lint is green.
- Automatic backend preview validation only becomes persistent when `release/staging` is used and `BACKEND_STAGING_URL` is configured.
- Alerts require `ALERT_WEBHOOK_URL`; without it, workflows still fail correctly but notifications are skipped.
- Automatic rollback depends on existing stable `prod-*` tags. The first healthy production deployment establishes that baseline.
