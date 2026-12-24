//! Who sent a request: the socket peer, or the address reported by trusted proxies.
use crate::{AccessError, AccessKit};
use axum::{
    extract::{ConnectInfo, FromRequestParts},
    http::{request::Parts, Extensions, HeaderMap},
};
use std::{
    convert::Infallible,
    fmt,
    net::{IpAddr, Ipv6Addr, SocketAddr},
};

const MAX_TRUSTED_PROXIES: usize = 8;

/// Resolves the client address behind a fixed number of trusted proxies.
///
/// Every trusted proxy must append its own peer to `X-Forwarded-For`, so with `n`
/// proxies the client is the `n`-th entry from the right and anything a client sent
/// itself stays further left. Zero (the default) ignores the header.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct ClientResolver {
    trusted_proxies: usize,
}
impl ClientResolver {
    pub fn new(trusted_proxies: usize) -> Result<Self, AccessError> {
        if trusted_proxies > MAX_TRUSTED_PROXIES {
            return Err(invalid_configuration());
        }
        Ok(Self { trusted_proxies })
    }
    /// Reads `ACCESS_TRUSTED_PROXIES`; unset or blank means 0.
    pub fn from_env() -> Result<Self, AccessError> {
        match std::env::var("ACCESS_TRUSTED_PROXIES") {
            Err(std::env::VarError::NotPresent) => Ok(Self::default()),
            Ok(value) => Self::parse(&value),
            Err(_) => Err(invalid_configuration()),
        }
    }
    fn parse(value: &str) -> Result<Self, AccessError> {
        match value.trim() {
            "" => Ok(Self::default()),
            number => Self::new(number.parse().map_err(|_| invalid_configuration())?),
        }
    }
    /// Falls back to the socket peer when the header has too few entries or the
    /// selected entry is not an address.
    pub fn resolve(&self, headers: &HeaderMap, peer: Option<SocketAddr>) -> ClientAddr {
        let forwarded = self
            .trusted_proxies
            .checked_sub(1)
            .and_then(|skip| {
                // Bytes, not text: a junk entry from the client must not hide the
                // entries that the proxies appended to the same line.
                headers
                    .get_all("x-forwarded-for")
                    .iter()
                    .rev()
                    .flat_map(|line| line.as_bytes().rsplit(|b| *b == b','))
                    .nth(skip)
            })
            .and_then(|entry| std::str::from_utf8(entry).ok())
            .and_then(|entry| address(entry.trim()));
        ClientAddr(
            forwarded
                .or(peer.map(|p| p.ip()))
                .map(|ip| ip.to_canonical()),
        )
    }
}
fn invalid_configuration() -> AccessError {
    AccessError::bad(
        "invalid_configuration",
        "ACCESS_TRUSTED_PROXIES must be a whole number from 0 to 8",
    )
}
/// Some proxies append the port as well.
fn address(entry: &str) -> Option<IpAddr> {
    entry
        .parse::<IpAddr>()
        .ok()
        .or_else(|| entry.parse::<SocketAddr>().ok().map(|a| a.ip()))
}

/// A resolved client address; IPv4-mapped IPv6 is already normalised to IPv4.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct ClientAddr(Option<IpAddr>);
impl ClientAddr {
    /// `None` only when the server runs without `ConnectInfo<SocketAddr>`.
    pub fn ip(&self) -> Option<IpAddr> {
        self.0
    }
    /// Identity for rate limits: an IPv4 address, or the /64 of an IPv6 address.
    pub fn rate_key(&self) -> String {
        match self.0 {
            Some(IpAddr::V4(ip)) => ip.to_string(),
            Some(IpAddr::V6(ip)) => {
                let [a, b, c, d, ..] = ip.segments();
                format!("{}/64", Ipv6Addr::new(a, b, c, d, 0, 0, 0, 0))
            }
            None => "unknown".into(),
        }
    }
}
/// The address, or an empty string when it is unknown.
impl fmt::Display for ClientAddr {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match &self.0 {
            Some(ip) => fmt::Display::fmt(ip, f),
            None => Ok(()),
        }
    }
}

/// The socket peer that `into_make_service_with_connect_info::<SocketAddr>()` recorded.
pub fn socket_peer(extensions: &Extensions) -> Option<SocketAddr> {
    extensions
        .get::<ConnectInfo<SocketAddr>>()
        .map(|info| info.0)
}

/// Whether the request came straight from this machine: a loopback socket peer and no
/// forwarding header. A same-host proxy that adds none of these headers is not detected.
pub fn is_direct_loopback(headers: &HeaderMap, peer: Option<SocketAddr>) -> bool {
    peer.is_some_and(|p| p.ip().to_canonical().is_loopback())
        && !["x-forwarded-for", "forwarded", "x-real-ip"]
            .iter()
            .any(|name| headers.contains_key(*name))
}

impl AccessKit {
    pub(crate) fn client(&self, headers: &HeaderMap, extensions: &Extensions) -> ClientAddr {
        self.0
            .config
            .clients
            .resolve(headers, socket_peer(extensions))
    }
}
impl FromRequestParts<AccessKit> for ClientAddr {
    type Rejection = Infallible;
    async fn from_request_parts(parts: &mut Parts, kit: &AccessKit) -> Result<Self, Infallible> {
        Ok(kit.client(&parts.headers, &parts.extensions))
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use axum::http::HeaderValue;

    fn forwarded(lines: &[&[u8]]) -> HeaderMap {
        let mut headers = HeaderMap::new();
        for line in lines {
            headers.append("x-forwarded-for", HeaderValue::from_bytes(line).unwrap());
        }
        headers
    }
    fn resolve(proxies: usize, lines: &[&[u8]]) -> String {
        ClientResolver::new(proxies)
            .unwrap()
            .resolve(&forwarded(lines), Some("172.18.0.5:4000".parse().unwrap()))
            .to_string()
    }

    #[test]
    fn configuration_accepts_small_whole_numbers_only() {
        for (value, expected) in [("", 0), (" ", 0), ("0", 0), (" 2 ", 2), ("8", 8)] {
            assert_eq!(
                ClientResolver::parse(value).unwrap().trusted_proxies,
                expected
            );
        }
        for value in ["-1", "9", "1.5", "true", "one", "99999999999999999999"] {
            assert_eq!(
                ClientResolver::parse(value).unwrap_err().code(),
                "invalid_configuration",
                "{value}"
            );
        }
    }
    #[test]
    fn the_client_is_the_nth_entry_from_the_right() {
        assert_eq!(resolve(0, &[b"203.0.113.9"]), "172.18.0.5");
        assert_eq!(resolve(1, &[b"203.0.113.9"]), "203.0.113.9");
        assert_eq!(resolve(1, &[b"1.1.1.1, 203.0.113.9"]), "203.0.113.9");
        assert_eq!(
            resolve(2, &[b"1.1.1.1, 203.0.113.9, 10.0.0.2"]),
            "203.0.113.9"
        );
        assert_eq!(
            resolve(2, &[b"1.1.1.1", b"203.0.113.9", b"10.0.0.2"]),
            "203.0.113.9",
            "header lines join in order"
        );
        assert_eq!(resolve(1, &[b"203.0.113.9:51000"]), "203.0.113.9");
        assert_eq!(resolve(1, &[b"[2001:db8::1]:443"]), "2001:db8::1");
        assert_eq!(resolve(1, &[b"::ffff:203.0.113.9"]), "203.0.113.9");
    }
    #[test]
    fn missing_or_unparsable_entries_fall_back_to_the_socket_peer() {
        assert_eq!(resolve(1, &[]), "172.18.0.5");
        assert_eq!(resolve(2, &[b"203.0.113.9"]), "172.18.0.5");
        assert_eq!(resolve(1, &[b"1.1.1.1, unknown"]), "172.18.0.5");
        assert_eq!(resolve(1, &[b"1.1.1.1,"]), "172.18.0.5");
    }
    #[test]
    fn junk_sent_by_the_client_never_hides_the_appended_entry() {
        assert_eq!(resolve(1, &[b"\xff\xfe, 203.0.113.9"]), "203.0.113.9");
        assert_eq!(resolve(1, &[b",,,, 203.0.113.9"]), "203.0.113.9");
    }
    #[test]
    fn rate_keys_group_an_ipv6_network() {
        let key = |ip: &str| ClientAddr(Some(ip.parse().unwrap())).rate_key();
        assert_eq!(key("203.0.113.9"), "203.0.113.9");
        assert_eq!(key("2001:db8:1:2::1"), "2001:db8:1:2::/64");
        assert_eq!(key("2001:db8:1:2::1"), key("2001:db8:1:2:ffff::9"));
        assert_ne!(key("2001:db8:1:2::1"), key("2001:db8:1:3::1"));
    }
    #[test]
    fn direct_loopback_excludes_every_forwarded_request() {
        let peer = |value: &str| Some(value.parse().unwrap());
        for local in ["127.0.0.1:1", "[::1]:1", "[::ffff:127.0.0.1]:1"] {
            assert!(is_direct_loopback(&HeaderMap::new(), peer(local)));
            for name in ["x-forwarded-for", "forwarded", "x-real-ip"] {
                let mut headers = HeaderMap::new();
                headers.insert(name, HeaderValue::from_static("127.0.0.1"));
                assert!(!is_direct_loopback(&headers, peer(local)), "{name}");
            }
        }
        assert!(!is_direct_loopback(&HeaderMap::new(), peer("10.0.0.1:1")));
        assert!(!is_direct_loopback(&HeaderMap::new(), None));
    }
}
