# Changelog

Notable changes to Feedback Inbox are documented here using [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

### Added

- Project context for Claude Code: `.claude/CLAUDE.md` plus focused records in `.claude/context/` (architecture, decisions, verification, origin), and a repository-wide `.cargo/config.toml` that turns off incremental Rust builds.

### Changed

- Turn the README into a short introduction with a screenshot gallery; the screen tour, configuration, account and development sections moved to `docs/`, in both languages.
- Self-registration passwords follow the same rule as every other account, 8–200 characters counted as characters (previously 12–256). One frontend rule (`src/web/src/lib/passwordRules.ts`) now drives the checks and the hint 「8 到 200 個字元。」 on registration, first-run setup, account settings and the admin account dialog; the vendored `crates/access-kit` check and its boundary tests changed identically in every public copy (snapshot regenerated), and the registration and first-run screenshots were re-captured.
- Remove the names of private sibling projects from the current design specs, verification notes and the vendored `crates/access-kit` documentation (snapshot hashes regenerated); `docs/verify-registration.py` now takes the admin page from `--admin-path` (default `/settings`), and a registration test drops fixture fields it never used. Older git history is unchanged.
- Refresh the interface around one shared set of design tokens: calmer shell, dashboard, inbox, message, site, review, access and registration screens, one primary action per screen, a 13px minimum text size, and tuned light and dark contrast.
- Restyle the public hosted form and its receipt page, and replace the remaining English rubrics with Traditional Chinese labels.
- Reorganise the README around a screen-by-screen tour with regenerated light, dark and mobile screenshots, and document the access, AI and demo environment variables.
- Publish the README in two languages with identical structure: `README.md` in English and `README.zh_tw.md` in Traditional Chinese, each linking to the other.
- Re-capture the documentation images that no longer matched the interface or their captions: the account-connection screenshots, recording and `docs/access-qa.json` now come from `docs/capture-access.py` with the loopback mock providers (linked accounts, consent, usage), the site screenshot shows the notification and owner settings its caption names, and the README cover is redrawn with the current labels and colours. `docs/capture-access.py` gains `--callback-port`, `docs/capture-screenshots.py` opens the site's notification tab, and the forms guide now says its screenshots used a local Mailpit-compatible test mailbox.

### Fixed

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

