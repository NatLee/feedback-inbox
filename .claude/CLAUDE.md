# Feedback Inbox: notes for Claude Code

Read this first in every session. Longer records are in `context/` (links at the end); open them only when the task needs them.

## What it is

Feedback Inbox is the backend and team inbox for website contact forms. A site points its form at `/f/<key>` (or shares the hosted form page); messages arrive in a shared inbox with status, internal notes, notifications (e-mail, Slack / Discord / generic webhooks) and CSV export. Optional extras: AI summaries with human-approved customer replies, and API keys / OAuth / MCP access for tools. Users are small teams that run one or more websites; visitors only ever see the public form. It is an open-source candidate (MIT © Nat Lee) and its UI is in Traditional Chinese.

## Layout

- `src/api`: Rust (axum, sqlx/SQLite) binary `feedback-inbox`. `src/routes/` HTTP handlers, `src/forms/` form versions and the server-rendered public form, `src/ai/` AI and reply workflow, `migrations/`, `tests/` integration tests.
- `src/web`: Vite + React 19 + react-router + Tailwind v4 SPA. Design tokens are in `src/web/src/index.css`.
- `crates/access-kit`: vendored, hash-checked access core (API keys, OAuth, MCP, provider binding, registration). Read its `INTERFACES.md` before touching the adapter.
- `crates/ai-kit`: public, generic AI provider transport (OpenAI, Anthropic, Ollama).
- `deploy/` nginx configs; `Dockerfile` (targets `runtime`, `frontend`, `standalone`); `docker-compose.yml`.
- `docs/`: `tour.md`, `configuration.md`, `accounts.md`, `development.md` (each with a `.zh_tw.md` twin; everything the README used to spell out), `api.md`, `access.md`, `forms-ai.md`, `nginx-deployment.md`, dated verification records, capture/verify scripts, `images/` (screenshots; `images/gallery/` holds the README's 1200x750 crops), `fixtures/` (local AI provider fixture).
- `.cargo/config.toml`: turns incremental compilation off for every crate in the repo.

## Commands

```bash
# Backend (one Cargo workspace: run at the repository root; build output is ./target)
cargo fmt --all --check
cargo clippy --workspace --all-targets --locked -- -D warnings
cargo clippy --workspace --locked -- -D clippy::panic -D clippy::unwrap_used -D clippy::expect_used   # production panic paths
cargo test --workspace --locked                       # the app, access-kit and ai-kit
cargo test -p access-kit --all-features --locked
ACCESS_PUBLIC_URL=http://127.0.0.1:5173 cargo run     # API on port 8787 for the Vite dev server
cargo run -- demo                                     # seed an EMPTY database with synthetic data (FI_DEMO_PASSWORD optional)
cargo run -- reset-password <username>

# Frontend (cd src/web)
pnpm install
pnpm dev --host 127.0.0.1 --port 5173 --strictPort    # proxies /api and /f to the backend
pnpm test
pnpm build                                            # tsc -b + vite build; there is no lint script

# Repository root
python docs/frontend_style_audit.py                   # must pass
bash docs/smoke-test.sh http://127.0.0.1:<port>       # fresh empty instance with SMTP unset
python3 -B crates/access-kit/scripts/snapshot.py --check && python3 -B crates/kit_snapshots.py
docker compose up -d --build                          # nginx + API on http://127.0.0.1:8787
```

To run the backend as one self-contained instance (what the smoke test and capture scripts expect), build the frontend first and set, by name: `FI_BIND`, `FI_DATA_DIR`, `FI_STATIC_DIR` (the absolute path of `src/web/dist`; the default is relative to the working directory), `FI_PUBLIC_URL` and `ACCESS_PUBLIC_URL` (identical), a raised `FI_RATE_LIMIT`, and throwaway `FI_AI_SECRET_KEY` / `FI_DEMO_PASSWORD`. Use a new data directory and never a database holding real data.

Re-capturing the screenshots (details, ports and quirks in `context/verification.md`):

- `docs/capture-screenshots.py`: `DEMO_URL`, `DEMO_PASSWORD`, optional `DEMO_USERNAME`; browser via `PLAYWRIGHT_CHROMIUM_EXECUTABLE` or `PLAYWRIGHT_CHANNEL`.
- `docs/capture-workflow.py`: the same, plus `DEMO_DATABASE_PATH`; video needs ffmpeg.
- `docs/verify-registration.py --binary <path> [--port N] [--channel C]`.
- `docs/verify-forms-ai.py`: `FI_DISPOSABLE_WORKFLOW_TEST=true` plus the Docker stack in `docs/compose.forms-ai-test.yml`.
- `docs/capture-access.py --url <base> --mock-providers [--callback-port N]`: a fresh instance from a `--features access-kit/test-support` build pointed at the `mock_provider` example through `ACCESS_TEST_MOCK_PROVIDER_URL`, plus `ACCESS_SCREENSHOT_PASSWORD` and the `access_probe` example as `ACCESS_CAPTURE_PROBE` (build steps in `context/verification.md`).

Run Python with `PYTHONDONTWRITEBYTECODE=1` so no `docs/__pycache__/` is left behind. Keep existing image filenames when re-capturing.

## Rules

- Reply to the owner in Traditional Chinese. UI text is Traditional Chinese.
- No secrets, tokens or real customer names or data, anywhere (code, docs, screenshots, fixtures). Demo data is synthetic and uses example domains. Scripts take credentials from environment variables; never commit `.env` or a database.
- This repository is going public. Do not name the original company, its customers or products, or the legacy project, and do not copy legacy code. `context/legacy-origin.md` describes the origin neutrally; keep it that way.
- The README is bilingual: `README.md` (English) and `README.zh_tw.md` (Traditional Chinese) have the same structure, screenshots and commands, and change together. The README stays a short introduction; details go to the bilingual pages under `docs/`. UI labels in the English file stay in Chinese with an English gloss. Check image paths afterwards (commands in `context/verification.md`).
- User-visible changes get a line under `## [Unreleased]` in `CHANGELOG.md` (Keep a Changelog, English).
- Do not weaken, skip or delete tests to make them pass.
- Rust incremental compilation is off (`[build] incremental = false` in `.cargo/config.toml`) because incremental caches under `target/` filled the disk on the owner's machine. Do not override it with `CARGO_INCREMENTAL=1`. Run `cargo clean` (at the repository root) when you finish a work session.
- GitHub Actions on this account is blocked by a billing limit, so a red CI run is not evidence of a code failure. Verify locally with the commands above and say so.
- Visual rules, enforced by `docs/frontend_style_audit.py`: spacing in 4px multiples, font weights 400 and 600 only, lucide icons square at 16/20/24 with stroke 1.5, no backdrop blur or forbidden shadow utilities. Also: use the `--desk-*` tokens, text at least 13px (also checked), one primary action per screen, check light and dark and a 390px width with no horizontal overflow. No new styling dependencies.
- Keep accessible names, labels and roles stable; tests and capture scripts select elements by them.
- The public form (`src/api/src/forms/render.rs`) and its thanks / receipt page (`src/api/src/routes/submit.rs`) are server-rendered with inline CSS and no JavaScript. Keep them that way.
- Fixed names: product "Feedback Inbox" (sidebar subtitle 「來信工作桌」), binary and Compose service `feedback-inbox`, env prefixes `FI_` and `ACCESS_`, cookie `fi_session`, theme key `fi.theme`, data volume `feedback-inbox-data`, default port 8787.
- Passwords are 8–200 characters everywhere (owner decision 2026-12-09). The frontend rule and hint live in `src/web/src/lib/passwordRules.ts`; the server checks are `validate_password` in `src/api/src/auth.rs` and `crates/access-kit/src/registration.rs`. Change all three together; the access-kit edit must be the same patch in every public copy.
- Compatibility that must survive refactors: legacy payload aliases and `extra` shapes in `intake.rs`; immutable published form versions; the marked compatibility mode for sites without allowed origins; the AI and reply invariants listed in `context/architecture.md`.
- `crates/ai-kit` stays generic: no prompts, domain tables or fixtures. Both kits are vendored snapshots shared byte-for-byte with other applications: editing one makes its check fail (`crates/access-kit/scripts/snapshot.py --check`, `crates/kit_snapshots.py`). Translate their stable codes here instead.
- Usernames are 3–64 characters `[A-Za-z0-9_.-]` and display names 1–100, everywhere: `src/web/src/lib/accountRules.ts`, `validate_username` / `clean_display_name` in `src/api/src/auth.rs`, and access-kit registration.
- Frontend conventions: every `/api` call goes through `request()` in `src/web/src/api.ts`; dialogs, confirmations, copy buttons and tab bars come from `components/ui.tsx` (`Dialog`, `useConfirm`, `CopyButton`, `TabBar`), never `window.confirm` or `navigator.clipboard`; ids from `lib/id.ts` (`crypto.randomUUID` is missing over plain HTTP); `forms/schema.ts` mirrors the rules in `src/api/src/forms/validation.rs`, so change both.
- Never run `docker compose down -v` against data you care about; it deletes the SQLite volume.

## Known gaps (as of 2026-12-08)

- 2026-12-25: both Compose images were built and started under a throwaway project; `docs/smoke-test.sh`, separate form limits and stored addresses for two visitors, forged `X-Forwarded-For` values, the API health check, gzip, cache headers and the missing-asset 404 passed through nginx.
- `docs/verify-forms-ai.py` and `docs/verify-forms-ai-restart.py` were not run as-is in December (they need the Docker Compose stack, Mailpit and fixed ports). The current `forms-ai-*` images (2026-12-25) come from an equivalent native run with a Mailpit-compatible local test SMTP server, and `docs/forms-ai.md` says so. The `access-*` images were re-captured on 2026-12-25 with `docs/capture-access.py --mock-providers`, so they show linked accounts.
- `docs/forms-ai-*-results.json` and `docs/themed-motion-style-audit.json` are from earlier runs; `docs/access-qa.json` is from the 2026-12-25 run. The verification write-ups in `docs/` describe older visuals.
- Real SMTP delivery, third-party webhooks, paid AI providers and GitHub / Google sign-in are not covered by any recorded verification; tests use local fixtures.
- The English README has not been reviewed by a native speaker, and the forms / AI, access and API pages it links to are in Chinese only.
- 2026-12-08: names of the private sibling projects were removed from the current tree: the design specs `docs/superpowers/specs/2026-11-27-themed-motion-design.md` and `2026-11-27-access-design.md` (now labelled 「私有儀表板 A／B／C」, private dashboards A/B/C), `docs/registration-verification.md`, `docs/verify-registration.py` (the admin page now comes from `--admin-path`, default `/settings`), unused fixture fields in `src/web/src/registration/ProfileName.test.tsx`, and the vendored `crates/access-kit` `INTERFACES.md` / `VERIFICATION.md` (`SNAPSHOT.json` regenerated; the four public copies are identical). Older git history still contains the names; it was deliberately not rewritten. Do not add such names back.

## Context records

- [context/architecture.md](context/architecture.md): request flow, storage, auth, jobs, configuration and invariants. Read before backend, auth, submission-path or deployment changes.
- [context/decisions.md](context/decisions.md): dated decisions and reasons. Read before a redesign, a rename, a new dependency or a tooling change.
- [context/verification.md](context/verification.md): test results, capture scripts and their quirks, what is not verified. Read before claiming something works or re-capturing screenshots.
- [context/legacy-origin.md](context/legacy-origin.md): the original service and the old → new mapping. Read before changing the public submission contract or the site / owner model.
