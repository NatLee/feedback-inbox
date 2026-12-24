//! Fixed-window counters shared by the request limits and the login guard.
use std::{
    collections::HashMap,
    sync::{Mutex, MutexGuard, PoisonError},
    time::{Duration, Instant},
};

/// One counted bucket: namespace, identity and the hits allowed per window.
pub(crate) type Bucket<'a> = (&'static str, &'a str, u32);
type Namespaces = HashMap<&'static str, HashMap<String, Window>>;

struct Window {
    since: Instant,
    count: u32,
}

/// Bounded per namespace, so one flooded endpoint cannot crowd out another. A full
/// namespace forgets expired windows first, then the oldest; it is never cleared.
pub(crate) struct Counters {
    period: Duration,
    capacity: usize,
    namespaces: Mutex<Namespaces>,
}

impl Counters {
    pub fn new(period: Duration, capacity: usize) -> Self {
        Self {
            period,
            capacity,
            namespaces: Mutex::new(HashMap::new()),
        }
    }
    fn lock(&self) -> MutexGuard<'_, Namespaces> {
        self.namespaces
            .lock()
            .unwrap_or_else(PoisonError::into_inner)
    }
    fn live(&self, window: &Window, now: Instant) -> bool {
        now.duration_since(window.since) < self.period
    }
    fn full(&self, namespaces: &Namespaces, now: Instant, (name, id, max): Bucket<'_>) -> bool {
        namespaces
            .get(name)
            .and_then(|windows| windows.get(id))
            .is_some_and(|w| self.live(w, now) && w.count >= max)
    }
    /// Whether the bucket has no hit left; counts nothing.
    pub fn exhausted(&self, now: Instant, bucket: Bucket<'_>) -> bool {
        self.full(&self.lock(), now, bucket)
    }
    /// Counts one hit in every bucket, or in none of them when any is full.
    pub fn hit(&self, now: Instant, buckets: &[Bucket<'_>]) -> bool {
        let mut namespaces = self.lock();
        if buckets.iter().any(|b| self.full(&namespaces, now, *b)) {
            return false;
        }
        for (name, id, _) in buckets {
            let windows = namespaces.entry(name).or_default();
            match windows.get_mut(*id) {
                Some(w) if self.live(w, now) => w.count += 1,
                Some(w) => {
                    *w = Window {
                        since: now,
                        count: 1,
                    }
                }
                None => {
                    if windows.len() >= self.capacity {
                        self.evict(windows, now);
                    }
                    windows.insert(
                        (*id).to_owned(),
                        Window {
                            since: now,
                            count: 1,
                        },
                    );
                }
            }
        }
        true
    }
    fn evict(&self, windows: &mut HashMap<String, Window>, now: Instant) {
        windows.retain(|_, w| self.live(w, now));
        while windows.len() >= self.capacity {
            let Some(oldest) = windows
                .iter()
                .min_by_key(|(_, w)| w.since)
                .map(|(id, _)| id.clone())
            else {
                break;
            };
            windows.remove(&oldest);
        }
    }
    /// Takes back a hit counted at `at`, unless its window has already been replaced.
    pub fn release(&self, at: Instant, name: &'static str, id: &str) {
        if let Some(w) = self.lock().get_mut(name).and_then(|w| w.get_mut(id)) {
            if w.since <= at {
                w.count = w.count.saturating_sub(1);
            }
        }
    }
    pub fn clear(&self, name: &'static str, id: &str) {
        if let Some(windows) = self.lock().get_mut(name) {
            windows.remove(id);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    const PERIOD: Duration = Duration::from_secs(60);

    #[test]
    fn several_buckets_count_together_or_not_at_all() {
        let counters = Counters::new(PERIOD, 8);
        let now = Instant::now();
        assert!(counters.hit(now, &[("a", "x", 1), ("b", "x", 5)]));
        for _ in 0..10 {
            assert!(!counters.hit(now, &[("a", "x", 1), ("b", "x", 5)]));
        }
        assert!(
            !counters.exhausted(now, ("b", "x", 2)),
            "refusals are free elsewhere"
        );
        assert!(counters.hit(now + PERIOD, &[("a", "x", 1)]));
    }
    #[test]
    fn full_namespace_evicts_expired_then_oldest_only() {
        let counters = Counters::new(PERIOD, 3);
        let start = Instant::now();
        let at = |s| start + Duration::from_secs(s);
        for (second, id) in [(0, "expired"), (30, "old"), (40, "new")] {
            assert!(counters.hit(at(second), &[("n", id, 1)]));
        }
        assert!(counters.hit(at(61), &[("n", "fourth", 1)]));
        assert!(counters.exhausted(at(61), ("n", "old", 1)));
        assert!(counters.hit(at(62), &[("n", "fifth", 1)]));
        assert!(!counters.exhausted(at(62), ("n", "old", 1)));
        assert!(counters.exhausted(at(62), ("n", "new", 1)));
        assert!(
            counters.exhausted(at(62), ("n", "fourth", 1)),
            "never cleared wholesale"
        );
    }
    #[test]
    fn counts_survive_a_poisoned_lock() {
        let counters = Counters::new(PERIOD, 8);
        let now = Instant::now();
        assert!(counters.hit(now, &[("n", "x", 2)]));
        let failed = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| {
            let _held = counters.lock();
            panic!("a request failed while holding the lock");
        }));
        assert!(failed.is_err());
        assert!(counters.hit(now, &[("n", "x", 2)]));
        assert!(!counters.hit(now, &[("n", "x", 2)]), "still limited");
        counters.clear("n", "x");
        assert!(counters.hit(now, &[("n", "x", 2)]));
    }
    #[test]
    fn release_ignores_a_window_that_started_later() {
        let counters = Counters::new(PERIOD, 8);
        let start = Instant::now();
        assert!(counters.hit(start, &[("n", "x", 1)]));
        assert!(counters.hit(start + PERIOD, &[("n", "x", 1)]));
        counters.release(start, "n", "x");
        assert!(counters.exhausted(start + PERIOD, ("n", "x", 1)));
        counters.release(start + PERIOD, "n", "x");
        assert!(!counters.exhausted(start + PERIOD, ("n", "x", 1)));
    }
}
