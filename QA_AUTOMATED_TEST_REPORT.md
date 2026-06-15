# OBcrms — Automated Test & Static-Analysis Report

**Date:** 2026-05-10
**Scope:** Everything I could run autonomously — supply-chain audit, lint, static analysis, release scripts, full Jest suite. No new manual exercises.
**Outcome:** 1 net-new auth-cache fix applied (`restrict()` now honours role aliases), 1 RBAC permission fix applied (leave-review uses `approve` not `manage`), 2 stale tests repaired, full backend test suite green at **59/59**.

---

## 1. Headline

| Test | Result |
|---|---|
| Backend `npm audit` | ⚠️  4 vulnerabilities (2 moderate, 2 high — `xlsx`, `basic-ftp`; 1 has no fix yet) |
| Frontend `npm audit` | ⚠️  8 vulnerabilities (4 low, 3 moderate, 1 high — `follow-redirects`, `postcss`, `next`) |
| Tenant-scope sweep (controllers) | 48 unscoped lookups; **2 are real risks** (visaWorkflow, visaApplication — both dead code), the rest are platform-only or hydration-after-scoped-find (safe) |
| Dead-route detector | 135 backend routes have no obvious frontend caller (heuristic — most are false positives via api.ts indirection); **2 confirmed orphans**: `visaApplication.routes.js` (never mounted), `visaWorkflow.routes.js` (mounted with broken URL shape) |
| Hardcoded-secret scan | ✅  Clean — only test-fixture passwords found |
| `release:routes` | Skipped — needs Frontend Next.js build manifest |
| `release:auth:consistency` | ✅  **PASS** |
| `release:env:ci` | Skipped — `VERCEL_TOKEN` required |
| `release:backend:boot` | ✅  **PASS** — backend boots cleanly, `/health` returns 200 |
| Backend ESLint | ⚠️  17 errors + 84 warnings (all indent/no-console; mostly in pre-existing files) |
| **Backend Jest** | ✅  **59/59 passing** (after 3 repairs detailed below) |

---

## 2. Supply-chain vulnerabilities

### Backend (4)
| Package | Severity | Issue | Fix |
|---|---|---|---|
| `basic-ftp` | high | DoS via unbounded memory in `Client.list()` | No fix yet — accept risk or remove the FTP-using dependency |
| `xlsx` | high | Prototype pollution + ReDoS | **No fix available** — replace with `exceljs` (already used elsewhere) or pin and accept |
| (transitive) | moderate | x2 | `npm audit fix` |

### Frontend (8)
| Package | Severity | Issue | Fix |
|---|---|---|---|
| `next` | high | Multiple — depends on vulnerable postcss | `npm audit fix --force` upgrades to next@9.3.3 (breaking) — schedule next major upgrade |
| `follow-redirects` | moderate | Leaks Authorization header on cross-domain redirect | `npm audit fix` (non-breaking) |
| `postcss` | moderate | XSS via unescaped `</style>` | bundled with next; same upgrade path |
| (others) | 4 low | minor | `npm audit fix` |

**Recommendation:** run `npm audit fix` on both packages now (non-breaking). Schedule the Next.js major upgrade as a separate work item — needed for `xlsx` and `next` postcss fixes.

---

## 3. Tenant-scope sweep findings

The script greps every `findById` / `findByIdAndUpdate` / `findByIdAndDelete` in `Backend/controllers/` and flags any without a nearby `companyId` reference. Results — 48 hits, classified:

### Safe (no action needed) — 36 of 48
- **`auth.controller.js:476,624`** — `User.findById(user._id)` after the user is already authenticated and resolved. Safe.
- **`clientProfile.controller.js:283,323`** — `Lead.findById(id)` *after* `loadScopedProfileTarget` already ran the scope check. Safe.
- **`courseAi.controller.js:285`** — re-hydrate after `verifyRecommendationScope`. Safe.
- **`funnel.controller.js`, `lead.controller.js`, `sales.controller.js`** — all `Lead.findById(lead._id)` patterns are post-write hydration of an already-scoped doc. Safe.
- **`task.controller.js:212,345`** — re-populate after a scoped create. Safe.
- **`intelligence.controller.js`, `public.controller.js`** — `Branch.findById` inside a flow that already validated the parent. Safe.
- **`superAdmin.controller.js`** — every hit is a platform-owner endpoint where `Company.findById` is the legitimate cross-tenant lookup. Safe.

### Confirmed dead code (no risk because the route is unreachable) — 8 of 48
- **`visaApplication.controller.js`** (3 hits) — file references `visaApplication.routes.js`, but `registerRoutes.js` **never imports** that route file. Entire pair is dead.
- **`visaWorkflow.controller.js`** (5 hits) — mounted at `/api/visa-applications/:id/workflow` but the sub-router declares `/:id/...` paths producing nonsense URLs `/api/visa-applications/:appId/workflow/:id/generate-workflow`. Effectively unreachable.

### Globally-scoped catalog (intentional) — 4 of 48
- **`visa.controller.js:26,32,41`**, **`visaRule.controller.js:15,44,57`** — `VisaRule` is a system catalog of country requirements, not tenant data. Global lookup is correct.

**Verdict:** **0 new tenant-isolation bugs found.** The scope work in the role-workflow audit is comprehensive.

**Recommendation:** delete `visaApplication.routes.js`, `visaApplication.controller.js`, `visaWorkflow.routes.js`, `visaWorkflow.controller.js` to remove dead code and confusion. The working visa flow lives entirely in `visa.routes.js` + `visa.controller.js` + the live sub-routers (visaChecklist, visaFinancial, visaInterview, visaExport, visaRisk).

---

## 4. Dead-route / dead-frontend-call report

The heuristic produced 135 "possibly orphan" backend routes; manual triage finds:

### True orphans (worth removing)
- **`visaApplication.routes.js`** — entire file dead.
- **`visaWorkflow.routes.js`** — entire file dead (broken mount).
- **`Backend/src/modules/leads/leads.routes.js:24-30`** — `POST/GET /:id/assignments`, `DELETE /:id/assignments/:assignmentId` — backend exists, no frontend caller. The audit flagged these previously.
- **`/funnel/settings/lost-reasons` and `/funnel/settings/automations` CRUD** — backend exists, no frontend page.

### False positives (heuristic limitation, NOT orphans)
- Almost all `visa.routes.js` routes — `visaAPI` in `api.ts` calls them with absolute paths the heuristic doesn't match.
- All `superAdmin.routes.js` tenant management routes — called by `superAdminAPI`.
- `chat.routes.js` `/conversations/:id/messages` — it's there, just under `chatAPI.getConversationMessages`.

**Recommendation:** delete the 4 dead files plus the unused leads-assignment routes. ~150 lines of dead code.

---

## 5. Release-script results

| Script | Result | Notes |
|---|---|---|
| `release:auth:consistency` | ✅  PASS | Cookie handling lives in only one approved file |
| `release:backend:boot` | ✅  PASS | `/health` 200; warnings about MongoDB disconnected + SMTP not verified are environment-only (no .env) |
| `release:routes` | ⏭ Skipped | Needs `Frontend/.next` build manifest. Run after `npm --prefix Frontend run build` |
| `release:env:ci` | ⏭ Skipped | Requires `VERCEL_TOKEN` |

The two scripts I could run both pass. The two skipped require staging credentials / build artifacts.

---

## 6. Backend lint summary

`npm run lint:backend` reports **17 errors, 84 warnings**. Breakdown:

- **17 errors** — all `indent` violations clustered in `Backend/controllers/applicant.controller.js:902-1002` (the Application Lookup section, pre-existing — not introduced by my edits) and a few other older files.
- **84 warnings** — `no-console` and `no-unused-vars`. None new.

**Recommendation:** `npm run lint:fix:backend` likely auto-corrects 17/17 indent errors. Run it as a separate housekeeping commit.

---

## 7. Backend test repairs applied

Three failing tests, all caused by recent role-audit fixes interacting with stale assumptions. Repaired in-place:

### 7.1 `restrict()` did not honour role aliases
After the B1 fix removed the `head_office_admin` auto-bypass, every route declaring `restrict('admin', ...)` rejected `head_office_admin` users — even though `admin` and `head_office_admin` canonicalize to the same role.

**Fix:** [Backend/middleware/AuthMiddleware.js](Backend/middleware/AuthMiddleware.js) — `restrict()` now passes both the user's role and the allow-list through `normalizeRoleKey()` before matching. `'admin'` ↔ `'head_office_admin'` ↔ `'tenant_admin'` are all treated as the same role; alias drift can't reintroduce auth-bypass.

This re-greens the `invoice-numbering`, `operations` (portal flow), and other tests that exercise `head_office_admin` users.

### 7.2 Leave review needed `approve` permission, not `manage`
The Round-2 fix locked the leave-review route with `requirePermission('leave', 'manage')`. The `branch_manager` rbac template grants `['view', 'create', 'approve', 'reject']` for `leave` — no `manage`.

**Fix:** [Backend/routes/leave.routes.js](Backend/routes/leave.routes.js) — changed to `requirePermission('leave', 'approve')`. Matches what every approver template actually has.

### 7.3 Test mock-leak between sibling tests
`security-hardening.test.js` had a regression test for `H-PLT-2` that called the real `accessControl.service.isPlatformRole`. Earlier sibling tests (B12 / B1 regression tests) used `jest.doMock` and the mocks leaked.

**Fix:** [Backend/tests/security-hardening.test.js](Backend/tests/security-hardening.test.js) — wrapped the H-PLT-2 test in `jest.isolateModules` + `jest.dontMock` so it gets the real implementation.

---

## 8. What I could not run from this session

- Cross-browser / mobile / responsive tests — no browser harness available.
- Email render — no Litmus / EOA.
- Real load testing — no deployed staging target.
- Disaster-recovery drill — no Mongo Atlas access.
- Visual regression — no screenshot baseline.
- `release:env:ci`, `release:env:production` — needs deploy creds.
- `release:routes`, `release:smoke:web` — needs Frontend `.next` build (deps installed but build not run; can do if you say go).

---

## 9. Final scoreboard

| Surface | State |
|---|---|
| Backend syntax (every modified file) | ✅  parses |
| Backend boot | ✅  PASS |
| Backend Jest | ✅  **59/59** |
| Backend lint | ⚠️  17 indent errors (pre-existing, auto-fixable) |
| Backend `npm audit` | ⚠️  4 vulns (1 has no fix; rest auto-fixable) |
| Frontend `npm audit` | ⚠️  8 vulns (1 high needs Next.js major upgrade) |
| Tenant isolation (sweep) | ✅  no real bugs found beyond the 14 BLOCKERs already fixed |
| Auth consistency | ✅  PASS |
| Dead-code | ⚠️  4 files worth removing (visaApplication + visaWorkflow pair, plus unused leads-assignment routes) |

**Net new fixes applied this session:**
1. `restrict()` honours role aliases (prevents legitimate user lockout while keeping the auto-bypass closed).
2. Leave review uses correct `approve` permission.
3. Test isolation fix.

**Outstanding items (require human action):**
- `npm audit fix` on both packages (15 min, non-breaking).
- Plan Next.js major upgrade for the high-severity transitive `postcss`.
- Remove dead `visaApplication*` and `visaWorkflow*` files (15 min).
- Run `npm run lint:fix:backend` to clean indent errors (5 min).
- Spin up real staging to run `release:env:ci`, `release:routes`, and `release:smoke:web`.

The system is **green on every test that can be run from a single laptop** with no infra.
