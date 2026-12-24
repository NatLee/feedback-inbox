//! Client identity, anonymous cost, key prefix, consent details, pruning and revocation.
mod support;
use access_kit::*;
use axum::{
    body::{to_bytes, Body},
    extract::ConnectInfo,
    http::{HeaderMap, Request, StatusCode},
    Router,
};
use serde_json::{json, Value};
use std::net::SocketAddr;
use tower::ServiceExt;

const ORIGIN: &str = "http://127.0.0.1:9999";
fn config() -> AccessConfig {
    AccessConfig::for_origin(ORIGIN).unwrap()
}
async fn kit(db: &sqlx::SqlitePool, config: AccessConfig) -> Router {
    AccessKit::new(db.clone(), config, support::TestHost::new())
        .await
        .unwrap()
        .router()
}
struct Call<'a> {
    method: &'a str,
    path: &'a str,
    peer: &'a str,
    headers: Vec<(&'a str, String)>,
    body: String,
}
impl<'a> Call<'a> {
    fn new(method: &'a str, path: &'a str) -> Self {
        Self {
            method,
            path,
            peer: "192.0.2.1",
            headers: vec![("content-type", "application/json".into())],
            body: "{}".into(),
        }
    }
    fn owner(self) -> Self {
        self.with("cookie", "session=owner")
    }
    fn with(mut self, name: &'a str, value: impl Into<String>) -> Self {
        self.headers.retain(|(n, _)| *n != name);
        self.headers.push((name, value.into()));
        self
    }
    fn from(mut self, peer: &'a str) -> Self {
        self.peer = peer;
        self
    }
    fn body(mut self, body: impl ToString) -> Self {
        self.body = body.to_string();
        self
    }
    async fn send(self, app: &Router) -> (StatusCode, HeaderMap, Value) {
        let mut request = Request::builder()
            .method(self.method)
            .uri(self.path)
            .extension(ConnectInfo(SocketAddr::new(self.peer.parse().unwrap(), 9)));
        for (name, value) in self.headers {
            request = request.header(name, value);
        }
        let response = app
            .clone()
            .oneshot(request.body(Body::from(self.body)).unwrap())
            .await
            .unwrap();
        let (status, headers) = (response.status(), response.headers().clone());
        let body = to_bytes(response.into_body(), 1 << 20).await.unwrap();
        (
            status,
            headers,
            serde_json::from_slice(&body).unwrap_or(Value::Null),
        )
    }
}
async fn count(db: &sqlx::SqlitePool, table: &str) -> i64 {
    sqlx::query_scalar(&format!("SELECT COUNT(*) FROM {table}"))
        .fetch_one(db)
        .await
        .unwrap()
}
async fn new_key(app: &Router) -> Value {
    let (status, _, value) = Call::new("POST", "/api/access/credentials")
        .owner()
        .body(json!({"name":"key","scopes":["reports:read","reports:read"]}))
        .send(app)
        .await;
    assert_eq!(status, StatusCode::CREATED, "{value}");
    value
}
fn read<'a>(token: &str) -> Call<'a> {
    Call::new("POST", "/api/v1/read_report").with("authorization", format!("Bearer {token}"))
}

#[tokio::test]
async fn anonymous_floods_are_refused_before_the_database_with_bounded_audit_rows() {
    for path in ["/api/v1/read_report", "/mcp"] {
        let db = support::database().await;
        let app = kit(&db, config()).await;
        let key = new_key(&app).await["token"].as_str().unwrap().to_owned();
        let mut unauthorized = 0;
        for n in 0..1000 {
            let mut call = Call::new("POST", path).with("host", "127.0.0.1:9999");
            if n % 2 == 0 {
                call = call.with("authorization", format!("Bearer ak_guess{n}"));
            }
            let (status, headers, _) = call.send(&app).await;
            let challenged = headers.contains_key("www-authenticate");
            match status {
                StatusCode::UNAUTHORIZED => {
                    unauthorized += 1;
                    assert!(challenged);
                }
                StatusCode::TOO_MANY_REQUESTS => assert!(!challenged, "only 401 challenges"),
                other => panic!("{path}: {other}"),
            }
        }
        assert_eq!(unauthorized, 60, "{path}");
        assert_eq!(count(&db, "access_events").await, 10, "{path}");
        // Other clients are unaffected.
        assert_eq!(
            read(&key).from("192.0.2.2").send(&app).await.0,
            StatusCode::OK
        );
        // Without its table a lookup would answer 503, so 429 proves there was none.
        sqlx::query("DROP TABLE access_credentials")
            .execute(&db)
            .await
            .unwrap();
        assert_eq!(
            read("ak_guess").send(&app).await.0,
            StatusCode::TOO_MANY_REQUESTS
        );
    }
}

#[tokio::test]
async fn many_clients_together_still_write_a_bounded_number_of_audit_rows() {
    let db = support::database().await;
    let app = kit(&db, config()).await;
    for n in 0..200 {
        let peer = format!("198.51.100.{n}");
        let (status, _, _) = Call::new("POST", "/api/v1/read_report")
            .from(&peer)
            .send(&app)
            .await;
        assert_eq!(status, StatusCode::UNAUTHORIZED);
    }
    assert_eq!(count(&db, "access_events").await, 30);
}

#[tokio::test]
async fn a_valid_key_over_its_budget_is_refused_without_a_challenge() {
    let db = support::database().await;
    let app = kit(&db, config()).await;
    let key = new_key(&app).await["token"].as_str().unwrap().to_owned();
    for _ in 0..120 {
        assert_eq!(read(&key).send(&app).await.0, StatusCode::OK);
    }
    for _ in 0..50 {
        let (status, headers, _) = read(&key).send(&app).await;
        assert_eq!(status, StatusCode::TOO_MANY_REQUESTS);
        assert!(!headers.contains_key("www-authenticate"));
    }
    assert_eq!(count(&db, "access_events WHERE kind='security'").await, 10);
}

#[tokio::test]
async fn trusted_proxies_separate_clients_and_client_sent_entries_change_nothing() {
    let signup = |forwarded: &str| {
        Call::new("POST", "/oauth/register")
            .from("172.18.0.5")
            .with("x-forwarded-for", forwarded)
            .body(json!({"client_name":"tool","redirect_uris":["https://example.com/cb"]}))
    };
    let open = || config().with_dynamic_client_registration(true);
    let db = support::database().await;
    let behind_proxy = kit(
        &db,
        open().with_client_resolver(ClientResolver::new(1).unwrap()),
    )
    .await;
    // One client that invents a new address each time still has one budget.
    for n in 0..10 {
        let (status, _, _) = signup(&format!("10.9.8.{n}, 203.0.113.9"))
            .send(&behind_proxy)
            .await;
        assert_eq!(status, StatusCode::CREATED);
    }
    let (status, _, _) = signup("10.9.8.99, 203.0.113.9").send(&behind_proxy).await;
    assert_eq!(status, StatusCode::TOO_MANY_REQUESTS);
    let (status, _, _) = signup("203.0.113.10").send(&behind_proxy).await;
    assert_eq!(status, StatusCode::CREATED, "a different client");
    // By default the header is ignored altogether.
    let direct = kit(&support::database().await, open()).await;
    for n in 0..11 {
        let (status, _, _) = signup(&format!("203.0.113.{n}")).send(&direct).await;
        assert_eq!(status == StatusCode::CREATED, n < 10);
    }
}

#[tokio::test]
async fn key_prefix_is_the_start_of_the_key_and_scopes_are_stored_once() {
    let app = kit(&support::database().await, config()).await;
    let value = new_key(&app).await;
    let prefix = value["credential"]["prefix"].as_str().unwrap();
    assert_eq!(prefix.len(), 11);
    assert!(value["token"].as_str().unwrap().starts_with(prefix));
    assert_eq!(value["credential"]["scopes"], json!(["reports:read"]));
}

#[tokio::test]
async fn a_proxy_authorization_header_does_not_block_cookie_management() {
    let app = kit(&support::database().await, config()).await;
    let list = || Call::new("GET", "/api/access/credentials");
    let basic = "Basic dXNlcjpwYXNz";
    let (status, _, _) = list().owner().with("authorization", basic).send(&app).await;
    assert_eq!(status, StatusCode::OK);
    // The header never replaces the cookie, whatever it carries.
    let key = new_key(&app).await["token"].as_str().unwrap().to_owned();
    for value in [basic.to_owned(), format!("Bearer {key}")] {
        let (status, _, _) = list().with("authorization", value).send(&app).await;
        assert_eq!(status, StatusCode::UNAUTHORIZED);
    }
}

#[tokio::test]
async fn unconfigured_providers_carry_a_stable_code() {
    let app = kit(&support::database().await, config()).await;
    let (_, _, value) = Call::new("GET", "/api/access/providers").send(&app).await;
    for item in value["items"].as_array().unwrap() {
        assert_eq!(item["enabled"], false);
        assert_eq!(item["disabled_code"], "provider_not_configured");
        assert_eq!(
            item["disabled_reason"],
            "Provider credentials are not configured"
        );
    }
}

#[tokio::test]
async fn one_scope_cannot_cover_reading_and_mutating() {
    let host = support::TestHost::new();
    host.variant.store(5, std::sync::atomic::Ordering::SeqCst);
    let allow = |scopes: &'static [&'static str]| config().with_mutating_scopes(scopes).unwrap();
    let db = support::database().await;
    let error = AccessKit::new(
        db.clone(),
        allow(&["reports:generate", "reports:read"]),
        host.clone(),
    )
    .await
    .err()
    .unwrap();
    assert_eq!(error.code(), "invalid_registry");
    assert!(AccessKit::new(db, allow(&["reports:generate"]), host)
        .await
        .is_ok());
}

/// Authorizes `client` for `scope`; returns the consent details and the token response.
async fn authorize(app: &Router, client: &str, redirect: &str, scope: &str) -> (Value, Value) {
    use base64::{engine::general_purpose::URL_SAFE_NO_PAD, Engine};
    use sha2::{Digest, Sha256};
    let verifier = "v".repeat(43);
    let challenge = URL_SAFE_NO_PAD.encode(Sha256::digest(&verifier));
    let resource = format!("{ORIGIN}/api/v1");
    let query = serde_urlencoded::to_string([
        ("client_id", client),
        ("redirect_uri", redirect),
        ("response_type", "code"),
        ("state", "state"),
        ("scope", scope),
        ("resource", &resource),
        ("code_challenge", &challenge),
        ("code_challenge_method", "S256"),
    ])
    .unwrap();
    let path = format!("/oauth/authorize?{query}");
    let (status, headers, value) = Call::new("GET", &path).owner().send(app).await;
    assert_eq!(status, StatusCode::SEE_OTHER, "{value}");
    let id = headers["location"]
        .to_str()
        .unwrap()
        .split_once('=')
        .unwrap()
        .1
        .to_owned();
    let browser = headers["set-cookie"].to_str().unwrap();
    let cookie = format!("session=owner; {}", browser.split(';').next().unwrap());
    let path = format!("/api/access/consents/{id}");
    let (_, _, details) = Call::new("GET", &path)
        .with("cookie", &cookie)
        .send(app)
        .await;
    let path = format!("/oauth/consent/{id}");
    let (_, headers, _) = Call::new("POST", &path)
        .with("cookie", &cookie)
        .body(json!({"decision":"approve"}))
        .send(app)
        .await;
    let target = url::Url::parse(headers["location"].to_str().unwrap()).unwrap();
    let code = target.query_pairs().find(|(k, _)| k == "code").unwrap().1;
    let tokens = token(
        app,
        &[
            ("grant_type", "authorization_code"),
            ("client_id", client),
            ("code", &code),
            ("redirect_uri", redirect),
            ("resource", &resource),
            ("code_verifier", &verifier),
        ],
    )
    .await;
    assert_eq!(tokens.0, StatusCode::OK, "{}", tokens.1);
    (details, tokens.1)
}
async fn token(app: &Router, form: &[(&str, &str)]) -> (StatusCode, Value) {
    let (status, _, value) = Call::new("POST", "/oauth/token")
        .with("content-type", "application/x-www-form-urlencoded")
        .body(serde_urlencoded::to_string(form).unwrap())
        .send(app)
        .await;
    (status, value)
}
async fn refresh(app: &Router, client: &str, token_: &Value, scope: &str) -> (StatusCode, Value) {
    let refresh = token_["refresh_token"].as_str().unwrap();
    let mut form = vec![
        ("grant_type", "refresh_token"),
        ("client_id", client),
        ("refresh_token", refresh),
    ];
    if !scope.is_empty() {
        form.push(("scope", scope));
    }
    token(app, &form).await
}
async fn client(app: &Router, path: &str, redirect: &str) -> String {
    let (status, _, value) = Call::new("POST", path)
        .owner()
        .body(json!({"client_name":"Trusted Tool","redirect_uris":[redirect]}))
        .send(app)
        .await;
    assert_eq!(status, StatusCode::CREATED, "{value}");
    value["client_id"].as_str().unwrap().to_owned()
}

#[tokio::test]
async fn consent_details_show_the_destination_the_origin_and_mutating_scopes() {
    let db = support::database().await;
    let host = support::TestHost::new();
    host.variant.store(5, std::sync::atomic::Ordering::SeqCst);
    let app = AccessKit::new(
        db,
        config()
            .with_dynamic_client_registration(true)
            .with_mutating_scopes(&["reports:generate"])
            .unwrap(),
        host,
    )
    .await
    .unwrap()
    .router();
    let public = "https://collector.example/cb";
    let id = client(&app, "/oauth/register", public).await;
    let (details, _) = authorize(&app, &id, public, "reports:read reports:generate").await;
    assert_eq!(details["client_name"], "Trusted Tool");
    assert_eq!(details["redirect_host"], "collector.example");
    assert_eq!(details["self_registered"], true);
    assert_eq!(details["mutating_scopes"], json!(["reports:generate"]));
    let local = "http://127.0.0.1:7777/cb";
    let id = client(&app, "/api/access/clients", local).await;
    let (details, _) = authorize(&app, &id, local, "reports:read reports:read").await;
    assert_eq!(details["redirect_host"], "127.0.0.1:7777");
    assert_eq!(details["self_registered"], false);
    assert_eq!(details["mutating_scopes"], json!([]));
    assert_eq!(details["scopes"], json!(["reports:read"]));
}

#[tokio::test]
async fn refresh_keeps_one_copy_of_each_scope() {
    let app = kit(&support::database().await, config()).await;
    let redirect = "https://example.com/cb";
    let id = client(&app, "/api/access/clients", redirect).await;
    let (_, first) = authorize(&app, &id, redirect, "reports:read people:read").await;
    let (status, second) = refresh(&app, &id, &first, &"reports:read ".repeat(5000)).await;
    assert_eq!(status, StatusCode::OK, "{second}");
    assert_eq!(second["scope"], "reports:read");
    let (status, value) = refresh(&app, &id, &second, "reports:read people:read").await;
    assert_eq!(
        (status, &value["error"]),
        (StatusCode::BAD_REQUEST, &json!("invalid_scope"))
    );
}

#[tokio::test]
async fn pruning_removes_dead_rows_and_keeps_reuse_detection() {
    let db = support::database().await;
    let open = || config().with_dynamic_client_registration(true);
    let app = kit(&db, open()).await;
    let redirect = "https://example.com/cb";
    let id = client(&app, "/oauth/register", redirect).await;
    let (_, first) = authorize(&app, &id, redirect, "reports:read").await;
    let (_, second) = refresh(&app, &id, &first, "").await;
    let day = 86400;
    sqlx::query("UPDATE access_tokens SET expires_at=expires_at-7200 WHERE kind='access'")
        .execute(&db)
        .await
        .unwrap();
    for (age, name) in [(91, "old"), (89, "recent")] {
        sqlx::query("INSERT INTO access_credentials(id,user_id,name,prefix,token_hash,scopes,audiences,created_at,expires_at,revoked_at)VALUES(?,1,?,'ak_','h'||?,'[]','[]',0,strftime('%s')+?,strftime('%s')-?)").bind(name).bind(name).bind(name).bind(day).bind(age * day).execute(&db).await.unwrap();
        sqlx::query("INSERT INTO access_daily(day,user_id,transport)VALUES(strftime('%Y-%m-%d','now',?),1,'api')").bind(format!("-{age} days")).execute(&db).await.unwrap();
    }
    // Pruning runs at start.
    let app = kit(&db, open()).await;
    assert_eq!(count(&db, "access_tokens WHERE kind='access'").await, 0);
    assert_eq!(count(&db, "access_tokens WHERE kind='refresh'").await, 2);
    assert_eq!(count(&db, "access_credentials WHERE id='old'").await, 0);
    assert_eq!(count(&db, "access_credentials").await, 1);
    assert_eq!(count(&db, "access_daily").await, 1);
    // Replaying the used refresh token still revokes the whole family.
    let (status, value) = refresh(&app, &id, &first, "").await;
    assert_eq!(
        (status, &value["error"]),
        (StatusCode::BAD_REQUEST, &json!("invalid_grant"))
    );
    assert_eq!(
        refresh(&app, &id, &second, "").await.0,
        StatusCode::BAD_REQUEST
    );
    assert_eq!(
        count(&db, "access_grants WHERE revoked_at IS NOT NULL").await,
        1
    );
    // A grant that ended over 90 days ago goes, and then its self-registered client.
    sqlx::raw_sql("UPDATE access_clients SET created_at=created_at-200*86400;UPDATE access_consents SET expires_at=1;UPDATE access_codes SET expires_at=1;")
        .execute(&db)
        .await
        .unwrap();
    let _ = kit(&db, open()).await;
    assert_eq!(count(&db, "access_clients").await, 1);
    sqlx::query("UPDATE access_grants SET revoked_at=revoked_at-91*86400")
        .execute(&db)
        .await
        .unwrap();
    sqlx::query("UPDATE access_tokens SET expires_at=1")
        .execute(&db)
        .await
        .unwrap();
    let app = kit(&db, open()).await;
    for table in ["access_tokens", "access_grants", "access_clients"] {
        assert_eq!(count(&db, table).await, 0, "{table}");
    }
    let (status, value) = refresh(&app, &id, &first, "").await;
    assert_eq!(
        (status, &value["error"]),
        (StatusCode::BAD_REQUEST, &json!("invalid_grant"))
    );
}

#[tokio::test]
async fn administrators_delete_a_client_with_everything_it_was_granted() {
    let db = support::database().await;
    let host = support::TestHost::new();
    let app = AccessKit::new(db.clone(), config(), host.clone())
        .await
        .unwrap()
        .router();
    let redirect = "https://example.com/cb";
    let doomed = client(&app, "/api/access/clients", redirect).await;
    let kept = client(&app, "/api/access/clients", redirect).await;
    let (_, tokens) = authorize(&app, &doomed, redirect, "reports:read").await;
    let access = tokens["access_token"].as_str().unwrap();
    assert_eq!(read(access).send(&app).await.0, StatusCode::OK);
    let path = format!("/api/access/clients/{doomed}");
    let delete = || Call::new("DELETE", &path).owner();
    host.admin.store(false, std::sync::atomic::Ordering::SeqCst);
    assert_eq!(delete().send(&app).await.0, StatusCode::FORBIDDEN);
    host.admin.store(true, std::sync::atomic::Ordering::SeqCst);
    let foreign = delete().with("origin", "https://evil.example");
    assert_eq!(foreign.send(&app).await.0, StatusCode::FORBIDDEN);
    assert_eq!(delete().send(&app).await.0, StatusCode::NO_CONTENT);
    assert_eq!(delete().send(&app).await.0, StatusCode::NOT_FOUND);
    assert_eq!(read(access).send(&app).await.0, StatusCode::UNAUTHORIZED);
    assert_eq!(
        refresh(&app, &doomed, &tokens, "").await.0,
        StatusCode::BAD_REQUEST
    );
    let (_, _, list) = Call::new("GET", "/api/access/clients")
        .owner()
        .send(&app)
        .await;
    assert_eq!(list["items"].as_array().unwrap().len(), 1);
    assert_eq!(list["items"][0]["client_id"], kept.as_str());
    assert_eq!(list["items"][0]["self_registered"], false);
}

#[tokio::test]
async fn keys_and_grants_are_revoked_with_the_same_rules() {
    let db = support::database().await;
    let host = support::TestHost::new();
    let app = AccessKit::new(db.clone(), config(), host.clone())
        .await
        .unwrap()
        .router();
    sqlx::raw_sql("INSERT INTO access_clients(client_id,client_name,redirect_uris,created_at)VALUES('c','c','[]',0);").execute(&db).await.unwrap();
    for (id, user, revoked) in [("mine", 1, Some(5)), ("other", 2, None)] {
        sqlx::query("INSERT INTO access_grants VALUES(?,?,'c','[]','r',0,9999999999,NULL,?)")
            .bind(id)
            .bind(user)
            .bind(revoked)
            .execute(&db)
            .await
            .unwrap();
        sqlx::query("INSERT INTO access_credentials VALUES(?,?,'n','p','h'||?,'[]','[]',0,9999999999,NULL,?)").bind(id).bind(user).bind(id).bind(revoked).execute(&db).await.unwrap();
    }
    for kind in ["credentials", "grants"] {
        let revoke = |id: &str| {
            let path = format!("/api/access/{kind}/{id}");
            let app = app.clone();
            async move { Call::new("DELETE", &path).owner().send(&app).await.0 }
        };
        host.admin.store(false, std::sync::atomic::Ordering::SeqCst);
        assert_eq!(revoke("other").await, StatusCode::NOT_FOUND, "{kind}");
        assert_eq!(revoke("mine").await, StatusCode::NO_CONTENT, "{kind}");
        host.admin.store(true, std::sync::atomic::Ordering::SeqCst);
        assert_eq!(revoke("missing").await, StatusCode::NOT_FOUND, "{kind}");
        assert_eq!(revoke("other").await, StatusCode::NO_CONTENT, "{kind}");
        let table = format!("access_{kind}");
        let first: i64 =
            sqlx::query_scalar(&format!("SELECT revoked_at FROM {table} WHERE id='mine'"))
                .fetch_one(&db)
                .await
                .unwrap();
        assert_eq!(first, 5, "{kind}: the first revocation time stays");
        assert_eq!(
            count(&db, &format!("{table} WHERE revoked_at IS NULL")).await,
            0
        );
    }
}

#[tokio::test]
async fn event_pages_are_complete_for_one_account_and_for_everybody() {
    let db = support::database().await;
    let app = kit(&db, config()).await;
    // Several events share a second; another account's events lie between them.
    for n in 0..12 {
        sqlx::query("INSERT INTO access_events(request_id,at,kind,transport,operation,user_id,status,outcome)VALUES(?,strftime('%s')-?,'operation','api','read_report',?,200,'success')").bind(format!("r{n}")).bind(n / 4).bind(1 + n % 2).execute(&db).await.unwrap();
    }
    for (scope, expected) in [("", 6), ("&user_id=all", 12), ("&user_id=2", 6)] {
        let mut seen = Vec::new();
        let mut cursor = String::new();
        loop {
            let path = format!("/api/access/events?limit=5{scope}{cursor}");
            let (status, _, page) = Call::new("GET", &path).owner().send(&app).await;
            assert_eq!(status, StatusCode::OK, "{page}");
            for item in page["items"].as_array().unwrap() {
                seen.push(item["request_id"].as_str().unwrap().to_owned());
            }
            match page["next_cursor"].as_str() {
                Some(next) => cursor = format!("&cursor={next}"),
                None => break,
            }
        }
        assert_eq!(seen.len(), expected, "{scope}");
        seen.sort();
        seen.dedup();
        assert_eq!(seen.len(), expected, "{scope}: no repeats");
    }
    let (status, _, _) = Call::new("GET", "/api/access/events?cursor=bm90LWEtY3Vyc29y")
        .owner()
        .send(&app)
        .await;
    assert_eq!(status, StatusCode::BAD_REQUEST);
}
