English | [繁體中文](development.zh_tw.md) · [Back to the README](../README.md)

# Development

You need Rust (stable), Node 24 and pnpm. Development always uses `http://127.0.0.1:5173`, and the backend's `ACCESS_PUBLIC_URL` must match the frontend. If you also set `FI_PUBLIC_URL`, it must share that origin.

```bash
# Backend: http://127.0.0.1:8787
ACCESS_PUBLIC_URL=http://127.0.0.1:5173 cargo run

# Frontend: http://127.0.0.1:5173, with /api and /f proxied to the backend
cd src/web && pnpm install && pnpm dev --host 127.0.0.1 --port 5173 --strictPort
```

```bash
cargo fmt --all --check && cargo clippy --workspace --all-targets --locked -- -D warnings && cargo test --workspace --locked
cd src/web && pnpm test && pnpm build                # build runs the tsc type check first; there is no separate lint command
python docs/frontend_style_audit.py                  # frontend style rules: spacing, font weights, text and icon sizes
bash docs/smoke-test.sh http://127.0.0.1:8787   # one pass against an empty instance
```

API and webhook formats are in [docs/api.md](api.md).

## Design and verification

[Industry interface design and verification](industry-design.md), [visual insights design and verification](visual-insights.md) and the [original layout record](design.md) document the design decisions, data definitions and verification scope of each stage. They were written at the time, so the visual details they describe may predate the current interface. The README cover is an editable [SVG](images/forms-ai-cover.svg) (the earlier [cover.svg](images/cover.svg) is kept too).

All app screenshots are recaptured against an isolated instance, with credentials supplied through environment variables:

- [capture-screenshots.py](capture-screenshots.py): overview, inbox, message, site, sign-in, dark mode and mobile.
- [capture-workflow.py](capture-workflow.py): the three walkthrough images and the motion recording.
- [verify-forms-ai.py](verify-forms-ai.py): forms, AI suggestions and the reply flow (needs the fixture model and Mailpit).
- [verify-registration.py](verify-registration.py): registration and review.
- [capture-access.py](capture-access.py): connections and access (needs a test build with mock providers; see the [access guide](access.md)).
