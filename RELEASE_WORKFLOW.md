# Trust CRM/ERP Release Workflow

The authoritative production release design now lives in `PRODUCTION_CONTROL_SYSTEM.md`.

Short version:

1. Work on `feature/*` or `fix/*`.
2. Promote candidates through `release/*`.
3. Use `release/staging` for persistent backend preview proof.
4. Merge to `main` only after required checks pass.
5. Let `deploy-production.yml` verify health + smoke before the release is considered healthy.
6. If production verification fails, `rollback-or-fail.yml` restores the latest stable `prod-*` tag.
