# Task Completion Plan & Progress Tracking

## Approved Plan Summary

**Information Gathered:**

- Frontend/app/admin/overview/page.tsx: Infinite re-render risk due to useEffect deps [loadDashboard] where loadDashboard not memoized, closes over setStats/stats creating stale closure. Bad catch typing. Stale fallback setStats(response.data?.data || stats).
- Frontend/app/counselor/dashboard/page.tsx: Hardcoded setOverdueItems(3); needs dynamic calculation from followUps + tasks overdue count.
- VALIDATE_BACKEND.ps1: Hardcoded demo creds, duplicate FAILURE ACTIONS section.
- Superadmin routes exist locally (app/superadmin/page.tsx redirects to dashboard, dashboard/page.tsx has UI). Recent git commits fix production routing/superadmin. Next.js 14 App Router. Likely prod 404 due to deployment branch/Vercel project mismatch or build issue.
- Current branch: release/production-launch (latest commit 3c5339d fixes platform dashboard).
- superAdminAPI defined in Frontend/services/api.ts.
- Vercel config in Frontend/vercel.json (Next.js framework).

**Plan:**

1. Create feature branch `blackboxai/fix-issues-overview-counselor-validation-superadmin`.
2. Fix admin/overview: useCallback on loadDashboard([]), useEffect deps [], initialStats const, proper catch(error: unknown) with type guard, safe setStats.
3. Fix counselor/dashboard: compute overdueItems = overdueFollowUps.length + overdueTasks.length after set data.
4. Fix VALIDATE_BACKEND.ps1: param([string]$Email, [string]$Password), use params or env vars, remove dupe FAILURE block.
5. Verify local build includes superadmin routes, lint/build clean.
6. Commit/push to feature branch, setup Vercel preview deployment if needed.
7. Test live preview routes, fix any build/deploy errors.
8. Confirm no regressions, merge to main if safe per workflow.

**Dependent Files:**

- None additional; fixes isolated to listed files. superAdminAPI endpoints assumed backend-ready.

**Follow-up Steps:**

1. cd Frontend && npm run lint && npm run build (verify clean).
2. Deploy preview branch to Vercel.
3. Test routes: /login, /platform/dashboard, /tenant/dashboard, /superadmin, /superadmin/dashboard.
4. Run updated VALIDATE_BACKEND.ps1 with params.
5. Update TODO.md after each step.

**Progress:** 4/8 complete

- [x] 1. Feature branch created `blackboxai/fix-issues-overview-counselor-validation-superadmin`
- [x] 2. Fixed admin/overview/page.tsx (memoized loadDashboard, proper typing, no stale closure)
- [x] 3. Fixed counselor/dashboard/page.tsx (dynamic overdueItems calculation)
- [x] 4. Fixed VALIDATE_BACKEND.ps1 (parameterized creds, removed duplicate block)
- [ ] 5. Local build verified (Next.js build ongoing)
- [ ] 6. Pushed to GitHub, preview deployed
- [ ] 7. Live route tests (need prod/preview URLs and user verification)
- [ ] 8. Merge to main after tests pass

## Next Step

Wait for local `next build` result, test routes on preview deployment, verify superadmin not 404.
