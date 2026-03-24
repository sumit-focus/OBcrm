#!/bin/bash

echo "🏗️ Starting Frontend Architecture Migration..."

# 1. Create the new directory structure
mkdir -p components/layout components/ui components/auth hooks context

# 2. Move Layout & Shell Components
echo "📦 Moving layout components..."
mv Header.tsx Sidebar.tsx SuperAdminSidebar.tsx TenantAdminSidebar.tsx StaffLayout.tsx TenantAdminLayout.tsx SuperAdminLayout.tsx components/layout/ 2>/dev/null || true
mv components/dashboard/DashboardShell.tsx components/layout/ 2>/dev/null || true
mv components/admin/super-admin-shell.tsx components/layout/ 2>/dev/null || true
rmdir components/dashboard components/admin 2>/dev/null || true

# 3. Move UI Primitives
echo "🧩 Moving UI components..."
mv DataTable.tsx TableSkeleton.tsx StatusBadge.tsx SectionHeader.tsx KpiCard.tsx EmptyState.tsx components/ui/ 2>/dev/null || true
mv components/MultiSelectFilter.tsx components/DateRangePicker.tsx components/ui/ 2>/dev/null || true

# 4. Move Auth & Security Components
echo "🔐 Moving auth components..."
mv RoleGuard.tsx components/auth/ 2>/dev/null || true
mv components/ui/AccessDenied.tsx components/auth/ 2>/dev/null || true

# 5. Move Hooks
echo "🪝 Moving hooks..."
mv useModal.ts usePagination.ts useDebounce.ts hooks/ 2>/dev/null || true
mv app/admin/useFetch.ts hooks/ 2>/dev/null || true

# 6. Move Contexts
echo "🌐 Moving contexts..."
mv ThemeContext.tsx EntitlementContext.tsx context/ 2>/dev/null || true
mv app/AuthContext.tsx context/ 2>/dev/null || true

# 7. Update Import Paths across the project
echo "🔄 Updating import references across all files..."

# Helper function for cross-platform compatibility (macOS/Linux)
update_import() {
    if sed --version >/dev/null 2>&1; then
        # GNU sed (Linux/Windows WSL)
        find . -type f \( -name "*.ts" -o -name "*.tsx" \) ! -path "*/node_modules/*" ! -path "*/.next/*" -exec sed -i "s|$1|$2|g" {} +
    else
        # BSD sed (macOS)
        find . -type f \( -name "*.ts" -o -name "*.tsx" \) ! -path "*/node_modules/*" ! -path "*/.next/*" -exec sed -i "" "s|$1|$2|g" {} +
    fi
}

# Execute import replacements
update_import "@/Header" "@/components/layout/Header"
update_import "@/Sidebar" "@/components/layout/Sidebar"
update_import "@/SuperAdminSidebar" "@/components/layout/SuperAdminSidebar"
update_import "@/TenantAdminSidebar" "@/components/layout/TenantAdminSidebar"
update_import "@/StaffLayout" "@/components/layout/StaffLayout"
update_import "@/TenantAdminLayout" "@/components/layout/TenantAdminLayout"
update_import "@/SuperAdminLayout" "@/components/layout/SuperAdminLayout"
update_import "@/components/dashboard/DashboardShell" "@/components/layout/DashboardShell"
update_import "@/components/admin/super-admin-shell" "@/components/layout/super-admin-shell"

update_import "@/DataTable" "@/components/ui/DataTable"
update_import "@/TableSkeleton" "@/components/ui/TableSkeleton"
update_import "@/StatusBadge" "@/components/ui/StatusBadge"
update_import "@/SectionHeader" "@/components/ui/SectionHeader"
update_import "@/KpiCard" "@/components/ui/KpiCard"
update_import "@/EmptyState" "@/components/ui/EmptyState"
update_import "@/components/MultiSelectFilter" "@/components/ui/MultiSelectFilter"
update_import "@/components/DateRangePicker" "@/components/ui/DateRangePicker"

update_import "@/RoleGuard" "@/components/auth/RoleGuard"
update_import "@/components/ui/AccessDenied" "@/components/auth/AccessDenied"

update_import "@/useModal" "@/hooks/useModal"
update_import "@/usePagination" "@/hooks/usePagination"
update_import "@/useDebounce" "@/hooks/useDebounce"
update_import "@/app/admin/useFetch" "@/hooks/useFetch"

update_import "@/ThemeContext" "@/context/ThemeContext"
update_import "@/EntitlementContext" "@/context/EntitlementContext"
update_import "@/app/AuthContext" "@/context/AuthContext"

echo "✅ Migration complete! Please run 'npm run build' to verify."