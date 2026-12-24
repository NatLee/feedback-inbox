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

**Feedback Inbox is a self-hosted inbox and form backend for website contact forms.** Point a form's `action` at the URL it gives you, or share the form page it hosts, and messages start arriving. Each site has its owners, each message has a status and a history, and the overview tells you which has waited longest.

One Docker Compose file starts everything, and the data stays in a single SQLite file. The interface is in Traditional Chinese.

## What it does

| Feature | What you get |
|---|---|
| **Receive any form** | Plain HTML posts and JSON from `fetch` both work, so your site needs no backend; a hosted form page is included |
| **Edit forms visually** | Custom fields with a live preview; every message keeps the form version it was sent with |
| **Work through the queue** | New → In progress → Done, team notes, and a record of who changed what and when |
| **See what is waiting** | Open messages sorted by waiting time, a 30-day arrival calendar and the workload per site |
| **Tell the right people** | Email, Slack, Discord or any webhook, with the delivery result on each message |
| **Run several sites** | Each with its own form, owners and notifications; members see only the sites they own |
| **Keep spam out** | Honeypot field, per-IP rate limit and allowed origins |
| **Get a second pair of eyes** | Optional AI summary, classification and reply draft through OpenAI, Claude or a local Ollama. Off by default |

## Screenshots

<table>
  <tr>
    <td width="50%" valign="top">
      <a href="docs/images/screenshot-overview-light.png"><img src="docs/images/gallery/overview.webp" alt="Overview: open count, three waiting envelopes, latest messages and site workload" width="100%"></a>
      <br><b>Overview</b><br>How many messages wait, and which to open first
    </td>
    <td width="50%" valign="top">
      <a href="docs/images/screenshot-inbox-light.png"><img src="docs/images/gallery/inbox.webp" alt="Inbox: status tabs, filters and CSV export" width="100%"></a>
      <br><b>Inbox</b><br>Filter, change status in bulk, export to CSV
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <a href="docs/images/screenshot-detail-light.png"><img src="docs/images/gallery/message.webp" alt="Message text, status and notification results" width="100%"></a>
      <br><b>Message</b><br>The original text, its source and what happened since
    </td>
    <td width="50%" valign="top">
      <a href="docs/images/forms-ai-builder.png"><img src="docs/images/gallery/form-editor.webp" alt="Form editor with live preview (synthetic settings)" width="100%"></a>
      <br><b>Form editor</b><br>Fields on the left, live preview on the right
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <a href="docs/images/forms-ai-detail.png"><img src="docs/images/gallery/ai-suggestion.webp" alt="AI summary, classification and quoted evidence (fixture model)" width="100%"></a>
      <br><b>AI suggestion</b><br>A summary with the passage it quotes
    </td>
    <td width="50%" valign="top">
      <a href="docs/images/forms-ai-approval.png"><img src="docs/images/gallery/reply-approval.webp" alt="A person confirms the exact version and recipient (test mailbox)" width="100%"></a>
      <br><b>Reply approval</b><br>A person confirms the recipient and text before sending
    </td>
  </tr>
</table>

Everything shown is synthetic demo data. Click a picture for the full screen. Dark mode, phone layouts and the remaining screens are in the [tour](docs/tour.md).

## Quick start

```bash
git clone https://github.com/NatLee/feedback-inbox.git
cd feedback-inbox
docker compose up -d --build
```

Open <http://127.0.0.1:8787> and create the administrator account. There is no default account or password. Then add a site, publish its form and share the link, or copy the generated code into your own page.

To look around with data in it first, seed an **empty** database. The password is printed to the terminal:

```bash
docker compose run --rm feedback-inbox feedback-inbox demo
```

Next: [connecting your own form](docs/configuration.md#quick-start), [notification email](docs/configuration.md#notification-email) or [going public](docs/configuration.md#going-public).

## Documentation

| Document | What's in it |
|---|---|
| [Tour](docs/tour.md) | Every screen, a three-step walkthrough, the full feature list |
| [Setup and configuration](docs/configuration.md) | Connecting a form, email, HTTPS, environment variables, backup |
| [Accounts and registration](docs/accounts.md) | The first administrator, member sign-up and review |
| [Development](docs/development.md) | Running it locally, checks, how the screenshots are made |
| [Forms and AI guide](docs/forms-ai.md) | Form versions, embedding, AI providers, reply review, troubleshooting |
| [Access guide](docs/access.md) | GitHub / Google sign-in, API keys, OAuth and MCP |
| [nginx deployment](docs/nginx-deployment.md) | HTTPS domain, proxy routes, upgrades |
| [API and webhooks](docs/api.md) | Request and payload formats |
| [Changelog](CHANGELOG.md) | What changed between versions |

The forms and AI, access, nginx and API pages are written in Traditional Chinese.

## License

[MIT](LICENSE) © Nat Lee
