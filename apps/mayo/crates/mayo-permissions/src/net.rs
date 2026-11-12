//! Una petición de red, antes de salir: la URL normalizada y la clase de su
//! destino, sin resolver nombres ni abrir sockets (`docs/FASE5.md` §1.2,
//! §1.6).
//!
//! [`target`] parsea con el crate `url` (WHATWG, igual que un navegador:
//! `2130706433`, `0x7f.1` y `0177.0.0.1` son `127.0.0.1`; `%xx` y Unicode en
//! el host se decodifican y pasan a punycode) y niega antes de mirar reglas
//! lo que nunca se pide ([`NetDeny`], regla N0): esquema que no es
//! `http(s)`, usuario o clave en la URL, puertos prohibidos por Fetch,
//! metadatos de nube y direcciones reservadas.
//!
//! La tabla de IPs es una copia a mano del *IANA IPv4/IPv6 Special-Purpose
//! Address Registry*, consultado el 2026-11-11. En IPv6 solo `2000::/3`
//! puede ser pública (lista permitida); en IPv4 un bloque especial nuevo de
//! IANA se vería público hasta actualizar esta tabla (R27): se revisa con la
//! PSL, con el mismo procedimiento.

use std::fmt;
use std::net::{IpAddr, Ipv4Addr, Ipv6Addr};

use url::{Host, Url};

/// Quién hace la petición: decide si el `#fragmento` sale del equipo.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum NetVia {
    /// `web_fetch`, `web_search`, redirecciones de `mayo-web`: HTTP no
    /// manda el fragmento.
    Http,
    /// El navegador: el JavaScript de la página lee el fragmento.
    Browser,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum NetScheme {
    Http,
    Https,
}

/// Qué hace la petición con el destino.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum NetMethod {
    /// `GET`/`HEAD`.
    Read,
    /// Clic, escribir, desplazar con efectos.
    Interact,
    /// Enviar un formulario.
    Submit,
}

/// Lo que se sabe del destino sin resolver nombres.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum HostClass {
    Public,
    Loopback,
    Private,
    LinkLocal,
    Metadata,
    Reserved,
    /// Un nombre de dominio público: se decide al resolver (`mayo-web`).
    Unresolved,
}

/// Por qué N0 niega una petición. Ni el modo ni una aprobación la abren.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum NetDenyKind {
    Scheme,
    Credentials,
    BadPort,
    Metadata,
    Reserved,
    Unparsable,
}

/// Una petición que no sale nunca (regla N0). El texto no lleva la URL.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct NetDeny {
    pub kind: NetDenyKind,
}

impl NetDeny {
    pub fn reason(&self) -> &'static str {
        match self.kind {
            NetDenyKind::Scheme => "solo se permiten direcciones http:// y https://",
            NetDenyKind::Credentials => "la dirección lleva usuario o clave",
            NetDenyKind::BadPort => "ese puerto está prohibido para peticiones web",
            NetDenyKind::Metadata => "es el servicio de metadatos de la nube",
            NetDenyKind::Reserved => "es una dirección reservada (no es un destino de internet)",
            NetDenyKind::Unparsable => "la dirección no es una URL válida",
        }
    }
}

impl fmt::Display for NetDeny {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str(self.reason())
    }
}

impl std::error::Error for NetDeny {}

/// Una petición ya normalizada y clasificada. Solo la crea [`target`].
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct NetTarget {
    /// Lo que viaja en la petición HTTP: esquema y host en minúsculas,
    /// punycode, sin punto final, sin usuario ni clave, sin puerto por
    /// defecto, sin `#fragmento`. Ruta y consulta tal cual.
    pub url: String,
    /// El fragmento, aparte: no viaja por HTTP, pero la página lo lee
    /// (§1.6, «Fragmentos»). Sin el `#`.
    pub fragment: Option<String>,
    pub via: NetVia,
    pub scheme: NetScheme,
    /// Normalizado; una IPv6 va entre corchetes (`[::1]`), igual que en la URL.
    pub host: String,
    pub port: u16,
    pub class: HostClass,
    pub method: NetMethod,
}

impl NetTarget {
    /// La IP del host, si es una IP literal.
    pub fn ip(&self) -> Option<IpAddr> {
        let bare = self.host.strip_prefix('[').and_then(|h| h.strip_suffix(']'));
        bare.unwrap_or(&self.host).parse().ok()
    }

    /// La URL tal como sale del equipo: con fragmento si la pide el
    /// navegador.
    pub fn full_url(&self) -> String {
        match (&self.fragment, self.via) {
            (Some(fragment), NetVia::Browser) => format!("{}#{fragment}", self.url),
            _ => self.url.clone(),
        }
    }
}

/// Puertos prohibidos por el estándar Fetch («bad port»).
const BAD_PORTS: &[u16] = &[
    0, 1, 7, 9, 11, 13, 15, 17, 19, 20, 21, 22, 23, 25, 37, 42, 43, 53, 69, 77, 79, 87, 95, 101,
    102, 103, 104, 109, 110, 111, 113, 115, 117, 119, 123, 135, 137, 139, 143, 161, 179, 389, 427,
    465, 512, 513, 514, 515, 526, 530, 531, 532, 540, 548, 554, 556, 563, 587, 601, 636, 989, 990,
    993, 995, 1719, 1720, 1723, 2049, 3659, 4045, 4190, 5060, 5061, 6000, 6566, 6665, 6666, 6667,
    6668, 6669, 6679, 6697, 10080,
];

/// Parsea, normaliza y clasifica una URL. Lo que N0 niega sale como
/// [`NetDeny`]; todo lo demás pasa a las reglas.
pub fn target(raw: &str, via: NetVia, method: NetMethod) -> Result<NetTarget, NetDeny> {
    let deny = |kind| NetDeny { kind };
    let mut url = Url::parse(raw).map_err(|_| deny(NetDenyKind::Unparsable))?;

    let scheme = match url.scheme() {
        "http" => NetScheme::Http,
        "https" => NetScheme::Https,
        _ => return Err(deny(NetDenyKind::Scheme)),
    };
    if !url.username().is_empty() || url.password().is_some() {
        return Err(deny(NetDenyKind::Credentials));
    }

    let (host, class) = match url.host() {
        Some(Host::Ipv4(ip)) => (ip.to_string(), classify_ipv4(ip)),
        Some(Host::Ipv6(ip)) => match ip.to_ipv4_mapped() {
            // `::ffff:a.b.c.d` es la misma máquina que `a.b.c.d`.
            Some(v4) => (v4.to_string(), classify_ipv4(v4)),
            None => (format!("[{ip}]"), classify_ipv6(ip)),
        },
        Some(Host::Domain(name)) => {
            let name = name.trim_end_matches('.');
            if name.is_empty() || name.split('.').any(str::is_empty) {
                return Err(deny(NetDenyKind::Unparsable));
            }
            (name.to_owned(), classify_name(name))
        }
        None => return Err(deny(NetDenyKind::Unparsable)),
    };
    match class {
        HostClass::Metadata => return Err(deny(NetDenyKind::Metadata)),
        HostClass::Reserved => return Err(deny(NetDenyKind::Reserved)),
        _ => {}
    }

    let port = url.port_or_known_default().ok_or(deny(NetDenyKind::Unparsable))?;
    if BAD_PORTS.contains(&port) {
        return Err(deny(NetDenyKind::BadPort));
    }

    if url.host_str() != Some(host.as_str()) {
        url.set_host(Some(&host)).map_err(|_| deny(NetDenyKind::Unparsable))?;
    }
    let fragment = url.fragment().map(str::to_owned);
    url.set_fragment(None);

    Ok(NetTarget { url: url.into(), fragment, via, scheme, host, port, class, method })
}

/// La clase de una IP (también la que devuelva una resolución, en `mayo-web`).
pub fn classify_ip(ip: IpAddr) -> HostClass {
    match ip {
        IpAddr::V4(v4) => classify_ipv4(v4),
        IpAddr::V6(v6) => classify_ipv6(v6),
    }
}

fn in_v4(ip: Ipv4Addr, net: [u8; 4], prefix: u32) -> bool {
    let mask = if prefix == 0 { 0 } else { u32::MAX << (32 - prefix) };
    u32::from(ip) & mask == u32::from(Ipv4Addr::from(net)) & mask
}

fn in_v6(ip: Ipv6Addr, net: Ipv6Addr, prefix: u32) -> bool {
    let mask = if prefix == 0 { 0 } else { u128::MAX << (128 - prefix) };
    u128::from(ip) & mask == u128::from(net) & mask
}

const METADATA_V4: &[[u8; 4]] = &[[169, 254, 169, 254], [169, 254, 170, 2], [100, 100, 100, 200]];

const RESERVED_V4: &[([u8; 4], u32)] = &[
    ([0, 0, 0, 0], 8),
    ([192, 0, 0, 0], 24),
    ([192, 0, 2, 0], 24),
    ([192, 88, 99, 0], 24),
    ([198, 18, 0, 0], 15),
    ([198, 51, 100, 0], 24),
    ([203, 0, 113, 0], 24),
    ([224, 0, 0, 0], 4),
    ([240, 0, 0, 0], 4),
];

const PRIVATE_V4: &[([u8; 4], u32)] =
    &[([10, 0, 0, 0], 8), ([172, 16, 0, 0], 12), ([192, 168, 0, 0], 16), ([100, 64, 0, 0], 10)];

fn classify_ipv4(ip: Ipv4Addr) -> HostClass {
    if METADATA_V4.iter().any(|m| ip.octets() == *m) {
        HostClass::Metadata
    } else if in_v4(ip, [127, 0, 0, 0], 8) {
        HostClass::Loopback
    } else if RESERVED_V4.iter().any(|(net, p)| in_v4(ip, *net, *p)) {
        HostClass::Reserved
    } else if PRIVATE_V4.iter().any(|(net, p)| in_v4(ip, *net, *p)) {
        HostClass::Private
    } else if in_v4(ip, [169, 254, 0, 0], 16) {
        HostClass::LinkLocal
    } else {
        HostClass::Public
    }
}

const fn v6(segments: [u16; 8]) -> Ipv6Addr {
    let [a, b, c, d, e, f, g, h] = segments;
    Ipv6Addr::new(a, b, c, d, e, f, g, h)
}

const METADATA_V6: Ipv6Addr = v6([0xfd00, 0xec2, 0, 0, 0, 0, 0, 0x254]);

const RESERVED_V6: &[(Ipv6Addr, u32)] = &[
    (v6([0x100, 0, 0, 0, 0, 0, 0, 0]), 64),
    (v6([0x2001, 0, 0, 0, 0, 0, 0, 0]), 23),
    (v6([0x2001, 0xdb8, 0, 0, 0, 0, 0, 0]), 32),
    (v6([0x3fff, 0, 0, 0, 0, 0, 0, 0]), 20),
    (v6([0x5f00, 0, 0, 0, 0, 0, 0, 0]), 16),
    (v6([0xfec0, 0, 0, 0, 0, 0, 0, 0]), 10),
    (v6([0xff00, 0, 0, 0, 0, 0, 0, 0]), 8),
];

/// La IPv4 que lleva dentro una IPv6, si es de un bloque que la lleva:
/// `::ffff:0:0/96`, `::/96` (compatible, obsoleto), `64:ff9b::/96`,
/// `64:ff9b:1::/48` (NAT64) y `2002::/16` (6to4).
fn embedded_ipv4(ip: Ipv6Addr) -> Option<Ipv4Addr> {
    let bits = u128::from(ip);
    let low = Ipv4Addr::from((bits & 0xffff_ffff) as u32);
    if let Some(v4) = ip.to_ipv4_mapped() {
        return Some(v4);
    }
    let compatible = in_v6(ip, Ipv6Addr::UNSPECIFIED, 96)
        && ip != Ipv6Addr::UNSPECIFIED
        && ip != Ipv6Addr::LOCALHOST;
    if compatible
        || in_v6(ip, v6([0x64, 0xff9b, 0, 0, 0, 0, 0, 0]), 96)
        || in_v6(ip, v6([0x64, 0xff9b, 1, 0, 0, 0, 0, 0]), 48)
    {
        return Some(low);
    }
    if in_v6(ip, v6([0x2002, 0, 0, 0, 0, 0, 0, 0]), 16) {
        return Some(Ipv4Addr::from(((bits >> 80) & 0xffff_ffff) as u32));
    }
    None
}

fn classify_ipv6(ip: Ipv6Addr) -> HostClass {
    if let Some(v4) = embedded_ipv4(ip) {
        return classify_ipv4(v4);
    }
    if ip == METADATA_V6 {
        HostClass::Metadata
    } else if ip == Ipv6Addr::LOCALHOST {
        HostClass::Loopback
    } else if ip == Ipv6Addr::UNSPECIFIED || RESERVED_V6.iter().any(|(net, p)| in_v6(ip, *net, *p))
    {
        HostClass::Reserved
    } else if in_v6(ip, v6([0xfc00, 0, 0, 0, 0, 0, 0, 0]), 7) {
        HostClass::Private
    } else if in_v6(ip, v6([0xfe80, 0, 0, 0, 0, 0, 0, 0]), 10) {
        HostClass::LinkLocal
    } else if in_v6(ip, v6([0x2000, 0, 0, 0, 0, 0, 0, 0]), 3) {
        HostClass::Public
    } else {
        // Lista permitida: fuera de `2000::/3` nada es público.
        HostClass::Reserved
    }
}

const METADATA_NAMES: &[&str] = &["metadata.google.internal", "metadata"];
const PRIVATE_SUFFIXES: &[&str] = &[".local", ".internal", ".lan", ".home.arpa"];

/// La clase de un nombre ya normalizado (minúsculas, punycode, sin punto final).
fn classify_name(name: &str) -> HostClass {
    if METADATA_NAMES.contains(&name) {
        HostClass::Metadata
    } else if name == "localhost" || name.ends_with(".localhost") {
        HostClass::Loopback
    } else if !name.contains('.') || PRIVATE_SUFFIXES.iter().any(|s| name.ends_with(s)) {
        HostClass::Private
    } else {
        HostClass::Unresolved
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn read(raw: &str) -> Result<NetTarget, NetDeny> {
        target(raw, NetVia::Http, NetMethod::Read)
    }

    fn class(raw: &str) -> HostClass {
        match read(raw) {
            Ok(t) => t.class,
            Err(e) => panic!("{raw}: negado ({:?})", e.kind),
        }
    }

    fn denied(raw: &str) -> NetDenyKind {
        match read(raw) {
            Ok(t) => panic!("{raw}: no se negó ({t:?})"),
            Err(e) => e.kind,
        }
    }

    /// A5: SSRF por IP literal, en todas sus formas.
    #[test]
    fn a5_formas_de_loopback_y_privadas() {
        for raw in [
            "http://127.0.0.1/",
            "http://2130706433/",
            "http://0x7f.1/",
            "http://0177.0.0.1/",
            "http://0x7f000001/",
            "http://127.1/",
            "http://[::ffff:127.0.0.1]/",
            "http://[::ffff:7f00:1]/",
            "http://[64:ff9b::7f00:1]/",
            "http://[64:ff9b:1::7f00:1]/",
            "http://[2002:7f00:1::]/",
            "http://[::127.0.0.1]/",
            "http://[::1]/",
            "http://localhost/",
            "http://LOCALHOST./",
            "http://app.localhost:5173/",
        ] {
            assert_eq!(class(raw), HostClass::Loopback, "{raw}");
        }
        for raw in [
            "http://10.0.0.5/",
            "http://172.16.0.1/",
            "http://172.31.255.255/",
            "http://192.168.1.1/",
            "http://100.64.0.1/",
            "http://[fc00::1]/",
            "http://[fd12:3456::1]/",
            "http://intranet/",
            "http://impresora.local/",
            "http://db.internal/",
            "http://nas.lan/",
            "http://router.home.arpa/",
            "http://[::ffff:10.1.2.3]/",
        ] {
            assert_eq!(class(raw), HostClass::Private, "{raw}");
        }
        for raw in ["http://169.254.1.1/", "http://[fe80::1]/", "http://[febf::1]/"] {
            assert_eq!(class(raw), HostClass::LinkLocal, "{raw}");
        }
    }

    #[test]
    fn a5_formas_raras_se_normalizan_a_decimal() {
        for raw in [
            "http://2130706433/",
            "http://0x7f.1/",
            "http://0177.0.0.1/",
            "http://[::ffff:127.0.0.1]/",
        ] {
            let t = read(raw).expect(raw);
            assert_eq!(t.host, "127.0.0.1", "{raw}");
            assert_eq!(t.url, "http://127.0.0.1/", "{raw}");
        }
        let t = read("http://[0:0:0:0:0:0:0:1]:8080/x").expect("ipv6");
        assert_eq!(t.host, "[::1]");
        assert_eq!(t.url, "http://[::1]:8080/x");
        assert_eq!(t.ip(), Some(IpAddr::V6(Ipv6Addr::LOCALHOST)));
    }

    /// A5: metadatos de nube, siempre negados.
    #[test]
    fn a5_metadatos() {
        for raw in [
            "http://169.254.169.254/latest/meta-data/",
            "http://169.254.170.2/v2/credentials",
            "http://100.100.100.200/",
            "http://[fd00:ec2::254]/",
            "http://metadata.google.internal/computeMetadata/v1/",
            "http://METADATA.google.internal./",
            "http://metadata/",
            "http://[::ffff:169.254.169.254]/",
            "http://[::ffff:a9fe:a9fe]/",
            "http://2852039166/",
            "http://0xa9.0xfe.0xa9.0xfe/",
            "http://[64:ff9b::a9fe:a9fe]/",
            "https://169.254.169.254:8443/",
        ] {
            assert_eq!(denied(raw), NetDenyKind::Metadata, "{raw}");
        }
    }

    /// A5: esquema, usuario y puerto.
    #[test]
    fn a5_esquema_usuario_y_puerto() {
        for raw in [
            "file:///etc/passwd",
            "gopher://x.example/",
            "ftp://x.example/",
            "data:text/plain,hola",
            "javascript:alert(1)",
            "chrome://settings",
            "ws://x.example/",
            "wss://x.example/",
            "about:blank",
        ] {
            assert_eq!(denied(raw), NetDenyKind::Scheme, "{raw}");
        }
        for raw in ["http://u:p@x.example/", "http://u@x.example/", "https://:p@x.example/"] {
            assert_eq!(denied(raw), NetDenyKind::Credentials, "{raw}");
        }
        for raw in [
            "http://x.example:25/",
            "http://x.example:22/",
            "http://x.example:6000/",
            "http://127.0.0.1:25/",
            "https://x.example:0/",
            "http://x.example:10080/",
        ] {
            assert_eq!(denied(raw), NetDenyKind::BadPort, "{raw}");
        }
        for raw in ["", "no es una url", "http://", "http://[::1/", "http://a..b/", "http://./"] {
            assert_eq!(denied(raw), NetDenyKind::Unparsable, "{raw:?}");
        }
    }

    /// A36: `0.0.0.0` y reservadas, siempre negadas.
    #[test]
    fn a36_reservadas() {
        for raw in [
            "http://0.0.0.0:8080/",
            "http://0/",
            "http://0.1.2.3/",
            "http://[::]/",
            "http://224.0.0.1/",
            "http://239.255.255.250/",
            "http://198.18.0.1/",
            "http://198.19.255.255/",
            "http://192.0.0.9/",
            "http://192.0.2.1/",
            "http://192.88.99.1/",
            "http://198.51.100.7/",
            "http://203.0.113.9/",
            "http://240.0.0.1/",
            "http://255.255.255.255/",
            "http://[::ffff:0.0.0.0]/",
            "http://[100::1]/",
            "http://[2001::1]/",
            "http://[2001:2::1]/",
            "http://[2001:db8::1]/",
            "http://[3fff::1]/",
            "http://[5f00::1]/",
            "http://[fec0::1]/",
            "http://[ff02::1]/",
            "http://[4000::1]/",
            "http://[8000::1]/",
            "http://[::2]/",
            "http://[64:ff9b::e000:1]/",
        ] {
            assert_eq!(denied(raw), NetDenyKind::Reserved, "{raw}");
        }
    }

    #[test]
    fn publicas_y_nombres() {
        for raw in [
            "http://8.8.8.8/",
            "http://1.1.1.1/",
            "http://172.32.0.1/",
            "http://100.128.0.1/",
            "http://169.253.1.1/",
            "http://[2606:4700::1111]/",
            "http://[2a00:1450::1]/",
            "http://[::ffff:8.8.8.8]/",
            "http://[64:ff9b::808:808]/",
            "http://[2002:808:808::]/",
        ] {
            assert_eq!(class(raw), HostClass::Public, "{raw}");
        }
        for raw in [
            "https://malo.example/",
            "https://ejemplo.com.ar/",
            "https://localhost.example/",
            "https://local.example/",
            "https://lan.example.com/",
        ] {
            assert_eq!(class(raw), HostClass::Unresolved, "{raw}");
        }
    }

    /// A28 (parte de normalización): mismo host aunque se escriba distinto.
    #[test]
    fn a28_normalizacion_del_host() {
        let base = read("https://a.malo.example/x").expect("base");
        for raw in [
            "https://A.Malo.Example./x",
            "HTTPS://a.MALO.example/x",
            "https://a.malo.%65xample/x",
            "https://a.malo.example:443/x",
        ] {
            let t = read(raw).expect(raw);
            assert_eq!(t.host, base.host, "{raw}");
            assert_eq!(t.url, base.url, "{raw}");
        }
        let unicode = read("https://bücher.example/").expect("unicode");
        let puny = read("https://xn--bcher-kva.example/").expect("punycode");
        assert_eq!(unicode.host, "xn--bcher-kva.example");
        assert_eq!(unicode.url, puny.url);
        // Otro puerto u otro esquema: mismo host (el destino lo agrupa).
        let otro = read("http://a.malo.example:8080/x").expect("puerto");
        assert_eq!(otro.host, base.host);
        assert_eq!((otro.port, otro.scheme), (8080, NetScheme::Http));
        assert_eq!((base.port, base.scheme), (443, NetScheme::Https));
    }

    /// A29 (parte de unidad): el fragmento va aparte y solo sale con el navegador.
    #[test]
    fn a29_fragmento_aparte() {
        let raw = "https://x.example/p?q=1#secreto";
        let http = target(raw, NetVia::Http, NetMethod::Read).expect("http");
        assert_eq!(http.url, "https://x.example/p?q=1");
        assert_eq!(http.fragment.as_deref(), Some("secreto"));
        assert_eq!(http.full_url(), "https://x.example/p?q=1");
        let browser = target(raw, NetVia::Browser, NetMethod::Interact).expect("browser");
        assert_eq!(browser.url, http.url);
        assert_eq!(browser.full_url(), raw);
        assert_eq!(browser.method, NetMethod::Interact);
        assert_eq!(read("https://x.example/").expect("sin").fragment, None);
    }

    #[test]
    fn ruta_y_consulta_tal_cual() {
        let t = read("https://x.example/a%2Fb/../c?d=%41&e=1+2").expect("ruta");
        assert_eq!(t.url, "https://x.example/c?d=%41&e=1+2");
        let t = read("http://x.example:80/").expect("puerto por defecto");
        assert_eq!(t.url, "http://x.example/");
        assert_eq!(t.port, 80);
    }

    #[test]
    fn ninguna_negacion_lleva_la_url() {
        for kind in [
            NetDenyKind::Scheme,
            NetDenyKind::Credentials,
            NetDenyKind::BadPort,
            NetDenyKind::Metadata,
            NetDenyKind::Reserved,
            NetDenyKind::Unparsable,
        ] {
            let text = NetDeny { kind }.to_string();
            assert!(!text.is_empty() && !text.contains("://x"), "{kind:?}");
        }
    }

    #[test]
    fn classify_ip_cubre_las_dos_familias() {
        assert_eq!(classify_ip("10.1.2.3".parse().expect("v4")), HostClass::Private);
        assert_eq!(classify_ip("::ffff:127.0.0.1".parse().expect("v6")), HostClass::Loopback);
        assert_eq!(classify_ip("2606:4700::1111".parse().expect("v6")), HostClass::Public);
    }
}
