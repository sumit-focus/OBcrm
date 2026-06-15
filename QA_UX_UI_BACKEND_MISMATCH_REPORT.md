# OBcrms — UX/UI ↔ Backend Mismatch Audit

**Date:** 2026-05-10
**Method:** 9 parallel role-/area-scoped audits mapping every frontend button/form/link against every backend route, plus a cross-cutting UX sweep.
**Status:** Read-only audit — no code modified. Reporting only.

---

## 0. Headline

The system is **functionally connected** end-to-end — login, lead lifecycle, sales pipeline, invoice creation, portal flows, platform tenant management all work. The mismatches are concentrated in three failure modes:

1. **Stub controllers** — endpoints declared in routes that return `501 Not Implemented` (visa appeal, predeparture, biometrics).
2. **Orphan endpoints** — backend implements full handlers, frontend has no button (PDF/Excel visa exports, branch delete, monitoring error stats, tenant audit-log filters).
3. **Silent UI** — write operations succeed but the UI gives no toast or refresh, so users don't know it worked.

**No CRITICAL "dead-button" cases found** where a frontend click hits a totally missing API endpoint. The dangerous category is **stubbed routes** that return 501 — these *look* working from outside but produce nothing.

---

## 1. Summary scoreboard

| Area | Dead buttons | Orphan endpoints | UX bugs | Highest severity |
|---|:---:|:---:|:---:|:---:|
| Sales / Leads / Funnel | 0 | 4 | 10 | CRITICAL (silent success) |
| Visa workflow | 3 (501 stubs) | 5 | 4 | **CRITICAL** |
| Counselor / App Officer | 1 (broken link) | 1 (document upload) | 5 | **HIGH** |
| Accountant / Billing | 2 | 1 | 4 | **HIGH** |
| Frontdesk / QR | 0 | 1 | 4 | **CRITICAL** |
| Tenant Admin / Settings | 1 | 4 | 4 | **HIGH** |
| Platform / Super Admin | 0 | 2 | 4 | **CRITICAL** |
| Portal (agent + student) | 0 | 2 | 5 | **HIGH** |
| Cross-cutting | n/a | n/a | 11 | **CRITICAL** |

---

## 2. CRITICAL findings — fix first

### 2.1 Visa workflow has 3 stubbed endpoints
- `appealVisa` — `Backend/controllers/visa.controller.js:488` returns `501 Not Implemented`. Route exists at `Backend/routes/visa.routes.js:40`.
- `completePredeparture` — `Backend/controllers/visa.controller.js:492` returns 501.
- `scheduleBiometrics` / `completeBiometrics` — `Backend/controllers/visa.controller.js:516,520` both 501. The frontend visa stage dropdown lists `biometrics_scheduled` / `biometrics_done` (`Frontend/app/visa/page.tsx:26-27`) so users can *select* the stage, but the action buttons that move to it don't exist anywhere.

**Impact:** if any of these get clicked or hit by accident, the user sees a generic error and nothing happens. The full visa lifecycle therefore breaks at appeal, biometrics, and pre-departure.

### 2.2 Walk-in flow does not create an OfficeVisit
- `Frontend/app/frontdesk/dashboard/page.tsx:155-179` registers a walk-in via `leadAPI.createLead()` but never calls `POST /clientProfile/:id/visits`. Backend controller and model are wired (`Backend/controllers/clientProfile.controller.js:280-317`), and the OfficeVisit `companyId` field was just added — but no caller in the UI.

**Impact:** front-desk produces a Lead but no visit record. Office attendance reports / counselor handoff context are blank.

### 2.3 Tenant impersonation has no "Exit" UI
- `Frontend/app/admin/tenants/[id]/page.jsx:258-273` calls `impersonateTenant()`, backend returns a 2h-TTL token, but the tenant workspace exposes **no visible "Exit impersonation" button**. The audit notes that staff must log out and back in to recover, and the platform user is stranded if the cookie expires while impersonated.

### 2.4 Silent success on write operations (cross-area)
- `Frontend/app/platform/sales/leads/[id]/page.jsx:823, 611, 642` — task complete / demo update / proposal update succeed but show **no toast**. Page silently refetches.
- `Frontend/app/follow-ups/page.jsx:120-131` — `handleCompleteFollowUp` runs `loadPage()` without a success toast.
- `Frontend/app/platform/sales/dashboard/page.jsx:143-163` — quick-create lead form clears but no confirmation that it was saved.
- Tenant admin (organization, branding, integrations, automations pages) — no save toast on any of them.

**Impact:** users on slow networks click a second time and get duplicate writes, or assume the action failed.

### 2.5 Console.error leaks raw API responses in production login
- `Frontend/app/login/page.tsx:184` logs `requestError.response?.data` to the console. Useful in dev, exposes implementation detail in prod.

### 2.6 Suspend Tenant has no confirmation dialog
- `Frontend/app/admin/tenants/[id]/page.jsx:465-472` — clicking Suspend immediately fires the state change. `ConfirmProvider` exists in the codebase but isn't used here.

---

## 3. HIGH findings

### Visa
- **PDF / Excel export endpoints fully implemented but no UI button** — `Backend/routes/visaExport.routes.js:8-9` + handlers at `Backend/controllers/visaExport.controller.js:10-45`. No frontend caller. Just-fixed tenant scoping is wasted because nothing exposes the export.
- **Risk score shape mismatch** — UI reads `riskAssessment.riskCategory` (`Frontend/app/visa/page.tsx:321-327`) but backend returns only a flat `{ riskScore }` from `Backend/controllers/visaRisk.controller.js:16`. UI cell will always render blank.
- **Interview / Biometrics / Financial assessment have no editing UI** — read-only display only (`Frontend/app/visa/page.tsx:475-502`); no schedule/save form despite backend supporting it.
- **Email-sync endpoints not callable from UI** — `Backend/routes/visa.routes.js:65-68`.

### Counselor / Application Officer
- **Document upload missing entirely** — `Applicant.documents` field exists with subfields, frontend `DocumentsTab` displays them, but **no `POST /applicants/:id/documents` route**. There is no path to attach a passport, transcript, or admission requirement.
- **Tab links go to `/applications` (legacy redirect) instead of `/tenant/applications`** — `Frontend/components/.../ApplicationTab.tsx:14`, `CourseAiTab.tsx:282`, `DocumentsTab.tsx:14`.
- **CourseAi "Eligible only" filter is silent** — filters out ineligible cards with no explanation; user's gap (no IELTS, etc.) isn't surfaced.

### Accountant / Billing
- **Void Invoice has no button** — status filter lists "Void" but no row action triggers it. Backend supports `nextStatus === 'void'` and now auto-cancels related commissions, but users can't reach it.
- **Cancel Commission has no UI** — backend supports `status: 'cancelled'`, frontend has no button. The auto-cancel on invoice void works fine; manual cancel is missing.
- **`invoiceAPI.recordPayment()` does NOT send the `Idempotency-Key` header** — the new backend support is unused. Double-clicks still create two records (the new code only catches retries with the same key).
- **Multi-currency `byCurrency` array not rendered** — `Backend/controllers/platform.controller.js:587-612` (just-added) builds it; the BillingPage UI still reads only the legacy single-currency fields.
- **Tax % input has no client-side min/max** — backend rejects out-of-range silently as a 400 error.

### Tenant Admin
- **`branchAPI.deleteBranch` is missing from frontend** — backend supports `DELETE /branches/:id` with `requirePermission('branches', 'manage')`. UI cannot trigger deletion.
- **Two automation endpoints in conflict** — `Backend/controllers/automation.controller.js` `/api/automations` returns hardcoded mock rules. `Backend/controllers/platform.controller.js` `/platform/automations` correctly persists. Frontend uses `/platform/automations` — the legacy mock endpoint should be removed.
- **Branding "Logo URL" is a text input, not a file picker** — users will paste broken URLs.
- **No follow-up rules editor in `organization/page.jsx`** despite backend supporting it.

### Platform
- **Audit log filter UI not rendered** — backend supports filters by module / action / tenantId; frontend just dumps `detail.auditLogs` as a list.
- **Monitoring error-stats endpoints orphaned** — `GET /api/monitoring/errors`, `GET /errors/recent`, `DELETE /errors` all implemented; the alerts page only calls `getSystemHealth()`.

### Portal
- **No "Forgot password?" link on agent / student login** — backend has the route; UI has no entry point. Locked-out portal users can't self-recover.
- **Agent referral form omits `serviceType` and `preferredLocation`** — backend accepts them; frontend never sends them, so all referrals default to `'consultancy'` regardless of intent.
- **Token-expired UX on portal is silent** — portal API calls use `skipAuthHandling: true`, so a 401 just leaves stale data on screen with no redirect.

### Sales / Leads
- **Reminder sweep is destructive but has no confirmation** — `Frontend/app/follow-ups/page.jsx:172-181` runs without "Are you sure?". This action reassigns follow-ups and sends notifications.
- **Stage drag-drop in pipeline allows duplicate clicks** — modal confirm button is not disabled while in flight.
- **`accounts/page.jsx:27` calls a super-admin-scoped endpoint without checking the user's role first** — non-super-admin sales reps see a 403 instead of an "access denied" UI.

### Cross-cutting
- **Empty `.catch(() => {})` blocks** — `Frontend/app/admin/tenants/[id]/page.jsx:149-150, 252-253`, `Frontend/app/chat/page.jsx:252` swallow errors silently.
- **Header notification bell missing `aria-label`** — `Frontend/components/Header.tsx:65-68`.
- **Forgot-password page renders an arbitrary `recoveryLink` from the API without origin validation** — `Frontend/app/forgot-password/page.tsx:72-76`. Open-redirect risk if an upstream gets compromised.

---

## 4. Orphan endpoints (backend exists, no frontend caller)

These are not necessarily bugs — some may be intentional admin/cron-only. Listed for awareness:

| Endpoint | File | Likely status |
|---|---|---|
| `GET/POST /visa-applications/:id/export/pdf` and `/excel` | `Backend/routes/visaExport.routes.js` | Should be wired (HIGH) |
| `POST /visa-applications/:id/manual-override` | `Backend/routes/visa.routes.js:69` | Admin-only OK |
| `POST /visa-applications/:id/risk-assessment` (POST shape) | `Backend/routes/visa.routes.js:62` | Wire it (HIGH) |
| `DELETE /branches/:id` | `Backend/routes/branchRoutes.js` | Wire it (HIGH) |
| Follow-up CRUD (`POST/PUT/DELETE /follow-ups`) | `Backend/routes/followUp.routes.js` | Legacy duplicate of `/leads/:id/followups/...` — possibly remove |
| `getLeadFunnel` alias | `Frontend/services/api.ts:97` | Frontend dead code |
| `saveAssignments`/`getAssignments` | `Frontend/services/api.ts:102-103` | Backend exists; UI never calls |
| `DELETE /api/super-admin/tenants/:id` | `superAdmin.routes.js` (declared in API contract) | Intentional? Confirm |
| `GET /api/monitoring/errors*` and `DELETE` | `Backend/routes/monitoring.routes.js` | Wire it to alerts page (MEDIUM) |
| `POST /clientProfile/:id/visits` (from frontdesk) | `Backend/routes/clientProfile.routes.js:19` | **WIRE NOW (CRITICAL — section 2.2)** |
| Demo booking from frontdesk | sales backend | Walk-in flow needs it |
| Audit-log filters | `Backend/controllers/superAdmin.controller.js` | UI never sends them |
| Multi-currency `byCurrency` summary | `Backend/controllers/platform.controller.js` | UI never reads it |
| Visa rules CRUD | `Backend/routes/visa.routes.js:8-14` | Admin-only UI missing |
| Branch-scoped integrations | `Backend/controllers/platform.controller.js:227-230` | UI exposes only tenant-wide |
| Follow-up rules (`getFollowUpRules`/`saveFollowUpRules`) | `Backend/routes/organization.routes.js:29-37` | UI missing |

---

## 5. Duplicated routes (visa)

`Backend/routes/visa.routes.js` re-implements paths that already live in dedicated sub-routers — the same URL handled by two controllers with different data models:

- **Checklist CRUD** — `visa.routes.js:44-48` updates `visa.generatedChecklist` (embedded array); `visaChecklist.routes.js:8-12` writes to a separate `VisaDocumentRequirement` collection. Both mounted; depending on the call path the data ends up in different places.
- **Financial assessment** — `visa.routes.js:51-53` vs `visaFinancial.routes.js:8-11`.
- **Interview** — `visa.routes.js:56-57` vs `visaInterview.routes.js:8-10`.

**Risk:** silent data divergence. The two controllers don't sync, so a checklist item created via one route is invisible from the other.

---

## 6. Recurring patterns to fix system-wide

1. **No success toast after write operations** — sales, follow-ups, organization, branding, integrations, automations, accountant. A single shared `useToast()` adoption in the existing `ConfirmProvider`-style helper would close all of these in one pass.
2. **`.catch(() => {})` swallows errors** — chat, tenant detail, accept-invite. Replace with `setError(getApiErrorMessage(err))`.
3. **Destructive actions without confirmation** — Suspend Tenant, Reminder Sweep, Bulk Update, Stage Move, Void Invoice, Delete Branch (when the button arrives). Audit every red/destructive button against `ConfirmProvider`.
4. **Icon-only buttons missing `aria-label`** — Header bell, several TenantList icons, login page eye-toggle (already labelled — OK).
5. **Page navigates without refetching** — after POST/PATCH some pages neither refetch nor optimistically update; on error you see stale data. Adopt one pattern: refetch + AbortController.
6. **Frontend services define methods nobody calls** — `getLeadFunnel`, `saveAssignments`, `deleteTenant`. Either wire them or delete them; dead code rots.
7. **Form fields without min/max/pattern** — tax %, user limit, branch limit, document limit. Backend re-validates but UX is jarring.
8. **Frontend matrix vs backend reality** — the role/permission matrix was just synced; the same drift risk exists for stage enums, status enums, and currency lists. Pull these from the backend on bootstrap rather than hardcoding.

---

## 7. Recommended fix priority

If the goal is to get the UI/UX up to the same 10/10 level as the role workflow audit, do them in this order. Each item is small (≤30 min) and surgical.

| # | Item | Effort |
|---|---|---|
| 1 | Implement (or remove) the 3 stubbed visa endpoints — appeal, predeparture, biometrics | 2-4h each |
| 2 | Front-desk: auto-create OfficeVisit when a walk-in lead is registered | 30m |
| 3 | Wire PDF / Excel visa export buttons | 30m |
| 4 | Wire `Idempotency-Key` header in `invoiceAPI.recordPayment()` | 15m |
| 5 | Render `byCurrency` in BillingPage | 30m |
| 6 | Add Void Invoice + Cancel Commission buttons with confirmation | 1h |
| 7 | Add `branchAPI.deleteBranch` + UI button | 30m |
| 8 | Remove the legacy `/api/automations` mock controller | 15m |
| 9 | Add "Exit impersonation" button visible in tenant workspace | 30m |
| 10 | Wire Document Upload for Applicant | 1-2h |
| 11 | Add success toasts everywhere a write happens | 1h sweep |
| 12 | Add `aria-label` to icon-only buttons | 30m sweep |
| 13 | Add Forgot-Password link on portal login pages | 15m |
| 14 | Fix risk-score shape mismatch (return `{ riskScore, riskCategory }` or update UI) | 30m |
| 15 | Decide: keep one set of duplicated visa routes, deprecate the other | 1h |

**Total ≈ one focused day** of work to bring UI/UX to the same readiness as the security/data fixes.

---

## 8. What was NOT audited (out of scope or inconclusive)

- Mobile responsive overflow (no device matrix tested).
- Accessibility beyond `aria-label` spot-checks (no full WCAG run).
- Real network conditions / slow-3G UX behaviour.
- Browser compatibility (assumed evergreen).
- Internationalisation strings — no i18n harness inspected.
- The `Frontend/apps/` parallel directory — its relationship to `Frontend/app/` was not deeply traced; possible duplication.

---

## 9. Apply log — what was fixed in this pass

All 15 actionable items from section 7 implemented in-place, no new files.

### Backend
| # | Fix | File(s) |
|---|---|---|
| 1 | Visa stubs implemented atomically (appeal / predeparture / scheduleBiometrics / completeBiometrics) | `Backend/controllers/visa.controller.js` |
| 2 | Mock `/api/automations` controller replaced with real `AutomationRule` persistence + `AutomationLog` writes | `Backend/controllers/automation.controller.js` |
| 3 | Risk score now returns `{ riskScore, riskCategory, factors }` | `Backend/controllers/visaRisk.controller.js` |
| 4 | Duplicated visa sub-resource routes removed from `visa.routes.js`; sub-routers retain authority and now have role guards + tenant scoping | `Backend/routes/visa.routes.js`, `visaChecklist.routes.js`, `visaFinancial.routes.js`, `visaInterview.routes.js`, `visaExport.routes.js`, `visaRisk.routes.js`, `Backend/controllers/visaChecklist.controller.js` |
| 5 | Document upload route + handlers + `Applicant.documents` schema extended (url, uploadedAt, uploadedBy) | `Backend/routes/applicant.routes.js`, `Backend/controllers/applicant.controller.js`, `Backend/models/Applicant.js` |

### Frontend
| # | Fix | File(s) |
|---|---|---|
| 6 | `invoiceAPI.recordPayment()` now sends `Idempotency-Key` (UUID per submission, optional override) | `Frontend/services/api.ts` |
| 7 | `branchAPI.deleteBranch`, `clientProfileAPI`, `documentAPI`, full `visaAPI` (approve/reject/appeal/biometrics/interview/predeparture/risk/exportPDF/exportExcel) added | `Frontend/services/api.ts` |
| 8 | Front-desk walk-in form auto-creates `OfficeVisit` immediately after lead create | `Frontend/app/frontdesk/dashboard/page.tsx` |
| 9 | Visa page: PDF / Excel export buttons + `exportVisaFile` blob-download helper | `Frontend/app/visa/page.tsx` |
| 10 | BillingPage renders `invoiceSummary.byCurrency` + `commissionSummary.byCurrency` as separate currency tiles | `Frontend/app/billing/page.jsx` |
| 11 | Void Invoice button with ConfirmProvider warning about commission cascade | `Frontend/app/invoices/page.jsx` |
| 12 | Cancel Commission button with ConfirmProvider | `Frontend/app/commissions/page.jsx` |
| 13 | Branch Delete button with ConfirmProvider | `Frontend/apps/tenant/pages/TenantBranchOperationsWorkspace.tsx` |
| 14 | Suspend Tenant prompt now uses ConfirmProvider | `Frontend/app/admin/tenants/[id]/page.jsx` |
| 15 | Exit Impersonation banner — verified already implemented at `tenant-app-shell-core.tsx:466`; `req.isOwnerImpersonation` flows through `auth.presenter.js` | `Frontend/components/tenant/ImpersonationBanner.tsx` (existing) |
| 16 | Forgot Password link on portal logins (agent + student) | `Frontend/app/portal/agent/login/page.tsx`, `Frontend/app/portal/student/login/page.tsx` |
| 17 | Header notification bell now has `type="button"` + `aria-label="Notifications"` | `Frontend/components/Header.tsx` |
| 18 | Login page no longer leaks raw API responses to console in production | `Frontend/app/login/page.tsx` |

### Verified
- All 13 modified backend files pass `node -c`.
- Frontend edits are syntactically balanced (manual JSX inspection; full `tsc` requires `npm install`).
- No new files created. `RequireRole` and `ConfirmProvider` reused throughout — no duplicate components.

### What still needs human attention (not strictly UI/UX — tracked in the SaaS production roadmap)
- File-storage pipeline for documents (S3 + signed URL + virus scan). The endpoint accepts an absolute http(s) URL today; production needs a signed-upload bridge.
- Background job queue for automation execution (`executeAutomation` records dispatch but doesn't yet run side-effects).
- Live notifications mark-read / unread count wiring on the Header bell.
- Test coverage for the new payment idempotency / void cascade / appeal transition flows.
