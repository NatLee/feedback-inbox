Decisions and their reasons, newest last. Read it before proposing a redesign, a rename, a new dependency or a change of tooling, so settled questions are not reopened by accident.

# Decisions

Dates are when the decision was recorded; "owner" means the repository owner asked for or confirmed it.

## Product and scope

- 2026-11-25 — Full rewrite as Rust (axum) + SQLite backend and React SPA, shipped with Docker Compose. No legacy code, history or data; neutral product name "Feedback Inbox"; MIT © Nat Lee. The repository is meant to be made public. (owner)
- 2026-11-25 — Synthetic demo data only (`feedback-inbox demo`), using reserved example domains. No real customer names or data anywhere, including screenshots. (owner)
- 2026-11-27 — Visual identity: a "correspondence desk" in vermilion and cream paper with envelope and postmark details. The cover is an editable SVG illustration, not a product screenshot.
- 2026-11-27 — First visit creates the administrator at `/first-login`; there is no default account or password. Earlier (date not recorded, see `docs/design.md`) setup was made a single atomic insert after a test showed six concurrent setup requests each creating an administrator.
- 2026-11-27 — Access (API keys, OAuth, MCP, provider binding) is a shared crate, `crates/access-kit`, with the host owning users and authorization. The crate is a vendored, hash-checked snapshot (`crates/access-kit/SNAPSHOT.json`; verify with `python3 -B crates/access-kit/scripts/snapshot.py --check`). Inferred from the access design spec: the same snapshot serves the other rewrite projects, so do not edit it casually; any edit makes the check fail.
- 2026-11-28 — Registration is closed by default with an approval mode; it is separate from OAuth dynamic client registration.
- 2026-12-09 — Every password is 8–200 characters, counted as characters: first-run setup, account settings, admin-created or reset accounts and self-registration (which was 12–256). (owner) The access-kit change was applied as the same patch in all four public copies so they stay byte-identical. The frontend takes the rule and its hint 「8 到 200 個字元。」 from `src/web/src/lib/passwordRules.ts`; the server checks it in `src/api/src/auth.rs` (`validate_password`) and `crates/access-kit/src/registration.rs`. Change all three together.
- 2026-11-28 — nginx serves the frontend and proxies the API; only nginx publishes a port. The standalone image target is kept.
- 2026-11-28 — AI is optional and off by default. `crates/ai-kit` is a generic, public transport crate; prompts, permissions and job state stay in the host. Human approval of an exact saved reply version is required; automation is limited to approved fixed templates. This repository is the public origin of `ai-kit`: private projects copy the crate from here with its origin and licence notes, and nothing (domain source, prompts, fixtures, configuration) ever flows back into this repository.
- 2026-11-29 — v1.0.0 tagged as the first baseline.

## Interface (2026-12-07 polish round, owner request: check, make it look better, README with screenshots)

- Keep the identity (vermilion/cream, product name, Traditional Chinese copy) and all functionality; no feature, API or data-model changes in a polish pass.
- One shared token set in `src/web/src/index.css` (`--desk-*` for colour, radius, shadow). New UI uses these tokens instead of ad-hoc colours.
- Body text is at least 13px; one primary action per screen; light and dark are tuned separately for AA contrast; no horizontal overflow at 390px.
- English rubric labels were replaced by Traditional Chinese (for example the public form stamp and the review-queue empty state). UI text is Traditional Chinese throughout.
- The public form and receipt pages stay server-rendered with inline CSS and no JavaScript; they follow the system colour scheme.
- `docs/frontend_style_audit.py` is a gate: spacing in 4px multiples, font weights 400/600 only, lucide icons square at 16/20/24 with 1.5 stroke, no backdrop blur or forbidden shadow utilities. `.lucide { flex-shrink: 0 }` exists because icons were squeezed in flex rows at phone width.
- No new styling dependencies; Tailwind v4 and lucide-react only.

## Documentation (2026-12-08, owner)

- The README is bilingual: `README.md` in English, `README.zh_tw.md` in Traditional Chinese, same structure, images and commands, each linking to the other. Change both together.
- The README is a short introduction: what it does, a six-picture gallery, quick start and a documentation table (2026-12-22, replaces the screen-by-screen tour, which is now `docs/tour.md`). Details live in `docs/tour.md`, `configuration.md`, `accounts.md` and `development.md`, each with a `.zh_tw.md` twin. UI labels in the English pages stay in Chinese with an English gloss.
- `CHANGELOG.md` follows Keep a Changelog, in English; user-visible changes get an `[Unreleased]` entry.
- Verification write-ups under `docs/` are records of their time and are not rewritten when the UI changes; `docs/development.md` says so.

## Tooling

- There is no frontend lint script; `pnpm build` runs the TypeScript check and `docs/frontend_style_audit.py` covers the visual rules. The December polish rounds avoided adding tooling; the owner has neither asked for nor rejected a linter.
- 2026-12-08 — Rust incremental compilation is off (`.cargo/config.toml`) because incremental caches filled the disk. Run `cargo clean` at the end of a work session. (owner)
- CI on the hosting account is blocked by a billing limit, so a red run there is not evidence of a code failure. Verify locally.

## Interface (2026-12-25 round, owner request: finish the review list and improve the screens)

- Site settings are 「表單 / 發布與來源 / 通知與負責人 / AI 與回覆」 with the tab in `?tab=` (AI views in `&view=`). Everything about where a form may be used is on one tab, because the guide used to send people to 「通知與負責人」 for origins. Tab panels unmount when left, except while they hold unsaved edits.
- The form builder opens one field at a time and validates in the browser with the same rules as the server. Published versions stay immutable; a removed published field returns with its original id.
- Message page order: letter, notes, then source on the left; AI and reply on the right, only when AI or SMTP is set up. The receipt replaces the reply form after sending.
- Destructive or irreversible actions use `useConfirm`, which names the object and the consequence. No browser `confirm` / `prompt`.
- A hosted form with an external redirect posts to the local receipt, which forwards with a meta refresh. Adding the target to the CSP `form-action` was tried and rejected: Chromium checks every hop, so `example.com` → `www.example.com` still stranded the visitor.
- Font declarations load as a separate stylesheet after the first paint. The font itself is unchanged.
- Not done on purpose: the embedded form still follows the visitor's colour scheme, as recorded above; forcing it light needs the owner's decision.
