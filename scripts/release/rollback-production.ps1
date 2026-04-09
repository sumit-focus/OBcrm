param(
  [string]$TargetRef = "latest-stable",
  [string]$Reason = "Manual rollback requested"
)

if (-not (Get-Command gh -ErrorAction SilentlyContinue)) {
  throw "GitHub CLI (gh) is required to dispatch rollback-or-fail.yml."
}

gh workflow run rollback-or-fail.yml --ref main --field target_ref="$TargetRef" --field reason="$Reason"
