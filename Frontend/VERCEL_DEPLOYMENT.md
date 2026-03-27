# Frontend Vercel Deployment

Deploy the `Frontend` directory as the Vercel project root.

## Project Settings

- Framework Preset: `Next.js`
- Root Directory: `Frontend`
- Node.js Version: `20.x`
- Install Command: `npm install --legacy-peer-deps`
- Build Command: `npm run build`
- Output Directory: leave blank

## Required Environment Variables

Set these in the Vercel project before deploying:

- `NEXT_PUBLIC_API_URL=https://your-backend-project.onrender.com/api`

Optional:

- `NEXT_PUBLIC_APP_NAME=Trust Education CRM`
- `REACT_APP_API_URL=https://your-backend-project.onrender.com/api`

`NEXT_PUBLIC_API_URL` is required for production. The frontend no longer falls back to a hardcoded hosted backend URL during production builds.

## Backend Pairing

Set these on the backend host so cookie auth and CORS stay aligned:

- `FRONTEND_URL=https://your-frontend-project.vercel.app`
- `FRONTEND_URLS=https://your-frontend-project.vercel.app,https://your-preview-project.vercel.app`

## Notes

- Browser requests use same-origin `/api` rewrites on Vercel and forward to `NEXT_PUBLIC_API_URL`.
- Socket.IO strips `/api` from `NEXT_PUBLIC_API_URL`.
- Do not expose backend-only secrets such as `JWT_SECRET` to Vercel.
- After deploy, verify `/login`, `/tenant/dashboard`, and `/platform/dashboard`.
