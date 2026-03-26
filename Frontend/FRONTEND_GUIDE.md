# Frontend Setup & Running Guide

## Overview

The frontend is a Next.js 14 workspace for:

- Platform Owner control plane
- Tenant CRM dashboards
- Leads, follow-ups, students, applicants, billing visibility, and operations workflows

## Prerequisites

- Node.js `20.x`
- npm
- Backend API running locally or on a deployed host

## Local Development

```bash
cd Frontend
npm install --legacy-peer-deps
```

Create `.env.local` with:

```bash
NEXT_PUBLIC_API_URL=http://localhost:5000/api
NEXT_PUBLIC_APP_NAME=Trust Education CRM
```

Start the app:

```bash
npm run dev
```

The frontend runs at `http://localhost:3000`.

## Backend Pairing

For local full-stack work:

```bash
cd Backend
npm install --legacy-peer-deps
npm start
```

The backend should listen on `http://localhost:5000`.

## Authentication Notes

- Login is API-backed and session-aware.
- Browser requests use same-origin `/api` rewrites and send credentials.
- The frontend expects a working `/api/auth/login`, `/api/auth/me`, and `/api/auth/logout` flow from the backend.

## Production Configuration

Required frontend env:

```bash
NEXT_PUBLIC_API_URL=https://your-backend-project.onrender.com/api
```

Optional:

```bash
REACT_APP_API_URL=https://your-backend-project.onrender.com/api
NEXT_PUBLIC_APP_NAME=Trust Education CRM
```

Required backend pairing for production:

```bash
FRONTEND_URL=https://your-frontend-project.vercel.app
FRONTEND_URLS=https://your-frontend-project.vercel.app,https://your-preview-project.vercel.app
```

## Quality Checks

From `Frontend`:

```bash
npm run lint
npx tsc --noEmit
npm run build
```

Optional smoke check against a live backend:

```bash
$env:QA_API_URL='https://your-backend-project.onrender.com/api'
$env:QA_EMAIL='owner@trusteducation.com'
$env:QA_PASSWORD='replace-with-a-real-password'
npm run qa:smoke
```

## Core Route Areas

- `/login`
- `/tenant/dashboard`
- `/tenant/leads`
- `/tenant/follow-ups`
- `/tenant/students`
- `/platform/dashboard`
- `/platform/tenants`
- `/platform/onboarding`

## Troubleshooting

### API requests fail

- Confirm `NEXT_PUBLIC_API_URL` points to the real backend.
- Confirm the backend allows the frontend origin in `FRONTEND_URL` or `FRONTEND_URLS`.
- Confirm the backend is reachable at `/health`.

### Session does not persist

- Confirm the backend auth endpoints are reachable.
- Confirm browser cookies are not blocked for the deployed domain.
- Confirm the frontend and backend origins are configured consistently.

### Build passes locally but deployment fails

- Confirm Node.js `20.x` is used on the deployment platform.
- Confirm `NEXT_PUBLIC_API_URL` is set in Vercel before the build starts.
- Confirm the backend deployment has `MONGO_URI`, `JWT_SECRET`, and frontend-origin env vars.

## Related Docs

- [VERCEL_DEPLOYMENT.md](./VERCEL_DEPLOYMENT.md)
- [QA_VALIDATION.md](./QA_VALIDATION.md)
- [DESIGN_SYSTEM.md](./DESIGN_SYSTEM.md)
