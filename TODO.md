# TypeScript & Syntax Error Fixes

## Plan Summary

Fix 3 specific errors with minimal changes:

1. Frontend/app/notifications/page.tsx - unknown state typing (add interfaces for Notification/ Meta)
2. Frontend/services/api.ts - implicit any params (add Params/Data types)
3. Backend/controllers/auth.controller.js - invalid chars near line 98 (clean stray \\n\\n)

## Steps

- [x] Step 1: Fix Backend/controllers/auth.controller.js syntax (remove extra newlines, added serialize stubs)
- [ ] Step 2: Add types to Frontend/services/api.ts
- [ ] Step 3: Add types to Frontend/app/notifications/page.tsx
- [ ] Step 4: Validate Backend JS syntax
- [ ] Step 5: Validate Frontend TS
- [ ] Step 6: Mark complete

**Current Progress: Step 3 complete, validating...**
