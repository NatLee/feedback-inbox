English | [繁體中文](README.zh_tw.md)

<p align="center">
  <img src="docs/images/forms-ai-cover.svg" alt="Feedback Inbox: from a public form to a reviewed reply" width="100%">
</p>

<p align="center">
  <a href="https://github.com/NatLee/feedback-inbox/actions/workflows/ci.yml"><img src="https://github.com/NatLee/feedback-inbox/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <img src="https://img.shields.io/badge/backend-Rust%20%2B%20axum-b7410e" alt="Rust + axum">
  <img src="https://img.shields.io/badge/frontend-React%20%2B%20Tailwind-b5412b" alt="React + Tailwind">
  <img src="https://img.shields.io/badge/docker-nginx%20%2B%20API-2496ed" alt="Docker">
  <img src="https://img.shields.io/badge/license-MIT-green" alt="MIT">
</p>

A "Contact us" form usually ends in an email to a shared mailbox, and that is where the trail goes cold: nobody can tell who read it, who replied, or which messages are still waiting.

Feedback Inbox is the backend and the inbox for those forms. Point a form's `action` at the URL it gives you and messages start arriving. Each site has its own owners, who are notified by email or through Slack / Discord; every message carries a status and a handling history, and the overview shows how many are still open.

One Docker Compose file starts an nginx frontend and an internal Rust API. Data lives in SQLite.

> The interface is in Traditional Chinese. Labels that appear in the screenshots are quoted as shown, with an English gloss.

## Tour

The look is a "correspondence desk" in vermilion and cream paper: a fixed sidebar, one primary action per screen, body text no smaller than 13px, and light and dark themes each tuned for contrast. Every screenshot below comes from an isolated local instance running the built-in synthetic demo data, a fixture model and a test mailbox. See [Design and verification](#design-and-verification) for how they are captured.

### Overview: which letter to open first

The overview opens on the number of messages still waiting, and its primary button, 「從最舊的來信開始」 (start with the oldest message), takes you straight to the one that has waited longest. On the right, open messages are sorted into three envelopes: 7 days or more, 1–7 days, and under 24 hours. Waiting time is counted from arrival; it is not a response-time or SLA metric. Below are the latest messages beside the workload per site, then a 30-day arrival calendar split by the browser's time zone. Clicking any number, date or site opens the inbox with the same filter applied.

![Overview: open count, three waiting envelopes, latest messages, site workload and 30-day calendar](docs/images/screenshot-overview-light.png)

### Inbox: filter, bulk-edit, export

Search, site and message age are always at hand; date range, priority, category, reply state and test messages sit under 「更多篩選」 (More filters). They combine freely, stay in the URL, and are still there when you come back from a message. Bulk status changes and CSV export use the same filters and sort order.

![Inbox: status tabs, filters and CSV export](docs/images/screenshot-inbox-light.png)

### Message: original text, contact details, handling history

The original text sits on a sheet of letter paper headed with the sender, arrival date and number, with one control for its status. Right below are the notes only colleagues can see and a record of who changed what and when, then the source and notification results. When AI or outgoing email is set up, the summary and the reply sit beside the letter, so you can read one while writing the other.

![Message text, status and team notes](docs/images/screenshot-detail-light.png)

### Sites and forms

Each site has its own form, origin restrictions, owners and notification settings. The form editor lists the fields on the left, opens one at a time, and keeps a live preview on the right. A bar at the top says whether visitors already see what you see; publishing creates a new version, every message keeps the field version it was submitted with, and a published field you removed can be put back. The 「發布與來源」 (Publish and origins) tab has a ready-made link, iframe, HTML, JavaScript and backend examples, and the origins that may use them. Unsaved edits survive switching tabs, and leaving the page asks first.

![Form editor with live preview (synthetic settings)](docs/images/forms-ai-builder.png)

![A site's notification and owner settings](docs/images/screenshot-site-light.png)

### The form your visitors see

If you have no web page of your own, share the hosted link. The form page is rendered by the server, needs no JavaScript, follows the system light or dark preference, and shows a receipt after submission.

<img src="docs/images/forms-ai-hosted.png" alt="The public form a visitor fills in (synthetic data)" width="720">

### AI suggestions and reviewed replies (optional)

Off by default. Once enabled, you choose exactly which fields may be sent to the model, then read its summary, classification and the passages it quotes from the original. The classification suggestion and the reply draft are accepted separately. A reply must be saved as a version, and its exact recipient, subject and full body confirmed, before it is sent. Automatic mode only sends approved fixed templates, and requires a verified identity, consent to a reply, a single matching rule and remaining quota. A send whose outcome is unknown is never retried automatically; it is handed to a person to check.

![AI summary, classification and quoted evidence beside the message (fixture model)](docs/images/forms-ai-detail.png)

![A person confirms the exact version and recipient (test mailbox)](docs/images/forms-ai-approval.png)

![Customer reply and the SMTP acceptance record](docs/images/forms-ai-reply.png)

「待審回信」 (Replies to review) gathers everything waiting on a person, or with an unknown send result, into one list:

![Replies to review](docs/images/forms-ai-review.png)

[Illustrated setup and usage guide](docs/forms-ai.md) · [Browser, test-mailbox and restart verification](docs/forms-ai-verification.md) (both in Traditional Chinese)

### Connections and access

Link GitHub / Google sign-in, create and revoke API keys, manage OAuth app grants, and check usage against the requests actually made. The `feedback:read` scope can read messages, contact details and internal notes within the sites the account already has access to. Setup and protocol details are in the [access guide](docs/access.md); there is also a [screen recording](docs/images/access-workflow.webm) and a [usage audit screenshot](docs/images/access-03-usage.png).

![Connections and access: account linking, API keys and usage](docs/images/access-02-credentials.png)

### Sign-in, dark mode and mobile

A blank install first asks you to create the administrator; after that you get the sign-in page. Dark mode uses the same visual language, and at phone width the navigation folds into the top bar with no horizontal scrolling.

| First sign-in | Sign-in |
|---|---|
| ![Creating the first administrator](docs/images/first-login-1440-light.png) | ![Sign-in](docs/images/screenshot-login-light.png) |

![Overview in dark mode](docs/images/screenshot-overview-dark.png)

![Inbox in dark mode](docs/images/screenshot-inbox-dark.png)

<p>
  <img src="docs/images/screenshot-mobile.png" alt="Overview on a phone" width="260">
  <img src="docs/images/forms-ai-mobile-dark.png" alt="A message with AI suggestions on a phone, dark mode" width="260">
  <img src="docs/images/access-mobile-light.png" alt="Connections and access on a phone" width="260">
</p>

<details>
<summary>Walkthrough: from the longest-waiting envelope to a saved note</summary>

These three images follow one message through the isolated built-in demo instance. They are real screens, not mock-ups.

**1. Start with the envelope that has waited longest.** Open the 「已滿 7 天」 (7 days or more) envelope from the overview using the keyboard. The inbox keeps the filter: open, 7 days or more, oldest first.

![Step 1: the 7-days-or-more envelope opened, inbox sorted oldest first](docs/images/workflow-01.png)

**2. Open that message.** Read the original text and its source, and check the number on the letter paper. The notification panel shows the demo's history; nothing is sent during this walkthrough.

![Step 2: reading the message and its existing history](docs/images/workflow-02.png)

**3. Close it out and leave a handover note.** Change the status to 「已完成」 (Done), then add a note for colleagues only. The script confirms through the API that the data was saved, and restores the original state afterwards.

![Step 3: the same message marked done, with the team note saved](docs/images/workflow-03.png)

[Watch the selection, status and note motion (WebM)](docs/images/feature-motion.webm). Motion is only used as feedback for selecting and saving; with "reduce motion" enabled, the final state appears immediately. Capture method and verification scope are in [workflow verification](docs/workflow-verification.md) and [themed motion verification](docs/themed-motion-verification.md).

</details>

## Features

- **One URL to receive a form**: accepts ordinary HTML form posts and JSON sent with `fetch`, so your own site needs no backend. A hosted form page is included for when you have no page at all.
- **Versioned forms**: edit email, member ID and custom fields, then publish a link or iframe / HTML / JavaScript / backend examples. Older messages keep the field version they were submitted with.
- **Optional AI suggestions**: an OpenAI Platform API key, the Claude API or a local Ollama. You choose the data fields explicitly and get a checkable summary, classification, risks and reply draft. Off by default.
- **Customer replies and controlled auto-reply**: confirm the exact recipient and content before sending by hand. Automatic mode only sends approved fixed templates, and requires a trusted verified email, explicit consent to a reply, a single matching rule and remaining quota.
- **Multiple sites**: each site has its own form URL, required fields, owners and notification settings. Members only see the sites they own.
- **Notifications**: email to the owners (hitting Reply answers the person who wrote in) and webhooks. Slack and Discord webhook URLs get their native format automatically; any other URL receives the full JSON. You can see whether each notification was delivered.
- **Workflow**: New → In progress → Done, or mark as spam. Leave notes for colleagues; every status change is recorded with who and when.
- **Spam protection**: a hidden honeypot field, a per-IP rate limit, and a list of sites allowed to submit.
- **Correspondence desk**: status counts, envelope-style triage by waiting time, a 30-day arrival calendar and per-site workload. Click a chart to open the matching messages; the longest-waiting ones come first.
- **Search, filters, bulk actions, CSV export**: site, status, date and age filters combine, and the CSV keeps the same filters and sort order.
- **Accounts**: the first person to open the page creates the administrator. There is no default account and no default password. Passwords are hashed with Argon2; sessions use an HttpOnly cookie.
- Light and dark modes.

Form versions, origin / iframe settings, member signatures, AI usage, reply review and troubleshooting are covered in the [illustrated forms and AI guide](docs/forms-ai.md). The [full local verification](docs/forms-ai-verification.md) uses synthetic data, a fixture model and a Mailpit test mailbox; it calls no paid model and sends nothing to real customers.

## Quick start

```bash
git clone https://github.com/NatLee/feedback-inbox.git
cd feedback-inbox
docker compose up -d --build
```

Only nginx publishes port `8787`. It serves the frontend assets and proxies the API, OAuth and MCP to the internal `feedback-inbox` service. Data stays in the same SQLite volume as before.

```mermaid
flowchart LR
  Browser[Browser / API / MCP] -->|:8787| Nginx[nginx]
  Nginx --> Static[Frontend static files]
  Nginx --> API[Internal Rust API]
  API --> SQLite[(SQLite volume)]
```

The URL in your browser must match `ACCESS_PUBLIC_URL` exactly; the default is `http://127.0.0.1:8787`. For a production HTTPS domain, the URL variables, proxy routes and upgrades, see the [nginx deployment notes](docs/nginx-deployment.md).

Open <http://127.0.0.1:8787>. The first visit asks you to create the administrator account. Then:

1. Go to 「網站」 (Sites) and add a site, then adjust the fields under 「表單」 (Form) and publish. You can share the hosted link right away; to submit from another website, first add its exact origin under 「發布與來源」 (Publish and origins).
2. On the same tab, copy the code generated for the current fields and version. Here is a compatible HTML example that uses only the basic fields:

   ```html
   <form action="http://127.0.0.1:8787/f/your-form-code" method="post">
     <input name="name" placeholder="Name" required>
     <input name="email" type="email" placeholder="Email" required>
     <textarea name="message" placeholder="Your message" required></textarea>
     <!-- Invisible to people, filled in by bots: any value marks the message as spam -->
     <input name="_gotcha" style="display:none" tabindex="-1" autocomplete="off">
     <button>Send</button>
   </form>
   ```

   The basic fields are `name`, `email`, `phone`, `company` and `message`. New integrations should use the generated `_form_version` and custom fields; versioned submissions are checked for types and unknown fields. Older forms without a version still accept extra text fields. Sending JSON with `fetch` also works, and the integration tab shows how.
3. Send a test message. It appears in the inbox.

To see the app with data in it first, seed an **empty** database with sample accounts, sites and messages (the password is printed to the terminal):

```bash
docker compose run --rm feedback-inbox feedback-inbox demo
```

If you forget a password:

```bash
docker compose exec feedback-inbox feedback-inbox reset-password <username>
```

### Notification email

Email needs an SMTP service, configured in `.env` (see [.env.example](.env.example)). Without it no email is sent; webhooks are unaffected. Mail goes to the site's owners, who each enter their address under 「設定」 (Settings).

If you have no SMTP yet, use the bundled fake mailbox to see what the mail looks like:

```bash
cat >> .env <<'ENV'
FI_SMTP_HOST=mailpit
FI_SMTP_PORT=1025
FI_SMTP_TLS=none
FI_SMTP_FROM=Feedback Inbox <inbox@example.com>
ENV
docker compose --profile mail up -d
```

Everything sent shows up at <http://localhost:8025> and never reaches a real mailbox. 「送測試通知」 (Send test notification) on the site settings page tries it immediately.

### Going public

Put a reverse proxy with HTTPS in front (Caddy, nginx, …), then set:

- `FI_PUBLIC_URL`: the URL the outside world sees. Form URLs and links in notification email are built from it, and the session cookie gets `Secure` when it is https.
- `ACCESS_TRUSTED_PROXIES=2` when that proxy sits in front of the bundled nginx: the form and sign-in limits are per visitor IP, and that IP is stored with each message. Otherwise every visitor looks like the proxy and shares one limit.
- Each site's 「允許的來源」 (Allowed origins): enter your own site's URL so other sites cannot post to your form URL.

## Configuration

Everything is an environment variable, and all of them are optional. With docker compose, put them in `.env` in the same folder.

| Variable | Default | Description |
|---|---|---|
| `FI_PORT` | `8787` | Port published by docker compose |
| `FI_PUBLIC_URL` | | The externally visible URL, e.g. `https://inbox.example.com` |
| `ACCESS_PUBLIC_URL` | `http://127.0.0.1:8787` | The URL the browser actually uses; sign-in, OAuth and MCP rely on it. Must share an origin with `FI_PUBLIC_URL` when both are set |
| `ACCESS_DYNAMIC_CLIENT_REGISTRATION` | `false` | Whether public OAuth app registration is open; administrator registration is unaffected |
| `ACCESS_GITHUB_CLIENT_ID`, `ACCESS_GITHUB_CLIENT_SECRET` | | GitHub sign-in / linking; shown as unavailable when unset |
| `ACCESS_GOOGLE_CLIENT_ID`, `ACCESS_GOOGLE_CLIENT_SECRET` | | Google sign-in / linking; shown as unavailable when unset |
| `FI_COOKIE_SECURE` | Follows `FI_PUBLIC_URL` | `true` / `false` to force the cookie's `Secure` flag on or off |
| `ACCESS_TRUSTED_PROXIES` | `0`; docker compose `1` | How many trusted reverse proxies stand in front of the server. The visitor IP is the one they report in `X-Forwarded-For`; anything a visitor adds is ignored |
| `FI_RATE_LIMIT` | `10` | Form submissions allowed per visitor IP (IPv6: per /64) per minute; `0` disables the limit |
| `FI_SMTP_HOST` | | SMTP server. No notification email is sent when unset |
| `FI_SMTP_PORT` | Follows `FI_SMTP_TLS` | 587 for `starttls`, 465 for `tls`, 25 for `none` |
| `FI_SMTP_USERNAME`, `FI_SMTP_PASSWORD` | | SMTP credentials |
| `FI_SMTP_FROM` | | Sender, e.g. `Feedback Inbox <inbox@example.com>`. Required when `FI_SMTP_HOST` is set |
| `FI_SMTP_TLS` | `starttls` | `starttls`, `tls` or `none` |
| `FI_AI_SECRET_KEY` | | Required for AI and member signatures: generate with `openssl rand -base64 32` and back it up separately from SQLite |
| `FI_AI_ALLOWED_OLLAMA_ORIGINS` | `http://127.0.0.1:11434` | Ollama origins the server may connect to, comma-separated. With docker compose, use `http://host.docker.internal:11434` for Ollama on the host |
| `FI_AI_CONCURRENCY` | `2` | Concurrent AI jobs, 1–8 |
| `FI_AI_AUTO_SEND_ENABLED` | `false` | Deployment-wide switch for automatic replies; site settings and approved rules are still required |
| `FI_DEMO_PASSWORD` | Random | Password used by `feedback-inbox demo` for the sample accounts |
| `FI_BIND` | `0.0.0.0:8787` | Address the server listens on |
| `FI_DATA_DIR` | `data` (`/app/data` in the image) | Folder holding the SQLite database |
| `FI_DATABASE_PATH` | `<FI_DATA_DIR>/feedback-inbox.db` | Database file |
| `FI_STATIC_DIR` | `src/web/dist` (`/app/web` in the image) | Location of the frontend files |

All data is in a SQLite file on the `feedback-inbox-data` volume. Back up that file and you are done.

## Development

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

API and webhook formats are in [docs/api.md](docs/api.md).

## Accounts, first sign-in and member registration

### First sign-in and creating the administrator

On a blank install, the home page, the sign-in page and every page that needs a session redirect to `/first-login`. Enter a username of 3–64 letters, digits or `. _ -`, an optional display name of up to 100 characters, and a password of 8–200 characters with confirmation, then press 「建立管理員」 (Create administrator) to enter the workspace as the new administrator. If the passwords do not match, no request is sent.

This page exists only to create the first administrator. An install that already has accounts shows `/login` instead; other members are added by an administrator or apply on their own, depending on the registration setting. If another administrator finishes setup first, a stale page switches to sign-in automatically. A legitimate same-site OAuth authorization flow resumes once the account is created.

With Docker, keep `FI_PUBLIC_URL` and `ACCESS_PUBLIC_URL` on the same origin. Steps and real-browser checks are in the [first sign-in verification record](docs/first-login-verification.md).

### Member registration and review

Later members reach `/register` from 「註冊帳號」 (Register) on the sign-in page. Registration is closed on a new install. Under 「設定 → 註冊與審核」 (Settings → Registration and review) an administrator chooses between closed, approval required, or open. Closing only stops new applications; ones already submitted can still be handled.

Password registration includes a confirmation field. Usernames are 3–64 letters, digits or `. _ -`; passwords are 8–200 characters, the same rule as every other account; the display name is optional, up to 100 characters. Once Google / GitHub are configured, the registration page shows only the providers that are available. Registering through a provider creates an ordinary member and never merges with an existing account by email; the existing provider sign-in still only signs in accounts that are already linked.

Pending or rejected accounts cannot enter the workspace or use the API / MCP. Administrators browse applications by status, approve them, or reject them with a reason; the log underneath keeps the time and actor for each application, review and registration-setting change. Disabling or enabling an existing account is separate from registration review.

| Registration page | Administrator review |
|---|---|
| ![Registration page (desktop, light)](docs/images/registration-register-desktop-light.png) | ![Administrator review (desktop, light)](docs/images/registration-review-desktop-light.png) |

All eight screenshots (desktop / mobile, light / dark) and the test scope are in the [registration and review verification record](docs/registration-verification.md). After building, run `python docs/verify-registration.py --binary /path/to/binary` to reproduce the whole flow; it needs Python Playwright and Google Chrome.

## Design and verification

[Industry interface design and verification](docs/industry-design.md), [visual insights design and verification](docs/visual-insights.md) and the [original layout record](docs/design.md) document the design decisions, data definitions and verification scope of each stage. They were written at the time, so the visual details they describe may predate the current interface. The cover at the top is an editable [SVG](docs/images/forms-ai-cover.svg) (the earlier [cover.svg](docs/images/cover.svg) is kept too).

All app screenshots are recaptured against an isolated instance, with credentials supplied through environment variables:

- [capture-screenshots.py](docs/capture-screenshots.py): overview, inbox, message, site, sign-in, dark mode and mobile.
- [capture-workflow.py](docs/capture-workflow.py): the three walkthrough images and the motion recording.
- [verify-forms-ai.py](docs/verify-forms-ai.py): forms, AI suggestions and the reply flow (needs the fixture model and Mailpit).
- [verify-registration.py](docs/verify-registration.py): registration and review.
- [capture-access.py](docs/capture-access.py): connections and access (needs a test build with mock providers; see the [access guide](docs/access.md)).

## License

[MIT](LICENSE) © Nat Lee
