# Restore Trust Branding to Tenant Dashboard - blackboxai/restore-trust-branding-tenant-dashboard

## Confirmed Active Route & Shell (PHASE 0 Complete)

- **Post-login redirect**: `getDefaultWorkspacePath(user)` in `app/login/page.tsx` → `/tenant/dashboard`
- **Active route**: `app/tenant/dashboard/page.tsx` → `AppShell` → `TenantAdminDashboard`
- **Active shell**: `app/tenant/layout.tsx` → `TenantAdminLayout` (`components/layouts/TenantAdminLayout.tsx`)
- **Branding source**: `ThemeContext.tsx` (from `user.company`) → `BrandingContext` hook

## Files to Edit (PHASE 2)

1. `Frontend/components/layouts/TenantAdminLayout.tsx`
   - Add `useBranding()` hook
   - Dynamic tenant name/logo/colors in sidebar/topbar
   - Trust logo fallback + tenant branding
2. `Frontend/components/app/app-shell.tsx` (if exists, inspect first)
3. `Frontend/components/tenant/dashboard/TenantAdminDashboard.tsx`
   - Header: \"Trust [Tenant Name] Command Center\"

## Preserved

- Login/auth flow unchanged
- Role-based routing intact
- Responsive layout preserved
- Tenant isolation via providers

## Test Checklist (PHASE 5)

- [ ] Login as tenant user
- [ ] Lands on `/tenant/dashboard`
- [ ] Trust logo visible in sidebar
- [ ] Tenant name visible
- [ ] Colors applied
- [ ] Navigation responsive
- [ ] Data loads correctly
- [ ] No console errors

## Updated Analysis (Shell Confirmed)

- **AppShell**: `components/app/tenant-app-shell-core.tsx` - ACTIVE shell with dynamic `useBranding()`, `brandName`, `brandLogo`, colors
- **Already branded**: Shows tenant logo/name/colors + fallback logic
- **Trust visible**: DEFAULT_BRANDING.companyName = 'Trust Education CRM'

## Minimal Updates Needed

1. Ensure Trust logo always visible (add static Trust logo fallback)
2. Prefix header with \"Trust\" if brandName not starting with it
3. Update TenantAdminDashboard header: \"Trust Tenant Command Center\"

## Files to Edit

1. `Frontend/components/app/tenant-app-shell-core.tsx` - Add Trust logo
2. `Frontend/components/tenant/dashboard/TenantAdminDashboard.tsx` - Header text

✅ Shell confirmed & already branded. Implementing enhancements...

**Implemented**:

- ✅ tenant-app-shell-core.tsx: Trust logo + \"Powered by Trust\" + \"Trust Tenant Console\"
- ✅ TenantAdminDashboard.tsx: \"Trust Tenant Command Center\" header

**Test Ready**:

- Trust logo fallback: /icon.svg (verify exists)
- Texts: \"Trust Tenant Console\", \"Powered by Trust\", \"Trust Tenant Command Center\"
- Colors/dynamic: Via ThemeContext → user.company

**Next**: Confirm icon.svg exists, test locally, complete if branding visible.
