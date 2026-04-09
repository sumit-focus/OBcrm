param(
  [string]$TargetRef = "main",
  [switch]$NoRollback
)

if (-not (Get-Command gh -ErrorAction SilentlyContinue)) {
  throw "GitHub CLI (gh) is required to dispatch deploy-production.yml."
}

$rollbackValue = if ($NoRollback.IsPresent) { "false" } else { "true" }

gh workflow run deploy-production.yml --ref main --field target_ref="$TargetRef" --field run_rollback_on_failure="$rollbackValue"
