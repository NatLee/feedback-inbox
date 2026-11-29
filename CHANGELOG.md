# Changelog

Notable changes to Feedback Inbox are documented here using [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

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

