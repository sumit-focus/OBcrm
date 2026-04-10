# CRM + ERP Architecture Freeze

Last audited: 2026-04-10

## Scope Guard

This document applies only to the internal multi-tenant CRM + ERP product in this repository.

- In scope:
  - `Backend/`
  - `Frontend/`
  - `.github/workflows/`
  - `render.yaml`
  - release tooling under `scripts/release/`
- Out of scope:
  - any public marketing, website, blog, or landing-page implementation not required for CRM + ERP runtime

## Runtime Source Of Truth

### Backend

Canonical backend boot path:

1. `Backend/server.js`
2. `Backend/src/config/loadEnv.js`
3. `Backend/src/app/createApp.js`
4. `Backend/src/app/registerRoutes.js`

Canonical backend mounted route families:

- `/api/auth`
- `/api/dashboard`
- `/api/leads`
- `/api/branches`
- `/api/notifications`
- `/api/students`
- `/api/applicants`
- `/api/applications/lookup`
- `/api/invoices`
- `/api/company`
- `/api/organization`
- `/api/catalog`
- `/api/transfers`
- `/api/commissions`
- `/api/reports`
- `/api/platform`
- `/api/super-admin`
- `/api/super-admin/sales`
- `/api/super-admin/imports`
- `/api/intelligence`
- `/api/funnel`
- `/api/public`
- `/api/visa-applications`
- `/api/chat`
- `/api/client-profile`
- `/api/course-ai`
- `/api/lead-intelligence`
- `/api/tasks`
- `/api/attendance`
- `/api/leaves`
- `/api/portal`
- `/api/public/chatbot`
- `/api/workflow/import`
- `/api/follow-ups`
- `/api/monitoring`
- `/api/automations`
- `/api/workflow-stages`

### Frontend

Canonical frontend boot path:

1. `Frontend/app/layout.tsx`
2. `Frontend/middleware.ts`
3. `Frontend/next.config.js`
4. `Frontend/services/runtimeConfig.js`
5. `Frontend/services/apiClient.js`

Canonical frontend route families:

- `/login`
- `/forgot-password`
- `/reset-password`
- `/invite/accept`
- `/platform/*`
- `/tenant/*`
- `/portal/*`
- `/forms/[slug]`
- `/qr/[id]`

Canonical frontend application shells:

- tenant shell: `Frontend/components/app/tenant-app-shell-core.tsx`
- platform shell: `Frontend/components/admin/platform-shell-core.jsx`

## File Classification

### Active product runtime files

- Backend entrypoint and app wiring live under `Backend/server.js` and `Backend/src/app/*`
- Backend auth runtime lives under `Backend/controllers/auth.controller.js` plus `Backend/src/modules/auth/auth.routes.js`
- Backend dashboard, branches, notifications, and leads runtime lives under `Backend/src/modules/*`
- Frontend runtime lives under `Frontend/app/*`, `Frontend/components/*`, `Frontend/context/*`, `Frontend/services/*`, and `Frontend/apps/*`

### Compatibility shims kept on purpose

These are still imported by live product code and must stay until imports are standardized:

- `Frontend/components/app/app-shell.tsx`
- `Frontend/components/app/app-shell.jsx`
- `Frontend/components/app/shared.tsx`
- `Frontend/components/app/shared.js`
- `Frontend/components/admin/super-admin-shell.tsx`
- `Frontend/components/admin/super-admin-shell.jsx`
- `Backend/routes/branchRoutes.js`
- `Backend/routes/dashboard.routes.js`
- `Backend/routes/notification.routes.js`

### Dead or shadowed runtime files removed in this phase

These had no import path into the active runtime or were shadowed by canonical redirects:

- `Backend/routes/auth.routes.js`
- `Backend/routes/lead.routes.js`
- `Backend/controllers/lead.controller.refactored.js`
- `Backend/src/modules/auth/service.js`
- `Backend/src/modules/auth/presenter.js`
- `Frontend/apiClient.js`
- `Frontend/Dashboard.tsx`
- `Frontend/DashboardLayout.tsx`
- legacy route tree under `Frontend/app/dashboard/*`
- `Frontend/components/SuperAdminLayout.tsx`
- `Frontend/components/Sidebar.tsx`
- `Frontend/components/layouts/StaffLayout.tsx`
- `Frontend/components/layouts/SuperAdminLayout.tsx`
- `Frontend/RoleGuard.tsx`
- `Frontend/auth.ts`

## Route Freeze

### Canonical internal routes

- platform admin: `/platform/*`
- tenant workspace: `/tenant/*`
- portal access: `/portal/agent/*`, `/portal/student/*`
- auth and recovery: `/login`, `/forgot-password`, `/reset-password`, `/invite/accept`

### Alias or duplicate routes retained but hidden from navigation

These routes are allowed as compatibility redirects or duplicate entrypoints, but they are not canonical product navigation targets:

- `HIDE` `/tenant/highlights` -> `/tenant/dashboard`
- `HIDE` `/tenant/meetings` -> `/tenant/calendar`
- `HIDE` `/tenant/tickets` -> `/tenant/reminders`
- `HIDE` `/tenant/newsletter-templates` -> `/tenant/forms`
- `HIDE` `/tenant/user-management` -> duplicate of `/tenant/users`
- `HIDE` `/platform/import` -> `/platform/onboarding`
- `HIDE` `/platform/audit` -> `/platform/alerts`
- `HIDE` `/platform/ai-insights` -> `/platform/dashboard`
- `HIDE` `/dashboard` -> `/tenant/dashboard`
- `HIDE` `/admin/*`, `/superadmin/*`, `/super-admin/*`, `/owner/*` -> platform canonical routes

### Navigation decision applied in this phase

Removed from active tenant navigation:

- `Highlights`
- `Meetings`
- `Tickets`
- `Newsletter Templates`
- `User Management`

Canonical tenant navigation stays on:

- `/tenant/dashboard`
- `/tenant/leads`
- `/tenant/pipeline`
- `/tenant/follow-ups`
- `/tenant/reminders`
- `/tenant/students`
- `/tenant/applications`
- `/tenant/documents`
- `/tenant/courses`
- `/tenant/calendar`
- `/tenant/tasks`
- `/tenant/visa`
- `/tenant/transfers`
- `/tenant/commissions`
- `/tenant/reports`
- `/tenant/attendance`
- `/tenant/leave`
- `/tenant/branches`
- `/tenant/users`
- `/tenant/employees`
- `/tenant/automations`
- `/tenant/forms`
- `/tenant/settings`
- `/tenant/setup`
- `/tenant/cash-received`

## Branch And Environment Ownership

- `feature/*`
  - development only
  - never production
- `release/*`
  - verification only
  - Vercel preview target for release proof
- `release/staging`
  - persistent backend staging lane
  - Render staging service branch
- `main`
  - production only
  - only validated release PRs may merge here

## Deployment Mapping

### Frontend production

- platform: Vercel
- project: `obcrms-frontend`
- root directory: `Frontend`
- production branch: `main`
- stable aliases:
  - `https://obcrms-frontend.vercel.app`
  - `https://obcrms-frontend-obcrms-bits-projects.vercel.app`
  - `https://obcrms-frontend-git-main-obcrms-bits-projects.vercel.app`

### Backend production

- platform: Render
- service: `obcrms-backend`
- root directory: `Backend`
- production branch: `main`
- production URL: `https://obcrms-backend.onrender.com`
- health endpoint: `https://obcrms-backend.onrender.com/health`
- production auto deploy: `false`

### Backend staging

- platform: Render
- service: `trust-education-backend-staging`
- root directory: `Backend`
- branch: `release/staging`
- staging URL: `https://trust-education-backend-staging.onrender.com`
- health endpoint: `https://trust-education-backend-staging.onrender.com/health`
- staging auto deploy: `true`

### Frontend staging / preview

- platform: Vercel preview deployments
- source branches: `release/*`
- current model: ephemeral branch preview URLs, not a single stable staging alias
- example branch alias observed during audit:
  - `https://obcrms-frontend-git-release-deploym-1e67fb-obcrms-bits-projects.vercel.app`

## Deploy Rules

- Frontend production promotion is tied to the Vercel project on `main`
- Backend production must be promoted by the controlled deploy workflow or Render deploy hook with the exact target SHA
- Backend production must not rely on uncontrolled Render auto deploy from `main`
- `release/*` is for preview verification only
- `release/staging` is the only persistent backend staging branch
- Never point production verification at a feature branch

## Rollback Rules

- Source of truth for rollback target: latest successful `prod-*` tag
- Frontend rollback path: Vercel rollback API through `.github/workflows/rollback-or-fail.yml`
- Backend rollback path: Render production deploy hook with `?ref=<known-good-sha>`
- Operator entrypoints:
  - `powershell -ExecutionPolicy Bypass -File .\scripts\release\redeploy-production.ps1 -TargetRef main`
  - `powershell -ExecutionPolicy Bypass -File .\scripts\release\rollback-production.ps1 -TargetRef latest-stable`

## Verified Current State

### Confirmed working today

- production backend health endpoint responds at `https://obcrms-backend.onrender.com/health`
- staging backend health endpoint responds at `https://trust-education-backend-staging.onrender.com/health`
- production frontend login route responds at `https://obcrms-frontend.vercel.app/login`
- production frontend workspace route redirects `/platform/dashboard` -> `/login` for anonymous access

### Confirmed gaps today

- the current local release branch contains `Frontend/app/api/release/health/route.ts`
- the live Vercel production deployment on `main` does not expose `/api/release/health` and returns `404`
- the latest recent `release/deployment-hardening-2026-04-08` Vercel preview deployments are failing, so there is no proven healthy frontend staging alias yet

## Phase 1 Decision

Architecture and deployment ownership are now frozen as follows:

- frontend runtime source of truth: `Frontend/app/*` plus the canonical shared shells and services
- backend runtime source of truth: `Backend/server.js` and `Backend/src/app/*`
- canonical workspace families: `/platform/*` and `/tenant/*`
- production branch: `main`
- release verification branches: `release/*`
- persistent backend staging branch: `release/staging`
- production backend target: Render `obcrms-backend`
- production frontend target: Vercel `obcrms-frontend`

The remaining release gap is not architectural ambiguity anymore. It is promotion and verification drift between this release branch and the currently live frontend deployment on `main`.
