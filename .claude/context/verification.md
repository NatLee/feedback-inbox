How this repository is verified, the last recorded results, and the tooling quirks of the screenshot scripts. Read it before claiming something works, before re-capturing README images, or when a capture script fails.

# Verification

## Latest round (2026-12-25, UI round)

Run at the repository root on macOS: `cargo fmt --all --check`, both clippy commands and `cargo test --workspace --locked` (123 passed: app 86, the rest access-kit and ai-kit); `pnpm test` (23 files, 117 passed) and `pnpm build`; `docs/frontend_style_audit.py`; `docs/smoke-test.sh`; `snapshot.py --check`. `cargo test -p access-kit --all-features` was not re-run.

Real Chrome 159, throwaway instances: every README image was re-captured with the scripts below (`first-login-*` with an ad-hoc script, `forms-ai-*` with a copy of `verify-forms-ai.py` pointed at native ports, a local Ollama fixture and an SMTP sink with Mailpit's message API). `access-login-unconfigured.png` and the SVG covers were left as they were. Also checked by hand-written scripts: the hosted form's external redirect, including a second cross-origin hop; text contrast (AA) and computed spacing on every screen in both themes; dialog focus, trap and return; the app over plain HTTP on a non-localhost name.

A binary copied over a previously run file on macOS is killed on start (`Killed: 9`, stale signature). Remove the old file first.

## Shared kits and Compose round (2026-12-25, later)

After the kit update: `cargo test --workspace --locked` 166 passed, `cargo test -p access-kit --all-features --locked` 69 passed, `pnpm test` 119 passed, fmt, both clippy commands, `pnpm build`, the style audit and both snapshot checks clean. Compose, built and run through nginx under a throwaway project: `docs/smoke-test.sh`; two visitors with separate form limits and their own stored address; forged `X-Forwarded-For` ignored for the form and sign-in limits; nginx turns unhealthy when the API stops; gzip, cache headers and the missing-asset 404. `access-*` images, `access-workflow.webm` and `docs/access-qa.json` were retaken with `capture-access.py --mock-providers`. No paid provider was called, so the Claude effort setting is covered by unit and fixture tests only.

## Merge of the shipped panic-safety fix and the short README (2026-12-25)

fmt, both clippy commands, `cargo test --workspace --locked` (170 passed), `cargo test -p access-kit --all-features --locked` (69 passed), `pnpm test` (119 passed), `pnpm build`, the style audit and both snapshot checks are clean. The shipped fix tested that the old login limiter survives a poisoned lock; that limiter is gone. `access_kit::LoginGuard` recovers the same way (`crates/access-kit/src/limits.rs`), but no test poisons its lock: it is private to the kit, and the kit is a shared snapshot. `poisoned_lock_preserves_the_rate_limit` still covers the form limiter. `docs/smoke-test.sh` and the complete forms / AI browser flow passed on the merged build; `forms-ai-policy.png` and all six gallery pictures were redone.

## Suites and earlier results (2026-12-09, after the 8–200 password rule)

| Command | Where | Result |
|---|---|---|
| `cargo fmt --check` | `src/api` | pass |
| `cargo clippy --all-targets -- -D warnings` | `src/api` | pass |
| `cargo test` | `src/api` | 80 passed (33 unit; integration: access 5, ai_workflow 9, api 16, forms 8, registration 4, replies 5) |
| `pnpm build` (tsc + vite) | `src/web` | pass |
| `pnpm test` (vitest) | `src/web` | 17 files, 61 tests passed |
| `python docs/frontend_style_audit.py` | repo root | pass (42 source files) |
| `bash docs/smoke-test.sh <base-url>` | against a fresh, empty instance | "smoke test ok" |
| `cargo test --all-features --offline` | `crates/access-kit`, with a temporary copy of `src/api/Cargo.lock` (the crate has no lockfile; delete the copy afterwards) | 33 passed (mcp 4, oauth 5, providers 2, registration 6, review_regressions 6, security 10) |
| `python3 -B crates/access-kit/scripts/snapshot.py --check` and `scripts/test_snapshot.py` | repo root | pass; 5 tests |

CI runs only the `src/api` and `src/web` suites. `crates/access-kit` was last tested on 2026-12-09 (row above); `crates/ai-kit` (`cargo test --manifest-path crates/ai-kit/Cargo.toml`) was not re-run in the December rounds.

The smoke test creates the administrator itself, so it only works against an empty database with SMTP unset (it asserts `smtp_configured: false`). It generates a random password per run.

## Screenshot and browser scripts

All need Python with Playwright and a Chromium or Chrome binary. None stores credentials; they read them from the environment.

| Script | Produces | Needs |
|---|---|---|
| `docs/capture-screenshots.py` | `screenshot-*.png` (the site image opens `?tab=people`, 「通知與負責人」, and is full-page, matching its README caption) | a running demo-seeded instance; `DEMO_URL`, `DEMO_PASSWORD`, optional `DEMO_USERNAME` |
| `docs/capture-workflow.py` | `workflow-01..03.png`, `feature-motion.webm` | the same instance plus `DEMO_DATABASE_PATH` (its SQLite file: the script restores the message it edits, timestamps included); video needs an ffmpeg that Playwright accepts |
| `docs/verify-insights.py` | assertions only | `DEMO_URL`, `DEMO_PASSWORD`, optional `DEMO_USERNAME` |
| `docs/verify-registration.py --binary <path> [--port N] [--channel C] [--output-dir D]` | `registration-*.png` | starts its own instance from the built binary; `--channel` defaults to `chrome` (an installed Google Chrome) |
| `docs/verify-forms-ai.py` | `forms-ai-*.png`, `docs/forms-ai-browser-results.json` | `FI_DISPOSABLE_WORKFLOW_TEST=true` (refuses to run otherwise); the Docker Compose stack in `docs/compose.forms-ai-test.yml` (app on 127.0.0.1:18987, Mailpit on 127.0.0.1:18025); the AI fixture `docs/fixtures/ai-provider.py`; it serves its own integration pages on 19088–19089 |
| `docs/verify-forms-ai-restart.py` | `docs/forms-ai-restart-results.json` | `FI_DISPOSABLE_WORKFLOW_TEST=true`, the same stack, and the browser results written by `verify-forms-ai.py` |
| `docs/capture-access.py --url <base> --mock-providers [--callback-port N]` | `access-*.png` except `access-login-unconfigured.png`, `access-workflow.webm`, `docs/access-qa.json` | a fresh demo-seeded server built with `--features access-kit/test-support` and started with `ACCESS_TEST_MOCK_PROVIDER_URL`; the loopback mock provider; `ACCESS_SCREENSHOT_PASSWORD`; `ACCESS_CAPTURE_PROBE` (the official-SDK probe below); optional `ACCESS_CAPTURE_LEGACY_PACING`. It asserts exactly one MCP call, so the database must be new. `--callback-port` pins the test OAuth client's callback (default: any free port). See `docs/access.md` |

Browser selection: `capture-screenshots.py`, `capture-workflow.py` and `capture-access.py` read `PLAYWRIGHT_CHROMIUM_EXECUTABLE`; `capture-screenshots.py`, `capture-workflow.py`, `verify-insights.py` and `verify-forms-ai.py` read `PLAYWRIGHT_CHANNEL`; `verify-registration.py` takes `--channel`. On the owner's machine a Playwright Chromium is already in the user cache: point `PLAYWRIGHT_CHROMIUM_EXECUTABLE` at it (ad-hoc scripts there also use `PLAYWRIGHT_CHROMIUM_PATH`) instead of downloading browsers.

Quirks met on the development machine:

- Video recording failed with "Video rendering requires ffmpeg" because the cached Playwright ffmpeg did not match the installed driver. Workaround without downloading: a private `PLAYWRIGHT_BROWSERS_PATH` whose expected `ffmpeg-<rev>/ffmpeg-mac` is a symlink to a system ffmpeg.
- Run Python with `PYTHONDONTWRITEBYTECODE=1`, otherwise `docs/__pycache__/` appears in the working tree.
- The capture scripts import `assert_computed_styles` from the style audit, so a style regression fails the capture as well.
- Building what `capture-access.py` needs, without debug info (`CARGO_PROFILE_DEV_DEBUG=0`), at the repository root: `cargo build --locked --features access-kit/test-support --bin feedback-inbox --example access_probe` (the probe is `src/api/examples/access_probe.rs`, using the official Rust MCP SDK) and `cargo build --locked -p access-kit --features test-support --example mock_provider`, then run it as `mock_provider 127.0.0.1:<port>`. Copy the binaries out before `cargo clean`.
- Start throwaway instances with `FI_BIND`, `FI_DATA_DIR`, `FI_STATIC_DIR` (the built `src/web/dist`), matching `FI_PUBLIC_URL` / `ACCESS_PUBLIC_URL`, a raised `FI_RATE_LIMIT`, and throwaway `FI_AI_SECRET_KEY` and `FI_DEMO_PASSWORD` values; seed with `feedback-inbox demo`. Never point a script at a database holding real data.

## README and docs checks

The two READMEs, and each bilingual page under `docs/`, must stay structurally identical. After editing either README, compare their image lists and confirm every local path exists:

```bash
diff <(grep -o 'docs/images/[A-Za-z0-9._-]*' README.md) <(grep -o 'docs/images/[A-Za-z0-9._-]*' README.zh_tw.md)
grep -oh 'docs/[A-Za-z0-9._/-]*' README.md README.zh_tw.md | sort -u | while read -r p; do [ -e "$p" ] || echo "missing: $p"; done
```

The README gallery uses 1200x750 WebP crops in `docs/images/gallery/`, each linking to its full-size PNG. After re-capturing a screenshot, redo its crop, for example `magick screenshot-inbox-light.png -crop 1440x900+0+0 +repage -resize 1200x750 -quality 82 gallery/inbox.webp` (`ai-suggestion.webp` is not a crop: the AI card is narrow at 1440px, so it is captured at a 1050px viewport, clipped to 760x475 around the card, with a device scale factor of 1200/760).

On 2026-12-08, before the README was split into `docs/`, both READMEs had the same 22 headings, the same 52 local links and images in the same order, identical environment-variable tables, and no missing paths.

## How the current documentation images were produced

- 2026-12-08, repository scripts: `screenshot-*` (`capture-screenshots.py`); `access-01-login`, `access-02-credentials`, `access-03-usage`, `access-consent`, `access-mobile-*`, `access-workflow.webm` and `docs/access-qa.json` (`capture-access.py --mock-providers`, with the loopback mock provider and the official MCP SDK probe, so they show linked GitHub / Google accounts).
- 2026-12-09, repository script: `registration-*` (`verify-registration.py`, after the 8–200 password rule).
- 2026-12-07, repository scripts: `workflow-*`, `feature-motion.webm` (`capture-workflow.py`).
- 2026-12-09 (`forms-ai-*`) and 2026-12-07 (the rest), temporary scripts against the real UI: `forms-ai-*` (a copy of `verify-forms-ai.py` with ports in the assigned range, the repository's AI fixture and a Mailpit-compatible local test SMTP server; `docs/forms-ai.md` and `docs/forms-ai-verification.md` say so), `first-login-*` and `access-login-unconfigured.png` (a native instance without provider credentials, the same screen the production image shows).
- `forms-ai-cover.svg` was redrawn by hand on 2026-12-08 with the current tokens and labels. `cover.svg` is the earlier brand artwork; it never depicted a screen and is kept as is.
- On 2026-12-08 every image referenced from the READMEs and `docs/` was compared with the current build; the frontend bundle hashes were identical to the build the 2026-12-07 captures came from.

## Not verified

- Provider sign-in with real GitHub / Google credentials and real callback domains (only the loopback mock provider is exercised).
- `docs/verify-forms-ai.py` and `docs/verify-forms-ai-restart.py` as-is (they need the Docker Compose stack, Mailpit and fixed ports outside the ranges used on the owner's machine).
- `docs/forms-ai-*-results.json` and `docs/themed-motion-style-audit.json` were not regenerated and describe earlier runs (`docs/access-qa.json` is from the 2026-12-25 run).
- Real SMTP delivery, real third-party webhooks and paid AI providers are not exercised by any recorded verification; tests use local fixtures.
- CI on the hosting account (blocked by a billing limit).
- The English README was not reviewed by a native speaker.
