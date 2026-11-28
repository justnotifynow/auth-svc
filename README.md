# Multi-tenant Notification SaaS Auth API

Pure backend TypeScript/Express module. No dashboard UI is included.

## Setup

1. Node.js 20+ and PostgreSQL 15+.
2. `cp .env.example .env` and replace every secret with a cryptographically random value.
3. Create the database, then `npm install`.
4. `npm run db:generate` and `npm run db:migrate`.
5. `npm run dev`.

## Flows and lifetimes

- Dashboard signup creates user, tenant and owner membership in one PostgreSQL transaction.
- Dashboard login returns a 15-minute access JWT and sets an HttpOnly refresh cookie.
- Refresh tokens are opaque random values stored as SHA-256 hashes. Rotation consumes the old token and inserts its child in a transaction. Reuse revokes its family.
- Refresh lifetime is configurable from 7–30 days (`REFRESH_TOKEN_TTL_DAYS`).
- Email verification token lifetime: 30 minutes. Password reset token lifetime: 20 minutes.
- Realtime tokens are environment-specific JWTs with `inbox:read`, max one hour, and `kid` header. Gateway can call `verifyRealtimeToken(token, "live" | "test")`.
- API keys are shown once. Only their SHA-256 secret hash is persisted.

## Endpoints

All routes are mounted under `/api/auth`:
- `POST /signup`, `/login`, `/logout`, `/logout-all`, `/refresh`
- `GET /me`
- `POST /verify-email`, `/forgot-password`, `/reset-password`, `/change-password`
- `POST /api-keys`, `DELETE /api-keys/:id`
- `POST /invites`, `/invites/accept`
- `POST /realtime/token` (API key auth + `events:read` scope)

Customer-server route:
- `POST /api/public/events/authorize` (example protected endpoint; requires `events:send`)

## Important integration work before production

This repository is a runnable foundation, not a drop-in finished SaaS security certification. Configure a real email delivery adapter for verification, reset and invitation tokens; implement the mail delivery/outbox and never return raw tokens in production. Implement CSRF token issuance (`csrf` cookie plus `X-CSRF-Token` header) in the dashboard bootstrap flow. The current in-memory rate store is per-process; replace it with Redis for multi-instance deployment. Add persistent per-API-key throttling to public event endpoints. Configure real-time JWT key rotation by retaining a `kid -> verification key` keyring; this starter emits the configured `REALTIME_KID` and supports environment separation, but uses one active key per environment. Add session-row validation and logout/session revocation checks to access-token middleware for immediate revocation. Add tenant-scoped repository methods/RLS for every product data table.

## Tradeoffs

- Short-lived JWTs are used for stateless access authentication; opaque refresh tokens are stored server-side for rotation and replay detection.
- Shared-schema tenancy is selected for operational simplicity. Tenant IDs must be part of every tenant-owned query; use PostgreSQL RLS as defense in depth.

## Security notes

- Do not log request bodies, bearer tokens, cookies, API keys, passwords or token values.
- Use HTTPS in production and set `COOKIE_SECURE=true`.
- CORS is an allowlist, not an authentication mechanism.
- The sample refresh endpoint requires a double-submit CSRF cookie/header; issue the CSRF cookie securely in the frontend bootstrap flow.
- Keep JWT/API key secrets in a secret manager and rotate them.
