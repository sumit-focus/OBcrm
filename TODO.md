# Trust Education CRM/ERP Refactor TODO

## Approved Plan Summary

- **Phase 1**: Structural audit ✅ Complete
- **Phase 2**: Clean architecture plan ✅ Approved
- **Phase 3**: Safe refactor stages (below)

## Phase 3: Staged Refactor Checklist (Breakdown)

### Stage 1: Cleanup & Prep (Safe, no logic changes)

- [ ] Delete duplicate files (student.controller.example.js, lead.controller.refactored.js)
- [✅] Remove console.logs from auth.controller.js
- [ ] Fix any casing mismatches (leadRoutes.js → lead.routes.js if needed)
- **Risk**: None | **Rollback**: Git revert | **Test**: Server starts

### Stage 2: Extract Auth Module (High impact, test heavily)

- [ ] Create Backend/src/modules/auth/service.js (extract business logic)
- [ ] Thin Backend/controllers/auth.controller.js
- [ ] Update routes/auth.routes.js imports
- **Risk**: Login/register break | **Rollback**: Restore controller | **Test**: Login/register endpoints

### Stage 3: Extract Student Module

- [ ] Create Backend/src/modules/students/service.js
- [ ] Thin Backend/controllers/student.controller.js
- **Risk**: Student CRUD | **Rollback**: Restore | **Test**: GET/POST /students

### Stage 4: General Controller Thinning (Batch 5 files)

- leads, visaApplication, commission
- **Risk**: Low per file | **Test**: Endpoints + npm test

### Stage 5: Frontend Polish

- Centralize API services
- Fix duplicate components (Sidebar.tsx variants)
- **Risk**: UI breaks | **Test**: npm run build/dev

### Stage 6: Validation & Deploy Prep

- [ ] Run all package scripts
- [ ] Lint/format
- [ ] docker-compose up (smoke test)
- [ ] Git commit as feature branch

## Progress Tracking

Update this file after each completed step.

**Current Status**: Ready for Stage 1\*\*
