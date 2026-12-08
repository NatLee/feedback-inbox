What the original project was and how it maps to this rewrite. Read it before changing the public submission contract, notification behaviour or the site/owner model, or when someone asks "did the old system do X?".

# Legacy origin

Feedback Inbox is a from-scratch rewrite of an internal contact-form ("questionnaire") collection service. No legacy code, history, data or configuration was carried over; only behaviour was. The legacy source is not part of this repository and must not be copied into it, and it must not be named here beyond this description.

## Legacy stack and structure

- A Python web framework with its REST toolkit, run by the framework's development server behind an nginx container; a relational SQL database server; a Redis cache; Docker Compose.
- Staff used the framework's stock admin site (with a theme, date-range list filters, per-row change history and a spreadsheet export add-on). There was no purpose-built staff UI; the "frontend" folder held a placeholder page.
- Modules: the questionnaire module (sites, feedback, user–site links), token login, Google sign-in, a user-profile stub, a developer login/register page, a cached health-check endpoint, and shared helpers (SMTP sender, chat-webhook notifier, response envelope, logging).
- Development ran from late 2022 to spring 2023 (about 30 commits).

## Features and data flow

1. A public website posted JSON to one unauthenticated endpoint with a numeric site id, name, phone, email, company name, message text and an optional free-form `extra` value.
2. The service validated the body, stored one feedback row and answered with a small `status` / `response` / `detail` envelope.
3. A background thread rendered an HTML e-mail and sent it over SMTP to every user linked to that site; the subject named the site, the company and the sender.
4. Staff read, searched and date-filtered feedback in the admin site and exported it as a spreadsheet.

## Domain vocabulary

| Legacy term | Meaning | Rewrite term |
|---|---|---|
| Site | A website whose form posts here | Site (網站) |
| Feedback | One submitted message | Feedback / message (來信) |
| User–site relationship | Which users are notified for a site | Site members / owners (負責人) |
| `extra` | Answers outside the fixed fields | Custom form fields; extra text fields on unversioned forms |

## Business rules embedded in the old code

Kept in the rewrite (checked in the rewrite's code):

- Submission is anonymous and rate-limited per client IP at 10 per minute (still the default of `FI_RATE_LIMIT`).
- A submission must target an existing site, and notification goes to that site's members, not to a global list.
- Notification happens outside the request, so a slow mail server never blocks the visitor (legacy: a thread; rewrite: the persisted job queue).
- Legacy payloads keep working on unversioned forms. `src/api/src/intake.rs` maps `company_name` → `company` and `text` → `message` (plus other common aliases), and accepts `extra` in every legacy shape: `{"data": [{name, value}]}`, a bare list of `{name, value}`, a plain object, or any of these serialised as a JSON string. Covered by the `json_fields_and_aliases` and `extra_accepts_three_shapes` unit tests; do not remove these aliases. Versioned submissions (`_form_version`) are strict instead.
- Feedback can be exported for spreadsheet use (now CSV with formula-injection guarding; the export follows the active filters and order).
- Changes are attributable (legacy: per-row history; rewrite: status-change and note history per message, plus audit tables for access and the AI workflow).

Deliberately changed or dropped (the reasons are inferred from the rewrite's docs; no legacy design notes exist):

- Endpoint and response. Legacy: one fixed path with a numeric `site` id in the body. Rewrite: `POST /f/<key>` with an unguessable per-site key that an administrator can rotate. Success is `{"ok": true}` and errors are `{"error": "..."}` (see `docs/api.md`); the legacy envelope is not reproduced, so old pages that read fields from the response need checking when they are re-pointed.
- Required fields. Legacy required name, phone, email, company and message for every site. The rewrite makes them a per-site form setting.
- Cross-origin policy. Legacy allowed every origin. New sites use exact allowed origins; older unrestricted sites keep a visibly marked compatibility mode.
- Visibility. Any signed-in legacy user could list and edit every site and every feedback row through the REST API; only notification e-mail was per site. The rewrite scopes members to the sites they belong to.
- Two hard-coded renames of particular `extra` keys into display labels for one consuming page. Dropped; labels now come from the published form version.
- SMTP retries. Legacy tried up to three times, waiting 30 seconds after each failure, inside the request's background thread. The rewrite records every delivery result through the job queue, and never retries a customer reply whose outcome is unknown.
- Sign-in. Legacy issued JWTs, and its Google sign-in created an account automatically when the e-mail domain was on a configured allow-list, grouping users by that domain. The rewrite uses cookie sessions, first-run administrator setup, optional GitHub / Google binding and a closed / approval / open registration policy. It has no e-mail-domain allow-list and never merges accounts by e-mail.
- Not carried over: the stock admin site, API explorer pages, XLS export, Redis, the SQL database server (SQLite replaces it), phone-number validation with extensions, and the user-profile stub.

## External systems (by role)

- An SMTP relay for notification mail.
- A chat-webhook helper for developer alerts. It existed in the shared helpers, but nothing called it. The rewrite's per-site webhooks (Slack / Discord formatting, full JSON otherwise) are new.
- Google as the identity provider for staff sign-in.
- The public websites that embedded the form and posted to the endpoint.

## Feature mapping, old → new

| Legacy | Rewrite |
|---|---|
| Public submit endpoint (JSON) | `POST /f/{key}`: `src/api/src/routes/submit.rs`, `intake.rs`, `forms/validation.rs`; accepts HTML form posts and JSON |
| — | Hosted form `GET /f/{key}` (`forms/render.rs`), embed variant, thanks / receipt page |
| Site and user–site link in the admin | `/api/sites`, `site_members`; 「網站」 screens (`pages/Sites.tsx`, `pages/SiteDetail.tsx`) |
| Feedback list, search, date filter | `/api/feedback`; 「收件匣」 (`pages/Inbox.tsx`) |
| Feedback row view | `/api/feedback/{id}`; message screen (`pages/FeedbackDetail.tsx`) |
| Spreadsheet export | `/api/feedback/export` (CSV) |
| E-mail to linked users | `notify.rs` (e-mail and webhook), `deliveries` table, test-notification button |
| Per-IP rate limit | `ratelimit.rs`, `FI_RATE_LIMIT` |
| Token login, Google sign-in | `auth.rs` cookie sessions; `crates/access-kit` for provider binding, API keys, OAuth, MCP |
| Developer register page | First-run setup (`/first-login`) and reviewed registration (`/register`) |
| Health-check endpoint | `GET /api/health` |

## Added by the rewrite (no legacy counterpart)

Message status workflow and internal notes, the overview dashboard, honeypot spam handling, the versioned form builder, signed member identity, idempotent submissions, optional AI summaries and reviewed replies, automatic replies from approved templates, API keys / OAuth / MCP access, usage audit, dark mode.
