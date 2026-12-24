English | [繁體中文](tour.zh_tw.md) · [Back to the README](../README.md)

# A tour of Feedback Inbox

The look is a "correspondence desk" in vermilion and cream paper: a fixed sidebar, one primary action per screen, body text no smaller than 13px, and light and dark themes each tuned for contrast. Every screenshot below comes from an isolated local instance running the built-in synthetic demo data, a fixture model and a test mailbox. See [Design and verification](development.md#design-and-verification) for how they are captured.

## Overview: which letter to open first

The overview opens on the number of messages still waiting, and its primary button, 「從最舊的來信開始」 (start with the oldest message), takes you straight to the one that has waited longest. On the right, open messages are sorted into three envelopes: 7 days or more, 1–7 days, and under 24 hours. Waiting time is counted from arrival; it is not a response-time or SLA metric. Below are the latest messages beside the workload per site, then a 30-day arrival calendar split by the browser's time zone. Clicking any number, date or site opens the inbox with the same filter applied.

![Overview: open count, three waiting envelopes, latest messages, site workload and 30-day calendar](images/screenshot-overview-light.png)

## Inbox: filter, bulk-edit, export

Search, site and message age are always at hand; date range, priority, category, reply state and test messages sit under 「更多篩選」 (More filters). They combine freely, stay in the URL, and are still there when you come back from a message. Bulk status changes and CSV export use the same filters and sort order.

![Inbox: status tabs, filters and CSV export](images/screenshot-inbox-light.png)

## Message: original text, contact details, handling history

The original text sits on a sheet of letter paper headed with the sender, arrival date and number, with one control for its status. Right below are the notes only colleagues can see and a record of who changed what and when, then the source and notification results. When AI or outgoing email is set up, the summary and the reply sit beside the letter, so you can read one while writing the other.

![Message text, status and team notes](images/screenshot-detail-light.png)

## Sites and forms

Each site has its own form, origin restrictions, owners and notification settings. The form editor lists the fields on the left, opens one at a time, and keeps a live preview on the right. A bar at the top says whether visitors already see what you see; publishing creates a new version, every message keeps the field version it was submitted with, and a published field you removed can be put back. The 「發布與來源」 (Publish and origins) tab has a ready-made link, iframe, HTML, JavaScript and backend examples, and the origins that may use them. Unsaved edits survive switching tabs, and leaving the page asks first.

![Form editor with live preview (synthetic settings)](images/forms-ai-builder.png)

![A site's notification and owner settings](images/screenshot-site-light.png)

## The form your visitors see

If you have no web page of your own, share the hosted link. The form page is rendered by the server, needs no JavaScript, follows the system light or dark preference, and shows a receipt after submission.

<img src="images/forms-ai-hosted.png" alt="The public form a visitor fills in (synthetic data)" width="720">

## AI suggestions and reviewed replies (optional)

Off by default. Once enabled, you choose exactly which fields may be sent to the model, then read its summary, classification and the passages it quotes from the original. The classification suggestion and the reply draft are accepted separately. A reply must be saved as a version, and its exact recipient, subject and full body confirmed, before it is sent. Automatic mode only sends approved fixed templates, and requires a verified identity, consent to a reply, a single matching rule and remaining quota. A send whose outcome is unknown is never retried automatically; it is handed to a person to check.

![AI summary, classification and quoted evidence beside the message (fixture model)](images/forms-ai-detail.png)

![A person confirms the exact version and recipient (test mailbox)](images/forms-ai-approval.png)

![Customer reply and the SMTP acceptance record](images/forms-ai-reply.png)

「待審回信」 (Replies to review) gathers everything waiting on a person, or with an unknown send result, into one list:

![Replies to review](images/forms-ai-review.png)

[Illustrated setup and usage guide](forms-ai.md) · [Browser, test-mailbox and restart verification](forms-ai-verification.md) (both in Traditional Chinese)

## Connections and access

Link GitHub / Google sign-in, create and revoke API keys, manage OAuth app grants, and check usage against the requests actually made. The `feedback:read` scope can read messages, contact details and internal notes within the sites the account already has access to. Setup and protocol details are in the [access guide](access.md); there is also a [screen recording](images/access-workflow.webm) and a [usage audit screenshot](images/access-03-usage.png).

![Connections and access: account linking, API keys and usage](images/access-02-credentials.png)

## Sign-in, dark mode and mobile

A blank install first asks you to create the administrator; after that you get the sign-in page. Dark mode uses the same visual language, and at phone width the navigation folds into the top bar with no horizontal scrolling.

| First sign-in | Sign-in |
|---|---|
| ![Creating the first administrator](images/first-login-1440-light.png) | ![Sign-in](images/screenshot-login-light.png) |

![Overview in dark mode](images/screenshot-overview-dark.png)

![Inbox in dark mode](images/screenshot-inbox-dark.png)

<p>
  <img src="images/screenshot-mobile.png" alt="Overview on a phone" width="260">
  <img src="images/forms-ai-mobile-dark.png" alt="A message with AI suggestions on a phone, dark mode" width="260">
  <img src="images/access-mobile-light.png" alt="Connections and access on a phone" width="260">
</p>

<details>
<summary>Walkthrough: from the longest-waiting envelope to a saved note</summary>

These three images follow one message through the isolated built-in demo instance. They are real screens, not mock-ups.

**1. Start with the envelope that has waited longest.** Open the 「已滿 7 天」 (7 days or more) envelope from the overview using the keyboard. The inbox keeps the filter: open, 7 days or more, oldest first.

![Step 1: the 7-days-or-more envelope opened, inbox sorted oldest first](images/workflow-01.png)

**2. Open that message.** Read the original text and its source, and check the number on the letter paper. The notification panel shows the demo's history; nothing is sent during this walkthrough.

![Step 2: reading the message and its existing history](images/workflow-02.png)

**3. Close it out and leave a handover note.** Change the status to 「已完成」 (Done), then add a note for colleagues only. The script confirms through the API that the data was saved, and restores the original state afterwards.

![Step 3: the same message marked done, with the team note saved](images/workflow-03.png)

[Watch the selection, status and note motion (WebM)](images/feature-motion.webm). Motion is only used as feedback for selecting and saving; with "reduce motion" enabled, the final state appears immediately. Capture method and verification scope are in [workflow verification](workflow-verification.md) and [themed motion verification](themed-motion-verification.md).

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

Form versions, origin / iframe settings, member signatures, AI usage, reply review and troubleshooting are covered in the [illustrated forms and AI guide](forms-ai.md). The [full local verification](forms-ai-verification.md) uses synthetic data, a fixture model and a Mailpit test mailbox; it calls no paid model and sends nothing to real customers.
