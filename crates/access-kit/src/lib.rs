//! Shared access protocol and audit core; hosts retain all domain authorization.
mod client;
mod config;
mod crypto;
mod error;
mod limits;
mod password;
mod types;
pub use client::{is_direct_loopback, socket_peer, ClientAddr, ClientResolver};
pub use config::AccessConfig;
pub use error::AccessError;
pub use password::{hash_password, LoginAttempt, LoginGuard};
pub use types::{
    CookieSession, DomainOperation, Host, HostFuture, HostPaths, Invocation, Principal,
    RegistrationAccount, RegistrationUser, Role, Transport, TrustedPrincipal,
};
pub const SCHEMA_SQL: &str = concat!(
    include_str!("../migrations/0001_access.sql"),
    include_str!("../migrations/0002_client_registration.sql"),
    include_str!("../migrations/0003_registration.sql")
);
pub const SCHEMA_VERSION: u32 = 3;
mod audit;
mod authorization;
mod clients;
mod credentials;
mod dispatch;
mod http;
mod mcp;
mod providers;
mod registration;
mod tokens;
use axum::Router;
use serde_json::Value;
use sqlx::SqlitePool;
use std::{
    collections::{BTreeMap, HashSet},
    sync::{Arc, Mutex},
    time::{Duration, Instant},
};
#[derive(Clone)]
pub struct AccessKit(pub(crate) Arc<Inner>);
pub(crate) struct Registered {
    pub operation: DomainOperation,
    pub validator: jsonschema::Validator,
}
pub(crate) struct Inner {
    pub db: SqlitePool,
    pub config: AccessConfig,
    pub host: Arc<dyn Host>,
    pub operations: BTreeMap<&'static str, Registered>,
    pub limits: limits::Counters,
    pub google: Mutex<Option<providers::CachedMetadata>>,
    pub http: reqwest::Client,
}
impl AccessKit {
    pub async fn new(
        pool: SqlitePool,
        config: AccessConfig,
        host: Arc<dyn Host>,
    ) -> Result<Self, AccessError> {
        let version: i64 = sqlx::query_scalar("SELECT version FROM access_meta")
            .fetch_one(&pool)
            .await?;
        if version != i64::from(SCHEMA_VERSION) {
            return Err(AccessError::unavailable());
        }
        let mut operations = BTreeMap::new();
        for op in host.operations() {
            if (!op.read_only && !config.mutating_scopes.contains(op.required_scope))
                || op.name.is_empty()
                || op.name.len() > 64
                || !op
                    .name
                    .bytes()
                    .all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'_')
                || op.required_scope.is_empty()
                || op.required_scope.len() > 64
                || !op
                    .required_scope
                    .bytes()
                    .all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b':' || b == b'-')
                || !op.input_schema.is_object()
                || op.input_schema.to_string().len() > 32768
                || has_remote_ref(&op.input_schema)
                || operations.contains_key(op.name)
                || operations.len() >= 128
            {
                return Err(AccessError::bad(
                    "invalid_registry",
                    "Invalid operation registry",
                ));
            }
            let validator = jsonschema::validator_for(&op.input_schema)
                .map_err(|_| AccessError::bad("invalid_registry", "Invalid input schema"))?;
            operations.insert(
                op.name,
                Registered {
                    operation: op,
                    validator,
                },
            );
        }
        // A scope that both reads and mutates would let a read credential mutate.
        if operations.values().any(|r: &Registered| {
            r.operation.read_only && config.mutating_scopes.contains(r.operation.required_scope)
        }) {
            return Err(AccessError::bad(
                "invalid_registry",
                "A mutating scope is also required by a read-only operation",
            ));
        }
        let http = reqwest::Client::builder()
            .timeout(Duration::from_secs(5))
            .redirect(reqwest::redirect::Policy::none())
            .user_agent("access-kit/0.1")
            .build()
            .map_err(|_| AccessError::unavailable())?;
        audit::maintain(&pool).await?;
        audit::prune(&pool).await?;
        let kit = Self(Arc::new(Inner {
            db: pool,
            config,
            host,
            operations,
            limits: limits::Counters::new(Duration::from_secs(60), 4096),
            google: Mutex::new(None),
            http,
        }));
        let weak = Arc::downgrade(&kit.0);
        tokio::spawn(async move {
            let minute = Duration::from_secs(60);
            let mut interval =
                tokio::time::interval_at(tokio::time::Instant::now() + minute, minute);
            let mut failing = false;
            for pass in 1u64.. {
                interval.tick().await;
                let Some(inner) = weak.upgrade() else { break };
                let mut result = audit::maintain(&inner.db).await;
                if result.is_ok() && pass % 60 == 0 {
                    result = audit::prune(&inner.db).await;
                }
                // Reported once per outage; the kit has no logger of its own.
                match result {
                    Ok(()) => failing = false,
                    Err(error) if !failing => {
                        eprintln!("access-kit: maintenance failed, retrying every minute: {error}");
                        failing = true;
                    }
                    Err(_) => {}
                }
            }
        });
        Ok(kit)
    }
    pub fn router(&self) -> Router {
        http::router(self.clone()).merge(mcp::router(self.clone()))
    }
    pub(crate) fn scopes(&self) -> Vec<String> {
        let mut scopes = self
            .0
            .operations
            .values()
            .map(|r| r.operation.required_scope.to_string())
            .collect::<Vec<_>>();
        scopes.sort();
        scopes.dedup();
        scopes
    }
    /// Known scopes only, without duplicates, in the order given.
    pub(crate) fn validate_scopes(
        &self,
        mut scopes: Vec<String>,
    ) -> Result<Vec<String>, AccessError> {
        let mut seen = HashSet::new();
        scopes.retain(|scope| seen.insert(scope.clone()));
        let allowed = self.scopes();
        if scopes.is_empty() || scopes.len() > 32 || scopes.iter().any(|v| !allowed.contains(v)) {
            return Err(AccessError::bad("invalid_scope", "Unknown or empty scopes"));
        }
        Ok(scopes)
    }
    /// Counts one hit for this identity; at most `max` per minute.
    pub(crate) fn rate(&self, name: &'static str, id: &str, max: u32) -> Result<(), AccessError> {
        if self.0.limits.hit(Instant::now(), &[(name, id, max)]) {
            Ok(())
        } else {
            Err(AccessError::rate_limited())
        }
    }
}
fn has_remote_ref(value: &Value) -> bool {
    match value {
        Value::Object(o) => o.iter().any(|(key, v)| {
            key == "$ref" && v.as_str().is_some_and(|s| !s.starts_with('#')) || has_remote_ref(v)
        }),
        Value::Array(a) => a.iter().any(has_remote_ref),
        _ => false,
    }
}
