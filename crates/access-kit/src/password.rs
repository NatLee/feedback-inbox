//! Password hashing and the login guard shared by every host.
use crate::{client::ClientAddr, crypto, limits::Counters, AccessError};
use argon2::{
    password_hash::{PasswordHash, PasswordHasher, PasswordVerifier, SaltString},
    Argon2,
};
use rand_core::OsRng;
use std::time::{Duration, Instant};
use tokio::sync::Semaphore;

const FAILURES_PER_ACCOUNT: u32 = 5;
const FAILURES_PER_CLIENT: u32 = 30;
const WINDOW: Duration = Duration::from_secs(5 * 60);
const TRACKED: usize = 10_000;

/// Each Argon2 run holds about 19 MiB, so the whole process shares a few slots.
static SLOTS: Semaphore = Semaphore::const_new(4);

async fn run<T: Send + 'static>(
    work: impl FnOnce() -> T + Send + 'static,
) -> Result<T, AccessError> {
    let slot = SLOTS
        .acquire()
        .await
        .map_err(|_| AccessError::unavailable())?;
    // The slot moves into the task: a cancelled request must not free it early,
    // because the blocking work itself cannot be cancelled.
    tokio::task::spawn_blocking(move || {
        let _slot = slot;
        work()
    })
    .await
    .map_err(|_| AccessError::unavailable())
}
fn hash(password: &str) -> Result<String, AccessError> {
    Argon2::default()
        .hash_password(password.as_bytes(), &SaltString::generate(&mut OsRng))
        .map(|v| v.to_string())
        .map_err(|_| AccessError::unavailable())
}
/// Argon2 hash of a new password. Length rules belong to the caller.
pub async fn hash_password(password: String) -> Result<String, AccessError> {
    run(move || hash(&password)).await?
}
async fn verify_password(password: String, stored: Option<String>) -> Result<bool, AccessError> {
    run(move || match stored {
        Some(stored) => PasswordHash::new(&stored).is_ok_and(|parsed| {
            Argon2::default()
                .verify_password(password.as_bytes(), &parsed)
                .is_ok()
        }),
        None => {
            // Same cost as a real check, so timing does not reveal which accounts exist.
            let _ = hash(&password);
            false
        }
    })
    .await
}

/// Limits password guessing: 5 failures per client and account and 30 per client, each
/// per 5 minutes. There is no account-only limit, which would let anyone lock out a
/// known account. Keep one guard in the host state for every password check.
pub struct LoginGuard(Counters);
impl Default for LoginGuard {
    fn default() -> Self {
        Self(Counters::new(WINDOW, TRACKED))
    }
}
impl LoginGuard {
    /// Counts the attempt before any hashing, so concurrent guesses cannot pass the
    /// limit together. Fails with 429 `login_limited`.
    pub fn attempt(
        &self,
        client: ClientAddr,
        username: &str,
    ) -> Result<LoginAttempt<'_>, AccessError> {
        self.attempt_at(client, username, Instant::now())
    }
    fn attempt_at(
        &self,
        client: ClientAddr,
        username: &str,
        at: Instant,
    ) -> Result<LoginAttempt<'_>, AccessError> {
        let client = client.rate_key();
        // Hashed: the caller controls the length of the name.
        let account = crypto::hash(&format!("{client}\n{}", username.trim().to_lowercase()));
        if !self.0.hit(
            at,
            &[
                ("account", &account, FAILURES_PER_ACCOUNT),
                ("client", &client, FAILURES_PER_CLIENT),
            ],
        ) {
            return Err(AccessError::new(
                axum::http::StatusCode::TOO_MANY_REQUESTS,
                "login_limited",
                "Too many failed sign-in attempts",
            ));
        }
        Ok(LoginAttempt {
            guard: self,
            at,
            client,
            account,
        })
    }
}

/// One counted attempt. It stays counted unless `verify` accepts the password, so a
/// cancelled request or an internal error counts as a failure.
#[must_use = "an attempt counts as a failure until verify() accepts the password"]
pub struct LoginAttempt<'a> {
    guard: &'a LoginGuard,
    at: Instant,
    client: String,
    account: String,
}
impl LoginAttempt<'_> {
    /// Checks the password. Pass `None` when the account does not exist or has no
    /// password login: the answer is `false` after the same amount of work. A correct
    /// password forgives the account's failures and takes back this attempt only from
    /// the client total, so an attacker's own account does not reset it.
    pub async fn verify(
        self,
        password: String,
        stored: Option<String>,
    ) -> Result<bool, AccessError> {
        let accepted = verify_password(password, stored).await?;
        if accepted {
            self.guard.0.clear("account", &self.account);
            self.guard.0.release(self.at, "client", &self.client);
        }
        Ok(accepted)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::client::ClientResolver;
    use axum::http::HeaderMap;
    use std::sync::{
        atomic::{AtomicUsize, Ordering},
        mpsc, Arc,
    };

    fn client(ip: &str) -> ClientAddr {
        ClientResolver::default().resolve(
            &HeaderMap::new(),
            Some(format!("{ip}:1000").parse().unwrap()),
        )
    }

    #[tokio::test]
    async fn hashes_verify_and_missing_accounts_never_do() {
        let stored = hash_password("correct horse".into()).await.unwrap();
        assert!(stored.starts_with("$argon2"));
        let check = |password: &str, stored: Option<String>| {
            let password = password.to_owned();
            async move { verify_password(password, stored).await.unwrap() }
        };
        assert!(check("correct horse", Some(stored.clone())).await);
        assert!(!check("wrong", Some(stored)).await);
        assert!(!check("anything", Some("not a hash".into())).await);
        assert!(!check("anything", None).await);
    }

    #[test]
    fn five_failures_lock_one_client_and_account_only() {
        let guard = LoginGuard::default();
        let now = Instant::now();
        for name in ["amy", "Amy", " AMY ", "amy", "amy"] {
            assert!(guard.attempt_at(client("192.0.2.1"), name, now).is_ok());
        }
        let error = guard
            .attempt_at(client("192.0.2.1"), "amy", now)
            .err()
            .unwrap();
        assert_eq!(
            (error.status().as_u16(), error.code()),
            (429, "login_limited")
        );
        assert!(guard.attempt_at(client("192.0.2.1"), "bob", now).is_ok());
        assert!(
            guard.attempt_at(client("192.0.2.2"), "amy", now).is_ok(),
            "another client can still sign in to the attacked account"
        );
        assert!(guard
            .attempt_at(client("192.0.2.1"), "amy", now + WINDOW)
            .is_ok());
    }

    #[test]
    fn changing_usernames_is_capped_per_client() {
        let guard = LoginGuard::default();
        let now = Instant::now();
        let allowed = (0..100)
            .filter(|n| {
                guard
                    .attempt_at(client("192.0.2.1"), &format!("user{n}"), now)
                    .is_ok()
            })
            .count();
        assert_eq!(allowed, FAILURES_PER_CLIENT as usize);
        assert!(guard.attempt_at(client("192.0.2.2"), "user1", now).is_ok());
    }

    #[tokio::test]
    async fn success_forgives_the_account_but_not_the_client_total() {
        let guard = LoginGuard::default();
        let stored = hash_password("test-password-123".into()).await.unwrap();
        let from = client("192.0.2.1");
        for n in 0..FAILURES_PER_CLIENT - 1 {
            let _ = guard.attempt(from, &format!("user{n}")).unwrap();
        }
        for _ in 0..6 {
            let attempt = guard.attempt(from, "own").unwrap();
            assert!(attempt
                .verify("test-password-123".into(), Some(stored.clone()))
                .await
                .unwrap());
        }
        let _ = guard.attempt(from, "last").unwrap();
        assert!(guard.attempt(from, "own").is_err());
    }

    #[tokio::test(flavor = "multi_thread")]
    async fn concurrent_guesses_cannot_pass_the_limit_together() {
        let guard = Arc::new(LoginGuard::default());
        let stored = hash_password("test-password-123".into()).await.unwrap();
        let tasks = (0..40)
            .map(|_| {
                let (guard, stored) = (guard.clone(), stored.clone());
                tokio::spawn(async move {
                    match guard.attempt(client("192.0.2.1"), "amy") {
                        Ok(attempt) => {
                            assert!(!attempt.verify("wrong".into(), Some(stored)).await.unwrap());
                            true
                        }
                        Err(_) => false,
                    }
                })
            })
            .collect::<Vec<_>>();
        let mut checked = 0;
        for task in tasks {
            checked += usize::from(task.await.unwrap());
        }
        assert_eq!(checked, FAILURES_PER_ACCOUNT as usize);
    }

    #[tokio::test]
    async fn a_cancelled_attempt_stays_counted() {
        let guard = LoginGuard::default();
        for _ in 0..FAILURES_PER_ACCOUNT {
            let attempt = guard.attempt(client("192.0.2.1"), "amy").unwrap();
            drop(attempt.verify("test-password-123".into(), None));
        }
        assert!(guard.attempt(client("192.0.2.1"), "amy").is_err());
    }

    /// One test, because the slots are process-wide: cap first, then cancellation.
    #[tokio::test(flavor = "multi_thread", worker_threads = 2)]
    async fn hashing_slots_are_capped_even_after_cancellation() {
        let running = Arc::new(AtomicUsize::new(0));
        let peak = Arc::new(AtomicUsize::new(0));
        let (release, wait) = mpsc::channel::<()>();
        let wait = Arc::new(std::sync::Mutex::new(wait));
        let job = || {
            let (running, peak, wait) = (running.clone(), peak.clone(), wait.clone());
            run(move || {
                peak.fetch_max(running.fetch_add(1, Ordering::SeqCst) + 1, Ordering::SeqCst);
                let _ = wait.lock().unwrap().recv();
                running.fetch_sub(1, Ordering::SeqCst);
            })
        };
        let tasks = (0..12).map(|_| tokio::spawn(job())).collect::<Vec<_>>();
        while running.load(Ordering::SeqCst) < 4 {
            tokio::time::sleep(Duration::from_millis(5)).await;
        }
        for task in &tasks {
            task.abort();
        }
        for task in tasks {
            let _ = task.await;
        }
        let next = tokio::spawn(job());
        tokio::time::sleep(Duration::from_millis(50)).await;
        assert_eq!(
            running.load(Ordering::SeqCst),
            4,
            "the slots are still held"
        );
        for _ in 0..5 {
            release.send(()).unwrap();
        }
        next.await.unwrap().unwrap();
        assert_eq!(peak.load(Ordering::SeqCst), 4);
    }
}
