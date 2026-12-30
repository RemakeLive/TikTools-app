//! Network scope checks. A blocked destination and an allowed origin have
//! different trust requirements, even when both involve local addresses.
use std::net::IpAddr;
use url::Url;

fn loopback_name(name: &str) -> bool {
    name == "localhost" || name.ends_with(".localhost")
}

pub fn is_loopback_host(host: &str) -> bool {
    let name = host.trim_matches(['[', ']']).to_ascii_lowercase();
    loopback_name(&name) || name.parse::<IpAddr>().is_ok_and(|ip| ip.is_loopback())
}

/// Core and collaboration require explicit permission for private targets.
pub fn is_private_host(host: &str) -> bool {
    let name = host.trim_matches(['[', ']']).to_ascii_lowercase();
    loopback_name(&name)
        || name.ends_with(".local")
        || name.parse::<IpAddr>().is_ok_and(is_private_ip)
}

pub fn is_private_ip(ip: IpAddr) -> bool {
    match ip.to_canonical() {
        IpAddr::V4(ip) => {
            let [first, second, ..] = ip.octets();
            ip.is_private()
                || ip.is_loopback()
                || ip.is_link_local()
                || first == 0
                || (first == 100 && (64..=127).contains(&second))
        }
        IpAddr::V6(ip) => {
            ip.is_loopback()
                || ip.is_unspecified()
                || ip.is_unique_local()
                || ip.is_unicast_link_local()
        }
    }
}

/// Approved requests also exclude multicast and broadcast destinations.
pub fn is_restricted_destination(ip: IpAddr) -> bool {
    let ip = ip.to_canonical();
    is_private_ip(ip) || ip.is_multicast() || matches!(ip, IpAddr::V4(v4) if v4.is_broadcast())
}

/// Plaintext collaboration origins require a narrower scope than the
/// private-target denylist. A blocked address need not be a trusted origin.
pub fn is_local_origin(url: &Url) -> bool {
    match url.host() {
        Some(url::Host::Domain(host)) => loopback_name(host),
        Some(url::Host::Ipv4(ip)) => ip.is_private() || ip.is_loopback() || ip.is_link_local(),
        Some(url::Host::Ipv6(ip)) => {
            ip.is_loopback() || ip.is_unique_local() || ip.is_unicast_link_local()
        }
        None => false,
    }
}

/// Uploads permit HTTP only for literal loopback addresses.
pub fn is_loopback_literal(url: &Url) -> bool {
    match url.host() {
        Some(url::Host::Ipv4(ip)) => ip.is_loopback(),
        Some(url::Host::Ipv6(ip)) => ip.is_loopback(),
        _ => false,
    }
}

/// Only the canonical loopback endpoints can serve a cloud origin over HTTP.
pub fn is_cloud_loopback(url: &Url) -> bool {
    matches!(url.host_str(), Some("127.0.0.1" | "[::1]"))
}

/// The desktop development server accepts exact localhost and loopback IPs.
/// Subdomains are reserved for packaged content.
pub fn is_loopback_url(url: &Url) -> bool {
    url.host_str()
        .is_some_and(|host| host.eq_ignore_ascii_case("localhost"))
        || is_loopback_literal(url)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn requiring_private_network_permission_does_not_grant_http_access() {
        for host in [
            "printer.local",
            "0.1.2.3",
            "100.64.0.1",
            "[::]",
            "[::ffff:127.0.0.1]",
        ] {
            let url = Url::parse(&format!("http://{host}/")).unwrap();
            assert!(is_private_host(host), "{host}");
            assert!(!is_local_origin(&url), "{host}");
        }
        for host in [
            "app.localhost",
            "127.0.0.2",
            "192.168.1.1",
            "[::1]",
            "[fd00::1]",
        ] {
            let url = Url::parse(&format!("http://{host}/")).unwrap();
            assert!(is_local_origin(&url), "{host}");
        }
    }

    #[test]
    fn private_targets_and_trusted_origins_have_distinct_scopes() {
        // Host, private, integration loopback, desktop, upload, cloud.
        for (host, private, integration, desktop, upload, cloud) in [
            ("localhost", true, true, true, false, false),
            ("app.localhost", true, true, false, false, false),
            ("printer.local", true, false, false, false, false),
            ("127.0.0.1", true, true, true, true, true),
            ("127.0.0.2", true, true, true, true, false),
            ("[::1]", true, true, true, true, true),
            ("[::]", true, false, false, false, false),
            ("[::ffff:127.0.0.1]", true, false, false, false, false),
            ("[fd00::1]", true, false, false, false, false),
            ("[fe80::1]", true, false, false, false, false),
            ("0.5.6.7", true, false, false, false, false),
            ("10.0.0.1", true, false, false, false, false),
            ("100.63.255.255", false, false, false, false, false),
            ("100.64.0.0", true, false, false, false, false),
            ("100.127.255.255", true, false, false, false, false),
            ("100.128.0.0", false, false, false, false, false),
            ("example.org", false, false, false, false, false),
        ] {
            let url = Url::parse(&format!("http://{host}/")).unwrap();
            assert_eq!(is_private_host(host), private, "{host}");
            assert_eq!(is_loopback_host(host), integration, "{host}");
            assert_eq!(is_loopback_url(&url), desktop, "{host}");
            assert_eq!(is_loopback_literal(&url), upload, "{host}");
            assert_eq!(is_cloud_loopback(&url), cloud, "{host}");
        }
    }
}
