# Tracleads Backend

Multi-tenant CRM and sales platform API (Scaletru). Node.js, Express 5, MongoDB (Mongoose), Socket.IO. No Redis.

## Quick start

```bash
npm install
cp .env.example .env        # then fill in the secrets (see the comments in the file)
npm run dev                 # http://localhost:5000/api/health
```

Requires Node 18+ and a running MongoDB. Create the platform Super Admin once:

```bash
SUPERADMIN_EMAIL=you@example.com SUPERADMIN_PASSWORD='a-long-password' npm run seed:superadmin
```

On Windows PowerShell set the variables with `$env:SUPERADMIN_EMAIL="..."; $env:SUPERADMIN_PASSWORD="..."` before running the command.

## Scripts

| Command | Purpose |
|---|---|
| `npm run dev` | Start with auto-reload |
| `npm start` | Start (production) |
| `npm test` | Integration tests against a real MongoDB (drops `tracleads_test`) |
| `npm run seed:superadmin` | Create the platform Super Admin |

## Structure

```
src/
  config/        env validation, Mongo, Sentry
  constants/     roles, permissions, CRM enums
  models/        Mongoose schemas
  repositories/  tenant-scoped data access (workspaceId injected on every query)
  services/      auth, sessions, tokens, email, login risk, audit, security events
  middleware/    auth, permissions, subscription gate, validation, rate limits, errors
  controllers/   request handlers (generic CRUD factory + feature controllers)
  routes/        Express routers
  sync/          platform-agnostic sync engine + adapters (Shopify)
  public/        embeddable snippet
  realtime.js    Socket.IO (workspace-scoped rooms)
```

## Core design

- **Tenancy:** shared collections, `workspaceId` on every document. Repositories require a workspace and force it into every query, strip `workspaceId` from updates, and validate referenced ids against the same workspace. Raw model access is limited to login, public ingest, webhooks and the platform admin API.
- **Auth:** 15-minute JWT access token plus rotating refresh token. Sessions live in MongoDB with idle and absolute expiry, a cap of 5 concurrent sessions, and instant revocation (logout, logout-all, password change or reset, role change, disabling a member, suspending a workspace). Reusing an old refresh token destroys the session.
- **Login protection:** progressive lockout (1, 2, 4 ... 60 minutes) after repeated failures, a timing-safe response for unknown emails, rate limiting on auth routes.
- **Risk signals:** a login from a new device, a new network (/24), or an odd UTC hour is logged as a `login_flagged` security event, and device or network changes also trigger an email. Logins are never blocked; step-up verification is not built.
- **Roles:** `super_admin`, `admin` (owner), `manager`, `sales_agent`, `support_staff`, `viewer`. The permission map is in `src/constants/permissions.js`.
- **Subscription gate:** an expired trial or a canceled workspace becomes read-only (HTTP 402 on writes). Suspended workspaces are locked out.
- **Audit log:** deletions, team changes, settings, API key regeneration and revocation, and integration changes.

## API overview

All routes are under `/api`. Responses are `{ data, meta? }`; errors are `{ error: { code, message, details? } }`.

| Area | Routes |
|---|---|
| Health | `GET /health` |
| Auth | `POST /auth/register, login, refresh, logout, logout-all, verify-email, resend-verification, forgot-password, reset-password, change-password, accept-invite`; `GET /auth/me` |
| CRM | `/leads`, `/contacts`, `/companies`, `/deals`, `/tasks`: list (`?page&limit&sort&q`, per-resource filters, `assignedTo=me`), get, create, patch, delete. `POST /leads/:id/convert` |
| Calendar | `GET /calendar?from=&to=` (tasks with a due date, max 62 days) |
| Reports | `GET /reports/summary?from=&to=`; `GET /reports/export/{leads,contacts,companies,deals}` (streamed CSV) |
| Team | `GET /team`, `GET/POST /team/invites`, `DELETE /team/invites/:id`, `PATCH /team/members/:id` |
| Settings | `GET/PATCH /settings`, `POST /settings/ingest/regenerate`, `DELETE /settings/ingest`, `GET /audit-logs` |
| Integrations | `GET/POST /integrations`, `DELETE /integrations/:id` |
| Platform admin | `GET /admin/security-events`, `GET /admin/security-summary`, `GET /admin/workspaces`, `PATCH /admin/workspaces/:id` |
| Public | `POST /ingest/leads` (signed), `POST /ingest/form` (browser), `GET /ingest/snippet.js`, `POST /webhooks/:platform/:integrationId` |

## Lead capture

Create credentials in Settings (`POST /settings/ingest/regenerate`). The secret is shown once and stored encrypted.

**Server to server** (signed): sign `"<unix timestamp>.<raw body>"` with HMAC-SHA256 (hex) using the secret.

```js
const body = JSON.stringify({ name: 'Ada', email: 'ada@example.com', message: 'Hi' });
const ts = Math.floor(Date.now() / 1000);
const signature = require('crypto').createHmac('sha256', SECRET).update(`${ts}.${body}`).digest('hex');
await fetch(`${API}/api/ingest/leads`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', 'X-Tracleads-Key': KEY, 'X-Tracleads-Timestamp': String(ts), 'X-Tracleads-Signature': signature },
  body,
});
```

Requests older or newer than 5 minutes are rejected. Failed signatures are recorded as security events.

**Browser forms** (no secret in the page): add the customer's site to `allowedOrigins` in settings, then:

```html
<script src="https://YOUR-API/api/ingest/snippet.js" data-key="tlk_..." defer></script>
<form data-tracleads>
  <input name="name"><input name="email"><textarea name="message"></textarea>
  <input name="_hp" style="display:none" tabindex="-1" autocomplete="off"> <!-- honeypot -->
  <button>Send</button>
</form>
```

The form fires `tracleads:success` or `tracleads:error` events. This path is protected by the Origin allow-list, a per-IP rate limit and the honeypot; the Origin header can be forged outside a browser, so treat it as spam-resistant, not authenticated.

## Shopify

1. `POST /integrations` with `{ "platform": "shopify", "secret": "<your Shopify app/webhook signing secret>" }`; the response contains `webhookUrl`.
2. In Shopify, subscribe that URL to `customers/create`, `customers/update` and `orders/paid`.

Customers become contacts and paid orders become won deals, upserted by external id, so retries are harmless. To add a platform, write one adapter (`getTopic`, `verify`, `parse`) in `src/sync/adapters/` and register it in `index.js`.

## Real-time

Connect with `io(API_URL, { auth: { token: accessToken } })`. Each socket joins its own workspace room only. Events: `lead|contact|company|deal|task` `.created` / `.updated` / `.deleted`, plus `contact.synced` and `deal.synced` from platform sync. Revoking a session disconnects its sockets.

## Testing

```bash
TEST_MONGODB_URI=mongodb://127.0.0.1:27017/tracleads_test npm test
```

The suite refuses to run unless the database name contains "test". Run it against a real MongoDB. `TEST_DB_COMPAT=1` exists only for MongoDB stand-ins such as FerretDB that lack partial/TTL indexes, projections on `findOneAndUpdate`, and some aggregation operators; it skips what they cannot run, so it is not a substitute for a real run.

## Deployment checklist

- Set strong `JWT_ACCESS_SECRET` and `ENCRYPTION_KEY`; never commit `.env`. Back up `ENCRYPTION_KEY`: losing it makes stored API secrets unreadable.
- Set `TRUST_PROXY=1` behind Nginx, Cloudflare or a managed host, and set `CORS_ORIGINS`, `APP_URL`, `API_URL`.
- Set `POSTMARK_TOKEN` and `EMAIL_FROM` (a verified sender) or no email is sent.
- Point UptimeRobot at `GET /api/health`; set `SENTRY_DSN` for error tracking.
- Schedule database backups (Atlas backups, or `mongodump` on a cron).
- Docker: `docker build -t tracleads-backend .` then run with the environment variables above.

## Known limits

- **Single instance.** Rate limits and the subscription cache are in memory; Socket.IO has no adapter. Scaling out needs Redis (rate limiter, Socket.IO adapter) at that point.
- **No billing integration.** Subscription state is changed by the Super Admin (`PATCH /admin/workspaces/:id`).
- **Email verification is tracked but does not block login.**
- **Risk signals detect and alert only;** no step-up verification yet.
- Only a Shopify adapter exists.
