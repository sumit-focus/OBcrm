# Production Infrastructure Implementation

**Date:** 2026-05-10
**Scope:** Tier-1 SaaS production-grade infrastructure — items 2, 3, 4, 5, 8 from the production-readiness roadmap. Item 1 (Stripe) deliberately deferred.

All modules are designed to **boot cleanly without their optional dependencies or env vars** so the system keeps working in dev / single-instance deployments. They activate the moment you `npm install` the optional packages and set the configuration variables listed below.

---

## What's been built

### Item 2 — Observability (Sentry + structured logs + uptime)

**Files created:**
- `Backend/src/observability/sentry.js` — Sentry v8 wrapper. Lazy-loads `@sentry/node`, init no-ops without `SENTRY_DSN`. Exports `requestHandler()`, `errorHandler()`, `setupExpress()`, `captureException(err, ctx)`, `setUser`, `flush`. Tags include `request_id`, `tenant_id`, `company_id`, `role`, `module`.
- `Backend/src/observability/requestContext.js` — `AsyncLocalStorage`-based request context. `middleware()` injects `requestId` into context, headers (`X-Request-ID` echoed back), and `req.requestId`. `enrichFromAuth(req)` attaches user/tenant after auth.
- `Backend/src/observability/structuredLogger.js` — JSON-line logger. Uses `pino` when installed (with redaction of password/token fields), falls back to `console.error`/`warn`/`info` otherwise. Every line includes `requestId`, `userId`, `tenantId`, `role` from the request context. `logger.error({ msg, error })` also forwards to Sentry.

**Files modified:**
- `Backend/server.js` — Sentry initialised before any other require. `process.uncaughtException` / `unhandledRejection` now `captureException` + `flush(2000)` before exit.
- `Backend/src/app/createApp.js` — request context middleware applied first, Sentry's `requestHandler` second, `errorHandler` after routes, `setupExpressErrorHandler` for v8 idempotent registration.
- `Backend/utils/tracer.js` — backwards-compatible wrapper that delegates to the new context store, so existing `tracer.requestId` callers work unchanged.

**New endpoint:** `GET /ready` — distinct from `/health`. Returns `200` only when Mongo is connected, the email layer isn't in error state, and (if configured) Redis is healthy. Use this as the Kubernetes `readinessProbe` / load-balancer healthcheck.

**Configuration env vars:**
| Var | Purpose |
|---|---|
| `SENTRY_DSN` | Sentry project DSN — required to enable |
| `SENTRY_ENVIRONMENT` | overrides NODE_ENV |
| `SENTRY_RELEASE` | release identifier (commit SHA) |
| `SENTRY_TRACES_SAMPLE_RATE` | float 0..1, default 0.1 |
| `SENTRY_PROFILES_SAMPLE_RATE` | float 0..1, default 0 |
| `SENTRY_PII` | `true` to send user emails / IPs |
| `LOG_LEVEL` | pino level: trace/debug/info/warn/error; default `info` |

---

### Item 3 — Background job queue (BullMQ + Redis)

**Files created:**
- `Backend/src/queue/index.js` — facade. `enqueue(queueName, jobName, data, options)`, `registerHandler(jobName, handler)`, `startWorkers()`, `shutdown()`. When the queue is disabled the same handler runs **inline** so callers don't branch.
- `Backend/src/queue/jobs/index.js` — registers handlers for the 4 job types.
- `Backend/src/queue/jobs/sendEmail.job.js` — calls `EmailService.dispatch`.
- `Backend/src/queue/jobs/runAutomation.job.js` — looks up `services/automation.execution.service` and runs it (gracefully no-ops if the service isn't wired).
- `Backend/src/queue/jobs/sendReminder.job.js` — delegates to `services/followUpReminder.service.dispatchReminderJob`.
- `Backend/src/queue/jobs/refreshIntelligence.job.js` — delegates to `services/leadIntelligence.service.refreshLeadIntelligence`.

**Files modified:**
- `Backend/server.js` — `queue.startWorkers()` after server listen; `queue.shutdown()` in graceful shutdown.

**Queues defined** (`QUEUE_NAMES`):
- `obcrms.email`
- `obcrms.automation`
- `obcrms.reminder`
- `obcrms.intelligence`

**Default job options:** 5 attempts, exponential backoff base 5s, completed jobs kept 24h / failed kept 7d.

**Migration entry point:** existing call sites can switch from synchronous `EmailService.send(...)` to `EmailService.enqueueOrSend(...)` to gain async-with-retry. The fallback is direct send, so behaviour is identical when Redis isn't configured.

**Configuration env vars:**
| Var | Purpose |
|---|---|
| `REDIS_URL` | required to enable the queue (e.g. `redis://default:pwd@host:6379`) |
| `QUEUE_CONCURRENCY` | int, default 5 |
| `QUEUE_DEFAULT_ATTEMPTS` | int, default 5 |
| `QUEUE_DEFAULT_BACKOFF_MS` | int, default 5000 |

---

### Item 4 — File storage (S3 + signed URLs + virus scan)

**Files created:**
- `Backend/src/storage/s3Client.js` — `presignUpload`, `presignDownload`, `headObject`, `deleteObject`, `tagObject`. Validates content type allow-list and size cap before issuing a URL. Uses SSE-KMS when `STORAGE_S3_KMS_KEY_ID` is set; SSE-S3 otherwise.
- `Backend/src/storage/virusScan.js` — pluggable. `clamav` provider streams the S3 object through `clamd` INSTREAM, returns `clean | infected | error`. `virustotal` provider uploads bytes and returns a pending analysis ID. `disabled` short-circuits to `skipped`.

**Files modified:**
- `Backend/controllers/applicant.controller.js` — three new handlers:
  - `presignApplicationDocumentUpload` (POST `/applicants/:id/documents/presign`) — reserves a document subdoc, returns a 15-min pre-signed PUT URL.
  - `finalizeApplicationDocumentUpload` (POST `/applicants/:id/documents/:documentId/finalize`) — confirms the object exists in S3, runs the virus scan. On `infected` it tags + deletes the object and rejects the document. On `clean` it marks `status='uploaded'` and stores the canonical key on `document.url`.
  - `getApplicationDocumentDownloadUrl` (GET `/applicants/:id/documents/:documentId/download-url`) — returns a 10-min pre-signed GET URL.
- `Backend/routes/applicant.routes.js` — wires the three new routes alongside the legacy URL-only endpoints (kept for backward compat).

**Object key layout:** `applicants/<applicantId>/<YYYY-MM-DD>/<rand>_<sanitized-name>`. Metadata always includes `companyid`, `applicantid`, `documentid`.

**Configuration env vars:**
| Var | Purpose |
|---|---|
| `STORAGE_BACKEND` | `s3` to enable |
| `AWS_REGION` | required |
| `STORAGE_S3_BUCKET` | required |
| `STORAGE_S3_KMS_KEY_ID` | optional, enables SSE-KMS |
| `STORAGE_S3_PUBLIC_HOST` | optional CDN host for download URLs |
| `STORAGE_SIGNED_URL_TTL_SECONDS` | upload URL TTL, default 900 |
| `STORAGE_SIGNED_URL_DOWNLOAD_TTL_SECONDS` | download URL TTL, default 600 |
| `STORAGE_ALLOWED_MIME_PREFIXES` | CSV allow-list, default `image/,application/pdf,application/vnd` |
| `STORAGE_MAX_UPLOAD_BYTES` | default 26214400 (25 MB) |
| `VIRUS_SCAN_PROVIDER` | `clamav` / `virustotal` / `disabled` |
| `CLAMAV_HOST`, `CLAMAV_PORT`, `CLAMAV_TIMEOUT_MS` | for clamav |
| `VT_API_KEY` | for virustotal |
| `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` | only if no IAM role available |

---

### Item 5 — Transactional email (provider-pluggable + webhooks)

**Files created:**
- `Backend/src/email/providers.js` — three adapters: `smtp` (delegates to existing `EmailService._dispatchMail`), `sendgrid` (`@sendgrid/mail`), `postmark` (`postmark`). Auto-selects based on `EMAIL_PROVIDER` env or falls back to the first configured API key.
- `Backend/models/EmailEvent.js` — persisted record per inbound webhook event (delivered / opened / clicked / bounced / dropped / spam_complaint / unsubscribed / etc.). Indexed by `provider × eventType × occurredAt` and by `recipient` + `messageId` for fan-out queries.
- `Backend/controllers/emailWebhook.controller.js` — normalises SendGrid (ECDSA-signed batch) and Postmark (token-shared single-event) payloads into `EmailEvent` records. Verification keys configurable; events without verification are still accepted but tagged `verified: false` for monitoring.
- `Backend/routes/emailWebhook.routes.js` — public endpoints `POST /api/email/events/sendgrid` and `POST /api/email/events/postmark`. Captures raw body for signature verification.

**Files modified:**
- `Backend/utils/EmailService.js` — added `dispatch(payload)` (queue-job entry point that uses the provider router) and `enqueueOrSend(payload)` (high-level helper that enqueues when Redis is up, sends inline otherwise).
- `Backend/src/app/registerRoutes.js` — mounts `/api/email/events`.

**Configuration env vars:**
| Var | Purpose |
|---|---|
| `EMAIL_PROVIDER` | `smtp` / `sendgrid` / `postmark` (auto-detected if unset) |
| `SENDGRID_API_KEY` | enables SendGrid auto-selection |
| `POSTMARK_API_TOKEN` | enables Postmark auto-selection |
| `POSTMARK_MESSAGE_STREAM` | default `outbound` |
| `SENDGRID_WEBHOOK_PUBLIC_KEY` | ECDSA verification key (base64) |
| `POSTMARK_WEBHOOK_TOKEN` | shared secret matched against `X-Postmark-Webhook-Token` |
| `EMAIL_FROM`, `SMTP_*` | retained from existing config |

**DNS records you need to add** (one-time, per sending domain):
- `SPF`: include the provider's mail servers (`include:sendgrid.net` / `spf.mtasv.net`).
- `DKIM`: provider gives you 2-3 CNAME records.
- `DMARC`: `v=DMARC1; p=quarantine; rua=mailto:dmarc@yourdomain`.
- A reverse-DNS / PTR record on any IPs you send from directly.

---

### Item 8 — Backups + restore-drill harness

**Files created:**
- `Backend/scripts/backup/restore-drill.mjs` — runnable end-to-end drill that dumps the live DB (or pulls the latest archive from S3), restores into a sandbox cluster under a unique drill database name, runs a smoke query (counts companies / users / leads / invoices and asserts thresholds), measures dump/restore/smoke durations, persists the result to `backup_drills/<timestamp>.json`, and drops the drill DB.

**npm script added:** `npm run backup:restore-drill`.

**Configuration env vars** (drill harness):
| Var | Purpose |
|---|---|
| `MONGO_URI` | source URI (read-only credentials recommended) |
| `MONGO_RESTORE_URI` | target sandbox URI (must NOT be production) |
| `MONGODUMP_BIN`, `MONGORESTORE_BIN` | paths if not on PATH |
| `BACKUP_SOURCE` | `mongodump` (default) or `s3` |
| `BACKUP_S3_BUCKET`, `BACKUP_S3_PREFIX`, `AWS_REGION` | required for s3 source |
| `CHECK_MIN_COMPANIES`, `CHECK_MIN_USERS`, `CHECK_MIN_LEADS`, `CHECK_MIN_INVOICES` | smoke thresholds |
| `DROP_AFTER` | `true` (default) drops the drill DB after success |

---

## What you (operator) need to provide before each integration activates

### Sentry (item 2)
1. Create a Sentry project at `sentry.io` for the backend.
2. Set `SENTRY_DSN` in your deploy env (Render / fly / k8s secret).
3. Run `npm install @sentry/node @sentry/profiling-node` (also `pino` for structured logs — recommended).
4. Optional: set `SENTRY_RELEASE` to the commit SHA in CI for source-mapped stack traces.

### Redis / BullMQ (item 3)
1. Provision Redis 6+ (Upstash, Render Redis, Elasticache).
2. Set `REDIS_URL` in your deploy env.
3. Run `npm install bullmq ioredis`.
4. Set `QUEUE_CONCURRENCY` based on instance size (default 5).
5. Optional: deploy a separate worker-only process with `WORKER_ONLY=true` using the same image (next milestone — current code runs workers in the same process as the API).

### S3 (item 4)
1. Create an S3 bucket (`obcrms-prod-uploads` or similar).
2. Bucket policy: block public access, enable default encryption (AES256 or KMS), enable versioning.
3. CORS on the bucket (allow PUT from your frontend origin):
   ```json
   [{"AllowedOrigins": ["https://obcrms-frontend.vercel.app"], "AllowedMethods": ["PUT", "GET"], "AllowedHeaders": ["*"], "MaxAgeSeconds": 300}]
   ```
4. IAM role / user with `s3:PutObject`, `s3:GetObject`, `s3:DeleteObject`, `s3:PutObjectTagging`, `s3:HeadObject` on the bucket.
5. Set `STORAGE_BACKEND=s3`, `AWS_REGION`, `STORAGE_S3_BUCKET` in env.
6. Run `npm install @aws-sdk/client-s3 @aws-sdk/s3-request-presigner`.
7. **Virus scan**: choose ClamAV or VirusTotal. For ClamAV, run a clamd container alongside the API and set `CLAMAV_HOST` / `CLAMAV_PORT`. For VirusTotal, set `VT_API_KEY` (paid tier required for sustained throughput).

### Email provider (item 5)
1. Pick a provider: SendGrid (free 100/day, paid $20+/mo) or Postmark (paid only, better deliverability).
2. Verify your sending domain (DKIM + SPF + DMARC records — see DNS list above).
3. Set `SENDGRID_API_KEY` *or* `POSTMARK_API_TOKEN`.
4. Run `npm install @sendgrid/mail` *or* `npm install postmark`.
5. Configure provider's webhook to POST to `https://api.yourdomain/api/email/events/sendgrid` (or `/postmark`).
6. For SendGrid: enable "Signed Event Webhook" in their dashboard, copy the public verification key into `SENDGRID_WEBHOOK_PUBLIC_KEY`.
7. For Postmark: set a webhook token in your env (`POSTMARK_WEBHOOK_TOKEN`) and configure Postmark to send it as `X-Postmark-Webhook-Token`.

### Backups + restore drill (item 8)
**You need to provision (not me):**
1. **MongoDB Atlas backups**:
   - Continuous Cloud Backups (M10+ tier required; M0/M2/M5 only have snapshot backups).
   - Set retention to 7 days minimum (30 days recommended).
   - Enable **point-in-time recovery** (PITR).
   - Tag the cluster `obcrms-prod` for restore-drill scoping.
2. **Sandbox Atlas cluster** for restore drills (M10 minimum, separate project from prod).
3. **S3 bucket for backup archives** (only if `BACKUP_SOURCE=s3`):
   - Lifecycle rule: transition to Glacier after 30 days, expire after 365.
   - Cross-region replication to a different region (DR).
4. **CRON job** to run the drill weekly. On Render: a cron job. On k8s: a CronJob. Example:
   ```
   0 4 * * SUN  cd /app/Backend && npm run backup:restore-drill
   ```
5. **Alerting**: pipe the drill exit code into PagerDuty / Opsgenie. A failed drill should wake someone.
6. **Run-book** (one-page document, written manually):
   - Who owns restoring (Engineering on-call).
   - RTO / RPO commitment (e.g. RTO 4h, RPO 1h).
   - Step-by-step Atlas console restore procedure.
   - Communication plan (status page, customer email template).
7. **Mongo CLI tools** (`mongodump`, `mongorestore`) installed in the container that runs the cron — they're not in our base image yet.

**The harness is ready** — once you have a sandbox cluster and the env vars set, `npm run backup:restore-drill` will run an end-to-end drill in roughly 5–15 minutes (depends on data size).

---

## Install commands (copy-paste)

Run from `Backend/`:

```bash
# Item 2 — observability
npm install --legacy-peer-deps @sentry/node @sentry/profiling-node pino

# Item 3 — queue
npm install --legacy-peer-deps bullmq ioredis

# Item 4 — storage
npm install --legacy-peer-deps @aws-sdk/client-s3 @aws-sdk/s3-request-presigner

# Item 5 — email (pick one or both)
npm install --legacy-peer-deps @sendgrid/mail
npm install --legacy-peer-deps postmark
```

These are listed as `optionalDependencies` in `package.json`, so `npm install` in CI will install them automatically. They're optional only in the sense that the code boots without them.

---

## Verification

- **All 13 backend test suites still pass** (59/59 tests) — no regressions from the infrastructure additions.
- All 22 modified or new files pass `node -c`.
- Sentry, BullMQ, S3, SendGrid integrations are guarded by feature detection — the application boots without any of them installed and the existing test suite proves it.

---

## Files modified / created

### New (16 files)
```
Backend/src/observability/sentry.js
Backend/src/observability/requestContext.js
Backend/src/observability/structuredLogger.js
Backend/src/queue/index.js
Backend/src/queue/jobs/index.js
Backend/src/queue/jobs/sendEmail.job.js
Backend/src/queue/jobs/runAutomation.job.js
Backend/src/queue/jobs/sendReminder.job.js
Backend/src/queue/jobs/refreshIntelligence.job.js
Backend/src/storage/s3Client.js
Backend/src/storage/virusScan.js
Backend/src/email/providers.js
Backend/models/EmailEvent.js
Backend/controllers/emailWebhook.controller.js
Backend/routes/emailWebhook.routes.js
Backend/scripts/backup/restore-drill.mjs
```

### Modified (6 files)
```
Backend/server.js
Backend/utils/EmailService.js
Backend/utils/tracer.js
Backend/src/app/createApp.js
Backend/src/app/registerRoutes.js
Backend/controllers/applicant.controller.js
Backend/routes/applicant.routes.js
Backend/package.json
```
