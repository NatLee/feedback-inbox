English | [繁體中文](accounts.zh_tw.md) · [Back to the README](../README.md)

# Accounts, first sign-in and member registration

## First sign-in and creating the administrator

On a blank install, the home page, the sign-in page and every page that needs a session redirect to `/first-login`. Enter a username of 3–64 letters, digits or `. _ -`, an optional display name of up to 100 characters, and a password of 8–200 characters with confirmation, then press 「建立管理員」 (Create administrator) to enter the workspace as the new administrator. If the passwords do not match, no request is sent.

This page exists only to create the first administrator. An install that already has accounts shows `/login` instead; other members are added by an administrator or apply on their own, depending on the registration setting. If another administrator finishes setup first, a stale page switches to sign-in automatically. A legitimate same-site OAuth authorization flow resumes once the account is created.

With Docker, keep `FI_PUBLIC_URL` and `ACCESS_PUBLIC_URL` on the same origin. Steps and real-browser checks are in the [first sign-in verification record](first-login-verification.md).

## Member registration and review

Later members reach `/register` from 「註冊帳號」 (Register) on the sign-in page. Registration is closed on a new install. Under 「設定 → 註冊與審核」 (Settings → Registration and review) an administrator chooses between closed, approval required, or open. Closing only stops new applications; ones already submitted can still be handled.

Password registration includes a confirmation field. Usernames are 3–64 letters, digits or `. _ -`; passwords are 8–200 characters, the same rule as every other account; the display name is optional, up to 100 characters. Once Google / GitHub are configured, the registration page shows only the providers that are available. Registering through a provider creates an ordinary member and never merges with an existing account by email; the existing provider sign-in still only signs in accounts that are already linked.

Pending or rejected accounts cannot enter the workspace or use the API / MCP. Administrators browse applications by status, approve them, or reject them with a reason; the log underneath keeps the time and actor for each application, review and registration-setting change. Disabling or enabling an existing account is separate from registration review.

| Registration page | Administrator review |
|---|---|
| ![Registration page (desktop, light)](images/registration-register-desktop-light.png) | ![Administrator review (desktop, light)](images/registration-review-desktop-light.png) |

All eight screenshots (desktop / mobile, light / dark) and the test scope are in the [registration and review verification record](registration-verification.md). After building, run `python docs/verify-registration.py --binary /path/to/binary` to reproduce the whole flow; it needs Python Playwright and Google Chrome.
