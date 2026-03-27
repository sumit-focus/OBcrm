# Trust CRM/ERP Release Workflow

## Core Rule

main = production-stable only. Never push untested changes.

## Feature Workflow

1. `git checkout -b blackboxai/[feature-name]`
2. Implement + test locally (npm run lint && npx tsc --noEmit && npm run build)
3. git commit -m 'feat: ...' or 'fix: ...'
4. git push origin [branch]
5. Vercel auto-deploys preview. Test it.
6. If preview green + manual test pass, create PR to main.
7. Merge after review/CI pass.

## Pre-Merge Checklist

- [ ] lint clean
- [ ] TS noEmit
- [ ] npm run build succeeds
- [ ] Vercel preview 200 on key pages
- [ ] No console errors
- [ ] Backend API calls work

## Emergency

Direct main push only if critical security/hotfix + preview tested on feature branch first.
