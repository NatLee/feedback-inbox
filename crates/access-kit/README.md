# Access Kit 0.1

Shared Axum0.8/SQLx0.8 SQLite access core. Hosts own users, password login routes, cookie sessions and all resource authorization; the kit supplies client identity, password hashing and the login guard those routes use. See [INTERFACES.md](INTERFACES.md) before implementing an adapter.

The core serves real personal credentials, GitHub/Google account binding/login, public-client Authorization Code+S256PKCE with rotating refresh tokens, RFC7009 revoke, protected-resource/authorization-server discovery, the fixed domain REST registry, and official rmcp3.12.0 StreamableHTTP2026-07-28. Legacy MCP sessions/initialize are unsupported. Unknown/unbound identities cannot create accounts or merge by email.

Apply the byte-identical `migrations/0001_access.sql` and `migrations/0002_client_registration.sql` and `migrations/0003_registration.sql` in order through the host's next numbered migration before `AccessKit::new`. Do not rerun it independently or change the host's0001 migration. Store the Clone+Send+Sync kit on host state, using Weak in the adapter to avoid cycles. Merge `kit.router()` separately from legacy cookie-only origin middleware. Mount an untraced in-process domain router for fixed Host::execute mappings; never proxy arbitrary URLs.

`AccessConfig::from_env(literal_loopback_origin)` accepts ACCESS_PUBLIC_URL (unset/blank falls back), ACCESS_GITHUB_CLIENT_ID/SECRET, ACCESS_GOOGLE_CLIENT_ID/SECRET. Remote origins must use HTTPS. Fixed provider endpoints are used in production. Configure original host public URL/cookie Secure behavior from the same canonical origin; conflicting origins must be rejected. Callback URIs are `{origin}/oauth/callback/github` and `/google`. Missing credentials leave a disabled provider with the stable `disabled_code: "provider_not_configured"` next to an English `disabled_reason`; hosts translate the code and never edit the kit. Actual production provider registration/callback verification is a deployment step; local mock success is not production login evidence.

## Audit and logging

API operations and recognized MCP tools/call requests reserve a durable pending attempt before domain execution, including malformed tools/call requests rejected by the SDK. Domain dispatcher reuses the reserved ticket. Finalization is conditional, so a call is counted once. Discovery/list/protocol activity never increments domain counts. Reserve failure denies execution; finalize failure503 leaves pending. Recovery marks only bounded stale pending attempts interrupted/failure after600seconds. Each event/daily update pair is transactional; no write transaction spans host execution or external HTTP. UTC detail and daily aggregates are kept for 90 days, which covers the 7/30/90 day views; pending is separate. Unauthenticated refusals write at most 10 audit rows per client and 30 overall per minute; further refusals continue without a row.

Maintenance runs at start and every minute; at start and hourly it also prunes expired tokens, grants and personal keys that ended over 90 days ago, and self-registered clients without a grant, consent or code. A used refresh token stays until its grant expires, so replaying it still revokes the family. A failing pass is reported once per outage on stderr, because the kit has no logger.

The library never logs payloads, tokens, cookies, codes, provider responses or private query values. **Hosts must also hard-filter all tracing targets beginning `rmcp` at the formatting layer, even with RUST_LOG=trace**, because the upstream SDK can emit full request/results at debug/trace and arbitrary notifications at info. An EnvFilter directive alone can be overridden by more-specific target directives. Never wrap the internal domain oneshot router or access/OAuth endpoints in URI tracing that exposes arguments/callback codes. Use the typed metadata audit instead.

Caller-supplied request IDs and trusted-principal headers are ignored. Per-request TrustedPrincipal extensions have private constructors and cannot be deserialized; the host extractor re-reads active full user/role before checking resource permissions. Personal credentials have explicit api/mcp audiences; OAuth tokens have one exact resource. Access expiry is capped by the grant's original30day deadline, also checked on every bearer request.

On explicit host account deletion, remove that user's external identity bindings and revoke credentials/grants in the same deletion transaction; retain audit. Disabling an account retains its bindings and rejects all token use via active_principal.

## Testing and mock provider

```sh
cargo test --all-features
cargo fmt --check
cargo clippy --all-targets --all-features -- -D warnings
```

The suite uses real localhost SDK and provider HTTP, with deterministic public test RSA material. It does not contact production providers. For native host browser verification:

```sh
cargo run --features test-support --example mock_provider -- 127.0.0.1:19090
```

Build the host with `--features access-kit/test-support`, then set `ACCESS_TEST_MOCK_PROVIDER_URL=http://127.0.0.1:19090` and its canonical ACCESS_PUBLIC_URL. The feature-only config accepts loopback exclusively and enables mock-client/mock-only-secret solely for that mock issuer. Production builds neither read this env nor support endpoint overrides. The mock is an intentionally limited demonstration issuer, never an identity provider for production accounts. For browser binding start from an existing host account's Connections page; it will run real state/PKCE/nonce/code exchange and produce a persisted identity. Google JWT issuer/audience/expiry/nonce/signature are verified by openidconnect4.1.0.

## Client identity

Serve with `into_make_service_with_connect_info::<SocketAddr>()`; without it every request shares one `unknown` rate bucket. `ACCESS_TRUSTED_PROXIES` (0–8, default 0, anything else is a startup error) is the number of proxies in front of the process that each append their peer to `X-Forwarded-For`. The client is that many entries from the right, across all header lines in order; too few entries or an unparsable one falls back to the socket peer. Entries a client sent itself always stay further left, so they change nothing. The number must be exact: too high lets clients choose their address, too low makes everyone behind a proxy share one budget. A proxy must not be reachable around the ones in front of it. With nginx use `proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;`.

Hosts build the same `ClientResolver` before the kit exists, use it for their own login and public endpoints, and pass it on with `AccessConfig::with_client_resolver`. Rate keys are the IPv4 address or the IPv6 /64. `is_direct_loopback` answers whether a request came straight from this machine (loopback peer, no `X-Forwarded-For`, `Forwarded` or `X-Real-IP`), for a host's first-administrator setup; a same-host proxy that adds none of these headers cannot be recognised.

## Password login

`hash_password` and `LoginAttempt::verify` run Argon2 off the async threads behind one process-wide limit of 4, shared with registration. A host keeps one `LoginGuard` in its state:

```rust
let attempt = state.login_guard.attempt(client, &username)?;      // 429 login_limited
let stored = /* password hash, or None: unknown account or no password login */;
if !attempt.verify(password, stored).await? { /* 401 */ }
```

The attempt is counted before hashing, for client+username (5 per 5 minutes) and for the client (30 per 5 minutes); there is no username-only limit, which would let anyone lock out a known account. An attempt stays counted unless the password is correct, so a cancelled request or an internal error counts as a failure. A correct password forgives that client+username pair and only its own attempt in the client total.

## Immutable snapshots

`python scripts/snapshot.py --write` records exact source/schema hashes. `--check` validates a snapshot; `--destination /absolute/host/crates/access-kit` copies those same bytes and verifies them. Cargo.lock/target/.git are authoring/build artifacts, excluded from source identity; each host keeps its root lockfile. Snapshot includes tests/example so the standalone contract can be reproduced. There is one lineage: every host carries byte-identical source. Host differences are host code (`with_mutating_scopes`, translations of stable codes), never an edited copy. Change the kit once, retest, run `--write`, and replace every copy together.

Public client registration is disabled by default. Set `ACCESS_DYNAMIC_CLIENT_REGISTRATION=true` to advertise and enable `/oauth/register`; administrator registration remains available. Public registrations without a user grant expire after24hours, unless a live consent/code still references them. Their pending quota never consumes administrator registration capacity. Schema2 is additive: host migrations must preserve original0002 bytes and add the new core migration as0003. Existing clients remain managed.

Bearer requests that fail or carry no token are limited to 60 per client and minute before any database work; past that the client gets 429 for every bearer request until the minute ends, valid keys included. `WWW-Authenticate` accompanies 401 only. Invalid client IDs/codes cannot consume a verified user's token budget. Each limit has its own bounded map that forgets expired, then oldest entries, so one flooded endpoint cannot block another. MCP finalization occurs after collecting the SDK response, including transport/body-limit failures; SQLite audit writes reserve the writer with `BEGIN IMMEDIATE` before reading so concurrent WAL requests do not strand successful calls.


Schema3 adds default-closed account self-registration, independent from OAuth client registration. Hosts implement the transaction-aware registration hooks documented in INTERFACES.md and append activation/password flags to users. Administrators choose closed/approval/open and review pending applications; approved/open registrations remain ordinary members. Provider signup is explicit (`intent=register`), binds the verified stable subject and never matches email. The GitHub login or Google name (requested with the `profile` scope at signup only) becomes the display name for the reviewing administrator: one line, at most 64 visible characters, chosen by the applicant and never used for matching. Registration, review and policy changes have a separate redacted, transactional audit trail. Original accounts remain active. Password/cookie/API/MCP/OAuth authority requires the current host account to remain active and enabled.

## Explicit mutation scopes (opt-in)

Registries remain read-only by default. A host that implements reviewed mutations
must opt in in code with `with_mutating_scopes(&["evidence:generate"])`. Only
operations marked `read_only: false` whose required scope is in that allowlist can
start, and a scope may not be shared by read-only and mutating operations. There is
no environment/client override and existing read credentials gain
no new scope. Host authorization and API/MCP audience checks still apply per call.

MCP annotations reflect the registry: mutations advertise `readOnlyHint: false`,
`idempotentHint: false` and conservatively `destructiveHint: true`. These hints are
client guidance, not authorization. Mutations may incur cost; hosts must
own idempotency, cancellation, budgets and durable workflow transitions: a timeout
(30 seconds) or a failed audit finalize can report failure after the change committed. Authenticated
operation attempts rejected for missing scopes remain failed audit attempts; they
do not execute the host. Unauthenticated credential rejection is separate.
