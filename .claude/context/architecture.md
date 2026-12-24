How the rewrite works: request flow, storage, auth, background work, integrations, configuration and the invariants a change must not break. Read it before touching the backend, the submission path, auth or deployment.

# Architecture

## Shape

- `src/api` — Rust (axum + sqlx/SQLite) binary `feedback-inbox`. Serves the JSON API under `/api`, the public form endpoints under `/f`, OAuth / discovery / MCP routes from access-kit, and (standalone mode) the built SPA from `FI_STATIC_DIR`.
- `src/web` — Vite + React 19 + react-router + Tailwind v4 SPA. In development Vite proxies `/api` and `/f` to the backend and must preserve `Host`.
- `crates/access-kit` — reusable access core (provider binding, API keys, OAuth Authorization Code + PKCE, MCP, usage audit, registration policy). The host owns users, sessions and resource authorization. Read `crates/access-kit/INTERFACES.md` before changing the adapter in `src/api/src/access.rs` / `access_registry.rs`.
- `crates/ai-kit` — provider transport only (OpenAI, Anthropic, Ollama structured completion). No tables, prompts, permissions or scheduling live there.
- Deployment: Docker Compose runs nginx (static files + reverse proxy, the only published port) and the internal API. The Dockerfile also keeps a `standalone` target. See `docs/nginx-deployment.md`.

## Request flow

- Visitor → `GET /f/{key}` renders the published form server-side (`forms/render.rs`, no JavaScript); `POST /f/{key}` accepts form-encoded or JSON bodies (`routes/submit.rs`, `intake.rs`, `forms/validation.rs`). Checks include the per-IP rate limit, site lookup by key, origin policy, honeypot (`_gotcha`), form version and field validation, optional idempotency (`_submission_id`) and signed member identity (`_identity_token`). The message is stored, then notification work is queued.
- Staff → SPA → `/api/*` with the `fi_session` cookie. Write requests must be same-origin (checked against `Origin`; requests without `Origin`, such as CLI tools, pass).
- Tools → API keys / OAuth tokens / MCP through access-kit, scope `feedback:read`, limited to the sites the account can already see.

## Storage

SQLite, migrations in `src/api/migrations` embedded with `sqlx::migrate!` and applied in order at start-up (0001 init, 0002–0004 access and registration, 0005 forms, 0006 AI workflow). Access-kit migrations are byte-identical copies of the crate's own files; do not edit them independently.

Main tables: `users`, `sessions`, `sites`, `site_members`, `feedback`, `notes` (kind `note` or `status`), `deliveries` (channel `email` or `webhook`), `form_versions`, `form_drafts`, `submission_receipts`, `identity_keys`, `workflow_jobs`, `workflow_audit`, `ai_*`, `reply_drafts`, `outbound_replies`, `auto_*`, `access_*`.

Message status values: `new`, `in_progress`, `done`, `spam`. Roles: `admin`, `member`.

## Auth and access model

- First visit on an empty database creates the administrator; the insert is atomic so concurrent setup requests yield exactly one account.
- Passwords: 8–200 characters everywhere, counted as characters (setup, settings, admin-created accounts and self-registration); hashed with Argon2. Sessions: HttpOnly, SameSite=Lax cookie; only a hash of the token is stored. `Secure` follows the public URL scheme unless `FI_COOKIE_SECURE` forces it.
- Password checks (sign-in, and the current password when changing it) go through access-kit's `LoginGuard`: 5 failures per client address and account and 30 per client address, each per five minutes, counted before hashing. There is deliberately no account-only limit, which would let anyone lock an account out.
- The visitor address comes from `Config::clients` (`access_kit::ClientResolver`, `ACCESS_TRUSTED_PROXIES`) everywhere: the login guard, access-kit's limits, the form rate limit (IPv6 by /64) and `feedback.ip`.
- Members only see sites they are a member of; administrators see everything and manage users, sites, providers and registration policy.
- Registration is closed by default; pending or rejected accounts cannot use the workspace, API or MCP.

## Background work

One worker task (`jobs.rs`, started from `main.rs`) claims rows from `workflow_jobs` under a lease, heartbeats while running, and picks up again after a restart. Job kinds: `notify_email` and `notify_webhook` (`notify.rs`), `analysis` (`ai/analysis.rs`) and `reply` (`ai/replies.rs`, customer replies). A submission stores the message and enqueues its notification jobs in the same transaction. AI concurrency is bounded by `FI_AI_CONCURRENCY`.

## External integrations (all optional)

- SMTP for notification mail and customer replies.
- Per-site webhooks; Slack and Discord URLs get their native payloads, others receive the full JSON.
- AI providers through ai-kit; provider keys are stored encrypted with `FI_AI_SECRET_KEY`. Claude calls use `effort: low` (not sent to Haiku 4.5 and Sonnet 4.5, which reject it); thinking counts against the output limit (default 4,000 tokens per call).
- GitHub / Google as sign-in providers through access-kit.

## Configuration (names only)

`FI_BIND`, `FI_DATA_DIR`, `FI_DATABASE_PATH`, `FI_STATIC_DIR`, `FI_PORT` (Compose only), `FI_PUBLIC_URL`, `ACCESS_PUBLIC_URL`, `FI_COOKIE_SECURE`, `ACCESS_TRUSTED_PROXIES`, `FI_RATE_LIMIT`, `FI_SMTP_HOST`, `FI_SMTP_PORT`, `FI_SMTP_USERNAME`, `FI_SMTP_PASSWORD`, `FI_SMTP_FROM`, `FI_SMTP_TLS`, `FI_AI_SECRET_KEY`, `FI_AI_NEW_SECRET_KEY` (key rotation only), `FI_AI_ALLOWED_OLLAMA_ORIGINS`, `FI_AI_CONCURRENCY`, `FI_AI_AUTO_SEND_ENABLED`, `FI_DEMO_PASSWORD`, `ACCESS_DYNAMIC_CLIENT_REGISTRATION`, `ACCESS_GITHUB_CLIENT_ID`, `ACCESS_GITHUB_CLIENT_SECRET`, `ACCESS_GOOGLE_CLIENT_ID`, `ACCESS_GOOGLE_CLIENT_SECRET`. Meanings and defaults are in the README configuration table; keep that table and `.env.example` in step with `src/api/src/config.rs`.

CLI subcommands: `demo` (seed an empty database with synthetic data), `reset-password <username>`, `rotate-ai-encryption-key`.

## Invariants

- `ACCESS_PUBLIC_URL` and `FI_PUBLIC_URL` must share an origin, and the browser must use exactly that origin; forwarded headers are not trusted to derive it.
- Every message keeps the form version it was submitted with; published versions are immutable.
- Generating an AI suggestion, applying it, saving a reply version and sending it are four separate actions. Sending requires approval of an exact saved version and recipient.
- Automatic replies only use approved fixed templates and need the deployment switch, site switch, SMTP, a verified recipient, reply consent, exactly one matching rule and quota. Model free text is never sent automatically.
- An SMTP send with an unknown outcome is not retried automatically; it waits for manual reconciliation.
- Duplicate submissions or approvals must not create duplicate accepted work.
- CSV export guards against spreadsheet formula injection and follows the same filters and order as the inbox.
- Losing or replacing `FI_AI_SECRET_KEY` outside the documented rotation makes stored provider keys undecryptable; ordinary intake keeps working.
- Logs must not contain payloads, tokens, cookies or provider responses; tracing targets beginning with `rmcp` are filtered.
