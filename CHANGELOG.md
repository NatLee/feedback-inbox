# Changelog

Notable changes to Feedback Inbox are documented here using [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

### Added

- `ACCESS_TRUSTED_PROXIES` replaces `FI_TRUST_PROXY`: how many trusted reverse proxies stand in front of the server (default 0; Docker Compose sets 1 for the bundled nginx, use 2 with another HTTPS proxy in front of it). It decides the visitor address used for the form and sign-in limits and stored with each message. **If you set `FI_TRUST_PROXY=true` yourself, set `ACCESS_TRUSTED_PROXIES` instead.**
- The consent page shows the site the authorization returns to, warns when an application registered itself, and marks permissions that can change data.
- Administrators can delete a registered application together with every authorization given to it.
- Project context for Claude Code: `.claude/CLAUDE.md` plus focused records in `.claude/context/` (architecture, decisions, verification, origin), and a repository-wide `.cargo/config.toml` that turns off incremental Rust builds.
- Form builder: removed published fields can be put back with their original id, problems are named on the field that has them before anything is sent, and a status bar says whether visitors already see the current draft.
- Ask before leaving a page, closing a dialog or closing the tab with unsaved input; site settings keep unsaved edits while you switch tabs.
- Show a recovery screen instead of a blank page when a view fails to load or render, for example after an upgrade.

### Changed

- Sign-in attempts are limited per client address and account (5 failures in 5 minutes) and per client address (30 in 5 minutes), counted before the password is checked: nobody can lock a known account out for its owner, and parallel guesses share one budget. Changing the password limits guesses of the current password the same way. At most four passwords are hashed at a time.
- AI: leave room for models that think. The default output limit per call is 4,000 tokens (was 1,000; saved settings keep their value) and may be raised to 16,000, the connection test allows 1,024, and Claude is called with low effort.
- AI failures are explained in Chinese with the HTTP status, the provider's error code and its request id. Claude responses that never matched the schema are retried like other temporary failures.
- New API keys show the real first characters of the key, so a leaked key can be matched to its row; existing keys keep the prefix they were created with.
- A GitHub or Google sign-up shows the provider login or name to the reviewing administrator. Google sign-up now asks for the `profile` scope; sign-in does not.
- Limit failed and anonymous API/MCP requests per client before any database work, bound the audit rows they write, and prune expired OAuth tokens and long-ended keys, authorizations and unused self-registered applications.
- Docker Compose: the health check covers the API, Ollama on the Docker host is reachable at `host.docker.internal` on Linux too, and stopping waits up to 60 seconds for running jobs.
- Form builder: fields are a compact list with one open at a time, select options are edited in rows, the publish bar stays in view, and publishing is only offered when visitors would see a difference.
- Message page: the letter and team notes on one side, AI summary and customer reply on the other; one status control; after sending, the reply form becomes a receipt; a failed send says why and how to try again. AI and reply panels only appear when they are set up.
- Site settings: tabs are 「表單」, 「發布與來源」 (formerly 「發布與嵌入」, now also holding allowed and embed origins, the redirect and the on/off switch), 「通知與負責人」 and 「AI 與回覆」, and the open tab is in the URL. Name, address and deletion moved to 「編輯網站」.
- Inbox: search, site, age and sort stay in one row and the other filters move under 「更多篩選」; phone rows are shorter; going back from a message returns to the same filtered list; the list refreshes when you return to the browser tab.
- Overview: the latest messages now sit directly under the triage board, beside the workload per site.
- Every delete, revoke, retire, disable, unlink and role change is confirmed in one dialog that names the item and the consequence. Dialogs start on their first field, keep focus inside and return it on close.
- Connections: the audit table shows who and which key or app made each request with Chinese outcomes, administrators pick an account by name, and old numbers are never shown under a new filter.
- Public form: 16px inputs (no zoom on iOS), browser autofill, checkboxes next to their label, a note about required fields, and a plain full-width layout inside an iframe. The page title is the form's title instead of the internal site name, and a wrong address no longer says "not sent".
- Usernames are 3–64 characters and display names 1–100 everywhere (first-run setup and administrator-created accounts allowed 32 and 40).
- Load pages on demand and fetch the font declarations separately: the first load is about 116 kB of compressed script and style instead of 195 kB.
- Rewrite `docs/api.md` against the current routes: origin rules, form versions, AI and reply, and registration endpoints.
- `docs/frontend_style_audit.py` also checks the 13px minimum text size and icon sizes.
- Build the API and the vendored crates (`access-kit`, `ai-kit`) as one Cargo workspace: one `Cargo.lock` and one `target/` at the repository root, and CI lints and tests every crate with `--workspace --locked` (plus the access kit's full feature set). Run cargo from the repository root.
- Compress responses (gzip) and set a cache policy for the web app in both deployments: hashed files under `/assets/` are cached for a year, `index.html` is revalidated on every visit so an upgrade never leaves a browser on a stale page, and a missing asset now returns 404 instead of the page shell.
- Cache Rust dependencies between Docker builds with BuildKit cache mounts, in a cache of this project's own; its own crates are always recompiled.
- Stop writing colour escape codes to logs when the output is not a terminal (for example `docker logs`).
- Refuse to start when `FI_AI_SECRET_KEY` is set but is not a base64-encoded 32-byte key, instead of failing later on first use.
- Turn the README into a short introduction with a screenshot gallery; the screen tour, configuration, account and development sections moved to `docs/`, in both languages.
- Self-registration passwords follow the same rule as every other account, 8–200 characters counted as characters (previously 12–256). One frontend rule (`src/web/src/lib/passwordRules.ts`) now drives the checks and the hint 「8 到 200 個字元。」 on registration, first-run setup, account settings and the admin account dialog; the vendored `crates/access-kit` check and its boundary tests changed identically in every public copy (snapshot regenerated), and the registration and first-run screenshots were re-captured.
- Remove the names of private sibling projects from the current design specs, verification notes and the vendored `crates/access-kit` documentation (snapshot hashes regenerated); `docs/verify-registration.py` now takes the admin page from `--admin-path` (default `/settings`), and a registration test drops fixture fields it never used. Older git history is unchanged.
- Refresh the interface around one shared set of design tokens: calmer shell, dashboard, inbox, message, site, review, access and registration screens, one primary action per screen, a 13px minimum text size, and tuned light and dark contrast.
- Restyle the public hosted form and its receipt page, and replace the remaining English rubrics with Traditional Chinese labels.
- Reorganise the README around a screen-by-screen tour with regenerated light, dark and mobile screenshots, and document the access, AI and demo environment variables.
- Publish the README in two languages with identical structure: `README.md` in English and `README.zh_tw.md` in Traditional Chinese, each linking to the other.
- Re-capture the documentation images that no longer matched the interface or their captions: the account-connection screenshots, recording and `docs/access-qa.json` now come from `docs/capture-access.py` with the loopback mock providers (linked accounts, consent, usage), the site screenshot shows the notification and owner settings its caption names, and the README cover is redrawn with the current labels and colours. `docs/capture-access.py` gains `--callback-port`, `docs/capture-screenshots.py` opens the site's notification tab, and the forms guide now says its screenshots used a local Mailpit-compatible test mailbox.

### Fixed

- With another HTTPS proxy in front of the bundled nginx, all visitors shared one form limit and were stored with that proxy's address (set `ACCESS_TRUSTED_PROXIES=2`). Behind nginx alone, registration, provider sign-in and OAuth tokens shared one limit for everybody.
- One IPv6 network could use a new form limit for every address; the limit now counts a /64 as one visitor.
- An `Authorization` header added by a proxy no longer breaks the connections and access page.
- Hosted form with a redirect to another site: Chromium blocked the redirect because of the page's `form-action` policy, so the message was stored but the visitor stayed on the form. The hosted form now goes to the local receipt first, which forwards to the configured address. The policy itself is unchanged.
- Creating or editing a site is all-or-nothing: an unknown member or invalid embed origin no longer leaves a half-configured site that blocks its own name.
- Replies to review: 「待人工處理」 includes failed sends and no longer keeps messages that were already answered.
- Inbox: an emptied last page falls back to the previous one, clearing the filters also clears the search box, and typing a category no longer sends a request per keystroke or breaks Chinese input methods.
- Opening a message or adding a form field works over plain HTTP on a LAN address, and copy buttons there either copy or select the text and say which keys to press.
- Error pages from a proxy, lost connections and expired sessions are handled the same way everywhere, in Chinese, including on the connections and registration screens.
- Keep AI analyses, drafts and approved replies valid when a message's status changes or a note is added: only the message content now counts as "the source changed". Drafts saved before this change need one re-save before they can be approved.
- Add indexes for per-site totals, status-filtered inbox pages and job recovery (migration `0007`).
- Bring the frontend back in line with `docs/frontend_style_audit.py` (spacing, font weights, icon sizes).
- Translate the "provider credentials are not configured" message shown on the sign-in and connections screens.
- Stop text and icons from being clipped or squeezed in the sidebar and at 390px width.
- Remove the duplicated sign-in hint and a stray class on the dialog overlay.

## [1.0.0] - 2026-11-29

First tagged baseline, collecting the previously untagged inbox, hosted forms and reviewed reply workflows.

### Added

- A multi-site correspondence desk with assignment, age/status filters, arrival insights, notes, processing history, bulk actions and CSV export.
- Versioned hosted forms, custom fields, iframe/HTML/JavaScript/backend integration examples and isolated installation receipts.
- Site-scoped signed member identity and replay-aware submission IDs.
- Optional evidence-cited AI summaries, classification suggestions and editable reply drafts using configured OpenAI, Anthropic or Ollama providers.
- Human approval of an exact recipient and saved reply version, delivery records and manual reconciliation of unknown SMTP results.
- Explicitly enabled automatic replies restricted to approved fixed templates, verified recipients, reply consent, unique rules and bounded quotas.
- Account connections, scoped REST/MCP access, OAuth consent, usage records and administrator-controlled registration.

### Changed

- Serve the frontend through nginx and keep the Rust API internal while preserving SQLite data volumes.
- Retain each submission's published form version; new sites use exact browser origins and older unrestricted sites retain a visible compatibility mode.
- Keep AI generation, applying a suggestion, saving a reply and sending it as separate actions.

### Fixed

- Prevent duplicate submissions or approvals from producing duplicate accepted work.
- Preserve pending work across restart and stop automatic retries when an SMTP send may already have occurred.
- Serialize first-admin setup and reject stale reply approvals or changed authorization/policy at workflow boundaries.

### Security

- Encrypt stored provider and identity secrets using a deployment-owned key; provide an offline key-rotation workflow.
- Limit model input to explicitly allowed fields and recheck current site access, source and approved-knowledge versions.

Upgrade guidance: [deployment](docs/nginx-deployment.md) and [forms, AI and replies](docs/forms-ai.md). Keep the deployment encryption key with its matching database backup. AI and automatic sending require explicit configuration. SMTP acceptance is not proof of delivery; local fixture/Mailpit verification is not production model or email-delivery validation.

[Unreleased]: https://github.com/NatLee/feedback-inbox/compare/v1.0.0...HEAD
[1.0.0]: https://github.com/NatLee/feedback-inbox/releases/tag/v1.0.0

