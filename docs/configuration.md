English | [繁體中文](configuration.zh_tw.md) · [Back to the README](../README.md)

# Setup and configuration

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

The URL in your browser must match `ACCESS_PUBLIC_URL` exactly; the default is `http://127.0.0.1:8787`. For a production HTTPS domain, the existing URL variables, proxy routes and upgrade steps, see the [nginx deployment notes](nginx-deployment.md).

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

Email needs an SMTP service, configured in `.env` (see [.env.example](../.env.example)). Without it no email is sent; webhooks are unaffected. Mail goes to the site's owners, who each enter their address under 「設定」 (Settings).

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
