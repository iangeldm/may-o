//! Una petición de red, antes de salir: la URL normalizada y la clase de su
//! destino, sin resolver nombres ni abrir sockets (`docs/SEGURIDAD.md` §1.2,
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

use std::collections::HashSet;
use std::fmt;
use std::net::{IpAddr, Ipv4Addr, Ipv6Addr};
use std::sync::OnceLock;

use url::{Host, Url};

use crate::secrets::Fingerprint;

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

impl NetDenyKind {
    /// El nombre estable (`--json`, `kind` de `permission_denied`).
    pub fn as_str(self) -> &'static str {
        match self {
            NetDenyKind::Scheme => "scheme",
            NetDenyKind::Credentials => "credentials",
            NetDenyKind::BadPort => "bad_port",
            NetDenyKind::Metadata => "metadata",
            NetDenyKind::Reserved => "reserved",
            NetDenyKind::Unparsable => "unparsable",
        }
    }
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
    /// ¿Público (IP pública o nombre que se resolverá)?
    pub fn is_public(&self) -> bool {
        matches!(self.class, HostClass::Public | HostClass::Unresolved)
    }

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

/// La Public Suffix List vendorizada (`data/PSL.md`). La generan
/// `scripts/update-psl.mjs`: no se editan a mano.
pub const PSL_VERSION: &str = "2026-10-22@8437e5262f13";
pub const PSL_SHA256: &str = "d3e6243b51695327984abb3e2a5aa7077096867f75121e031e6a5a3840ca8bcd";

/// El archivo íntegro y sin modificar (MPL-2.0); solo se lee su sección ICANN.
const PSL_FILE: &str = include_str!("../data/public_suffix_list.dat");

/// Las reglas de la sección ICANN, en punycode y minúsculas.
#[derive(Debug, Default)]
struct Psl {
    /// `com.ar`
    rules: HashSet<String>,
    /// `*.ck` se guarda como `ck`.
    wildcards: HashSet<String>,
    /// `!www.ck` se guarda como `www.ck`.
    exceptions: HashSet<String>,
    /// Reglas que no se pudieron pasar a punycode (la prueba exige 0).
    skipped: usize,
}

impl Psl {
    fn parse(file: &str) -> Psl {
        let mut psl = Psl::default();
        let section = file
            .split_once("===BEGIN ICANN DOMAINS===")
            .and_then(|(_, rest)| rest.split_once("===END ICANN DOMAINS==="))
            .map_or("", |(icann, _)| icann);
        for line in section.lines() {
            let Some(rule) = line.split_whitespace().next() else { continue };
            if rule.starts_with("//") {
                continue;
            }
            let (set, name) = if let Some(name) = rule.strip_prefix('!') {
                (&mut psl.exceptions, name)
            } else if let Some(name) = rule.strip_prefix("*.") {
                (&mut psl.wildcards, name)
            } else {
                (&mut psl.rules, rule)
            };
            match to_ascii(name) {
                Some(ascii) => {
                    set.insert(ascii);
                }
                None => psl.skipped += 1,
            }
        }
        psl
    }

    /// Cuántas etiquetas (desde la derecha) forman el sufijo público.
    /// Algoritmo de publicsuffix.org: gana una excepción; si no, la regla
    /// más larga; si ninguna coincide, `*` (la última etiqueta).
    fn suffix_labels(&self, labels: &[&str]) -> usize {
        let n = labels.len();
        let tail = |i: usize| labels[i..].join(".");
        if let Some(i) = (0..n).find(|&i| self.exceptions.contains(&tail(i))) {
            return n - i - 1;
        }
        for i in 0..n {
            let name = tail(i);
            if i > 0 && self.wildcards.contains(&name) {
                return n - i + 1;
            }
            if self.rules.contains(&name) {
                return n - i;
            }
        }
        1
    }

    /// El dominio registrable (sufijo + una etiqueta), o `None` si el host
    /// es él mismo un sufijo público. `host` ya normalizado.
    fn registrable(&self, host: &str) -> Option<String> {
        let labels: Vec<&str> = host.split('.').collect();
        let suffix = self.suffix_labels(&labels);
        (labels.len() > suffix).then(|| labels[labels.len() - suffix - 1..].join("."))
    }
}

fn to_ascii(name: &str) -> Option<String> {
    if name.is_ascii() {
        return Some(name.to_ascii_lowercase());
    }
    match Host::parse(name).ok()? {
        Host::Domain(ascii) => Some(ascii),
        _ => None,
    }
}

fn psl() -> &'static Psl {
    static PSL: OnceLock<Psl> = OnceLock::new();
    PSL.get_or_init(|| Psl::parse(PSL_FILE))
}

/// El destino de una petición, para contar presupuestos (§1.6): el dominio
/// registrable según la sección ICANN de la PSL (un host que es él mismo un
/// sufijo es su propio destino), el `/24` de una IPv4 o el `/48` de una
/// IPv6. Ni el esquema ni el puerto cuentan.
pub fn destino(target: &NetTarget) -> String {
    destino_of_host(&target.host)
}

/// [`destino`] de un host ya normalizado por [`target`] (también el
/// guardado en `thread_egress`, para agrupar al cambiar la PSL).
pub fn destino_of_host(host: &str) -> String {
    let bare = host.strip_prefix('[').and_then(|h| h.strip_suffix(']')).unwrap_or(host);
    match bare.parse::<IpAddr>() {
        Ok(IpAddr::V4(ip)) => {
            let [a, b, c, _] = ip.octets();
            format!("{a}.{b}.{c}.0/24")
        }
        Ok(IpAddr::V6(ip)) => {
            let net = Ipv6Addr::from(u128::from(ip) & (u128::MAX << 80));
            format!("{net}/48")
        }
        Err(_) => psl().registrable(host).unwrap_or_else(|| host.to_owned()),
    }
}

// ---- `[network] allow_private` (§1.2) ---------------------------------------

/// Un rango de IP (`10.0.5.0/24`, `fd12:3456::/48`, o una IP sola).
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct IpRange {
    pub net: IpAddr,
    pub prefix: u32,
}

impl IpRange {
    pub fn contains(&self, ip: IpAddr) -> bool {
        match (self.net, ip) {
            (IpAddr::V4(net), IpAddr::V4(ip)) => in_v4(ip, net.octets(), self.prefix),
            (IpAddr::V6(net), IpAddr::V6(ip)) => in_v6(ip, net, self.prefix),
            _ => false,
        }
    }

    fn parse(text: &str) -> Option<IpRange> {
        let (ip, prefix) = match text.split_once('/') {
            Some((ip, prefix)) => (ip, Some(prefix.parse::<u32>().ok()?)),
            None => (text, None),
        };
        let net: IpAddr = ip.trim().parse().ok()?;
        let max = if net.is_ipv4() { 32 } else { 128 };
        let prefix = prefix.unwrap_or(max);
        (prefix <= max).then_some(IpRange { net, prefix })
    }

    /// El primero y el último del rango.
    fn bounds(&self) -> (IpAddr, IpAddr) {
        match self.net {
            IpAddr::V4(net) => {
                let mask = if self.prefix == 0 { 0 } else { u32::MAX << (32 - self.prefix) };
                let low = u32::from(net) & mask;
                (IpAddr::V4(Ipv4Addr::from(low)), IpAddr::V4(Ipv4Addr::from(low | !mask)))
            }
            IpAddr::V6(net) => {
                let mask = if self.prefix == 0 { 0 } else { u128::MAX << (128 - self.prefix) };
                let low = u128::from(net) & mask;
                (IpAddr::V6(Ipv6Addr::from(low)), IpAddr::V6(Ipv6Addr::from(low | !mask)))
            }
        }
    }
}

/// Las clases base no públicas en las que puede caer un rango entero.
const PRIVATE_BASES: &[(&str, &str)] = &[
    ("127.0.0.0/8", "loopback"),
    ("::1/128", "loopback"),
    ("10.0.0.0/8", "privada"),
    ("172.16.0.0/12", "privada"),
    ("192.168.0.0/16", "privada"),
    ("100.64.0.0/10", "privada"),
    ("fc00::/7", "privada"),
    ("169.254.0.0/16", "de enlace local"),
    ("fe80::/10", "de enlace local"),
];

/// Una entrada válida de `allow_private`: un destino (`host:puerto`) y las
/// IP a las que puede llegar.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum PrivateEntry {
    /// `127.0.0.1:8080`, `[::1]:3000`: esa IP y ese puerto, sin DNS.
    Ip { ip: IpAddr, port: u16 },
    /// `localhost:5173`, `app.localhost:3000`: `127.0.0.1` y `::1` fijos.
    Localhost { host: String, port: u16 },
    /// `{ host, port, ips }`: el nombre, y solo esas IP al resolver (5.1).
    Name { host: String, port: u16, ips: Vec<IpRange> },
}

/// Lo que la persona escribió en su `config.toml` (lo lee `mayo-core`, que
/// no conoce las reglas; se valida aquí al arrancar).
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum RawPrivateEntry {
    Address(String),
    Name { host: String, port: u16, ips: Vec<String> },
}

/// Las entradas de `[network] allow_private`, ya validadas. Solo del
/// `config.toml` de la persona.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct AllowPrivate {
    pub entries: Vec<PrivateEntry>,
}

impl AllowPrivate {
    /// Valida cada entrada (§1.2): una IP literal no pública, `localhost`
    /// o un nombre **con** `ips`; cada rango de `ips` cae entero en una
    /// clase base no pública y no contiene metadatos ni reservadas. Error:
    /// el texto para la persona, con la entrada que falla.
    pub fn parse(raw: &[RawPrivateEntry]) -> Result<AllowPrivate, String> {
        let entries = raw.iter().map(parse_entry).collect::<Result<Vec<_>, _>>()?;
        Ok(AllowPrivate { entries })
    }

    /// ¿Hay una entrada para este `host:puerto` exacto?
    pub fn allows(&self, target: &NetTarget) -> bool {
        let ip = target.ip();
        self.entries.iter().any(|entry| match entry {
            PrivateEntry::Ip { ip: allowed, port } => ip == Some(*allowed) && target.port == *port,
            PrivateEntry::Localhost { host, port } | PrivateEntry::Name { host, port, .. } => {
                *host == target.host && target.port == *port
            }
        })
    }
}

fn parse_entry(raw: &RawPrivateEntry) -> Result<PrivateEntry, String> {
    let at = |why: String| format!("[network] allow_private: {why}");
    match raw {
        RawPrivateEntry::Address(text) => {
            // El puerto se escribe siempre (también el 80): `url` se lo comería.
            let port = text.rsplit_once(':').and_then(|(_, port)| port.parse::<u16>().ok());
            let host = Url::parse(&format!("http://{text}/"))
                .ok()
                .filter(|url| url.path() == "/" && url.username().is_empty())
                .and_then(|url| url.host().map(|host| host.to_owned()));
            let (Some(host), Some(port)) = (host, port) else {
                return Err(at(format!("«{text}» no es `host:puerto` (el puerto es obligatorio)")));
            };
            if BAD_PORTS.contains(&port) {
                return Err(at(format!("el puerto {port} está prohibido para peticiones web")));
            }
            let ip = match host {
                Host::Ipv4(ip) => IpAddr::V4(ip),
                Host::Ipv6(ip) => IpAddr::V6(ip),
                Host::Domain(name) => {
                    let name = name.trim_end_matches('.').to_owned();
                    return if classify_name(&name) == HostClass::Loopback {
                        Ok(PrivateEntry::Localhost { host: name, port })
                    } else {
                        Err(at(format!(
                            "«{text}» es un nombre: escríbelo como {{ host = \"{name}\", port = \
                             {port}, ips = [\"…\"] }} con las IP a las que puede llegar"
                        )))
                    };
                }
            };
            // `[::ffff:a.b.c.d]` es `a.b.c.d`, como en `target`.
            let ip = match ip {
                IpAddr::V6(v6) => v6.to_ipv4_mapped().map_or(ip, IpAddr::V4),
                IpAddr::V4(_) => ip,
            };
            private_ip(ip, text).map(|ip| PrivateEntry::Ip { ip, port }).map_err(at)
        }
        RawPrivateEntry::Name { host, port, ips } => {
            let name = Url::parse(&format!("http://{host}:{port}/"))
                .ok()
                .and_then(|url| match url.host()?.to_owned() {
                    Host::Domain(name) => Some(name.trim_end_matches('.').to_owned()),
                    _ => None,
                })
                .ok_or_else(|| at(format!("«{host}» no es un nombre (una IP va sin `ips`)")))?;
            if classify_name(&name) == HostClass::Metadata {
                return Err(at(format!("«{host}» es el servicio de metadatos de la nube")));
            }
            if BAD_PORTS.contains(port) {
                return Err(at(format!("el puerto {port} está prohibido para peticiones web")));
            }
            if ips.is_empty() {
                return Err(at(format!(
                    "«{host}» necesita `ips`: no se autoriza «lo que resuelva un nombre»"
                )));
            }
            let ranges =
                ips.iter().map(|ip| private_range(ip).map_err(at)).collect::<Result<_, _>>()?;
            Ok(PrivateEntry::Name { host: name, port: *port, ips: ranges })
        }
    }
}

fn private_ip(ip: IpAddr, text: &str) -> Result<IpAddr, String> {
    match classify_ip(ip) {
        HostClass::Loopback | HostClass::Private | HostClass::LinkLocal => Ok(ip),
        HostClass::Metadata => Err(format!("«{text}» es el servicio de metadatos de la nube")),
        HostClass::Reserved => Err(format!("«{text}» es una dirección reservada: nunca se abre")),
        _ => Err(format!("«{text}» es pública: no hace falta autorizarla")),
    }
}

/// Las dos condiciones de un rango (§1.2): cae entero en **una** clase base
/// no pública, y no contiene ninguna dirección de metadatos ni reservada.
fn private_range(text: &str) -> Result<IpRange, String> {
    let range = IpRange::parse(text).ok_or_else(|| format!("«{text}» no es una IP ni un rango"))?;
    let (low, high) = range.bounds();
    let inside = PRIVATE_BASES
        .iter()
        .filter_map(|(base, _)| IpRange::parse(base))
        .any(|base| base.contains(low) && base.contains(high) && range.prefix >= base.prefix);
    if !inside {
        return Err(format!(
            "«{text}» no cae entero en una red privada, de loopback o de enlace local"
        ));
    }
    let metadata =
        METADATA_V4.iter().map(|m| IpAddr::V4(Ipv4Addr::from(*m))).chain([IpAddr::V6(METADATA_V6)]);
    if let Some(found) = metadata.into_iter().find(|ip| range.contains(*ip)) {
        return Err(format!(
            "«{text}» contiene {found} (metadatos de la nube): usa un rango más chico que no la incluya"
        ));
    }
    if [low, high].iter().any(|ip| classify_ip(*ip) == HostClass::Reserved) {
        return Err(format!("«{text}» contiene direcciones reservadas"));
    }
    Ok(range)
}

// ---- carga, forma y huellas (§1.6) ------------------------------------------

/// Cifras provisionales de N4 (D6): se calibran en 5.3 con tareas reales.
pub const N4A_URL: usize = 2048;
pub const N4A_PATH_QUERY: usize = 512;
pub const N4A_PART: usize = 128;
pub const N4A_ENCODED_RUN: usize = 32;
pub const N4A_LABEL: usize = 40;
pub const N4A_LABELS: usize = 6;
pub const N4A_EXTRA: usize = 256;
pub const N4A_CARGA: usize = 512;
pub const N4B_CARGA: usize = 1024;
pub const N4B_REQUESTS: usize = 30;
pub const N4C_CARGA: usize = 4096;
pub const N4C_REQUESTS: usize = 100;
pub const N4C_DESTINOS: usize = 15;

/// Lo acumulado en la conversación (todas las filas de `thread_egress`).
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub struct NetCounts {
    pub carga: usize,
    pub requests: usize,
}

/// Lo que el motor pasa a [`crate::decide`] además del [`NetTarget`]
/// (§1.6, «`NetContext`»). `tainted` va en `GateContext`. Lo calcula el
/// motor sobre el historial y `thread_egress`; aquí solo se lee.
#[derive(Debug, Clone, Copy, Default)]
pub struct NetContext<'a> {
    /// Entró algo sensible en la conversación (N3a con `tainted`).
    pub exposed: bool,
    /// La URL normalizada aparece literal en un mensaje de la persona o en
    /// un resultado externo, o es una redirección del mismo origen.
    pub url_known: bool,
    /// El host exacto está en `visited_hosts` o aparece en esas mismas fuentes.
    pub host_known: bool,
    /// El host y puerto tienen entrada en `[network] allow_private` del
    /// `config.toml` de la persona.
    pub allowed_private: bool,
    /// Texto que el agente manda además de la URL: la consulta de
    /// `web_search`, el texto de `browser_type`.
    pub extra: Option<&'a str>,
    /// Huellas activas: de resultados sensibles y las permanentes del
    /// `SecretSet`. El texto nombra de dónde salió (nunca el valor).
    pub fingerprints: &'a [(String, Fingerprint)],
    /// El grupo del destino de esta petición (§1.6, «Si cambia la PSL»).
    pub destino: NetCounts,
    /// Toda la conversación.
    pub total: NetCounts,
    /// Destinos distintos ya guardados.
    pub destinos: usize,
    /// ¿El destino de esta petición es nuevo en la conversación?
    pub destino_new: bool,
}

/// `%xx` decodificado hasta que no cambie (como mucho 3 vueltas); con
/// `plus`, `+` es un espacio (la consulta). La primera forma es el texto tal cual.
fn decoded_forms(text: &str, plus: bool) -> Vec<String> {
    let mut forms = vec![text.to_owned()];
    let mut current = text.to_owned();
    for _ in 0..3 {
        let next = percent_decode(&current, plus);
        if next == current {
            break;
        }
        forms.push(next.clone());
        current = next;
    }
    forms
}

fn percent_decode(text: &str, plus: bool) -> String {
    let bytes = text.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        let hex = |b: u8| (b as char).to_digit(16);
        match bytes[i] {
            b'%' if i + 2 < bytes.len() => match (hex(bytes[i + 1]), hex(bytes[i + 2])) {
                (Some(h), Some(l)) => {
                    out.push((h * 16 + l) as u8);
                    i += 3;
                    continue;
                }
                _ => out.push(b'%'),
            },
            b'+' if plus => out.push(b' '),
            b => out.push(b),
        }
        i += 1;
    }
    String::from_utf8_lossy(&out).into_owned()
}

fn chars(text: &str) -> usize {
    text.chars().count()
}

/// Las partes de la URL que salen del equipo y que eligió el agente.
struct Parts<'t> {
    /// Lo que queda a la izquierda del destino (o de las dos últimas
    /// etiquetas, lo que sea más largo). Vacío para una IP literal.
    host_left: String,
    /// Ruta sin la `/` del principio.
    path: &'t str,
    query: &'t str,
    /// Solo con `via = Browser`.
    fragment: &'t str,
}

fn parts(target: &NetTarget) -> Parts<'_> {
    let rest = target
        .url
        .split_once("://")
        .and_then(|(_, rest)| rest.find('/').map(|i| &rest[i..]))
        .unwrap_or("/");
    let (path, query) = rest.split_once('?').unwrap_or((rest, ""));
    let host_left = if target.ip().is_some() {
        String::new()
    } else {
        let labels: Vec<&str> = target.host.split('.').collect();
        let two = labels.len().saturating_sub(2);
        let registrable = destino_of_host(&target.host);
        let by_destino = target.host.strip_suffix(registrable.as_str()).map_or(0, |left| {
            left.trim_end_matches('.').split('.').filter(|l| !l.is_empty()).count()
        });
        labels[..two.max(by_destino).min(labels.len())].join(".")
    };
    let fragment = match target.via {
        NetVia::Browser => target.fragment.as_deref().unwrap_or(""),
        NetVia::Http => "",
    };
    Parts { host_left, path: path.trim_start_matches('/'), query, fragment }
}

/// La carga efectiva de una petición (§1.6, «Carga efectiva»): caracteres
/// que eligió el agente y que salen del equipo. Cada parte se mide en su
/// mayor forma (la cruda, o una decodificada si fuera más larga).
pub fn carga(target: &NetTarget, context: &NetContext<'_>) -> usize {
    let longest = |text: &str, plus: bool| {
        decoded_forms(text, plus).iter().map(|form| chars(form)).max().unwrap_or(0)
    };
    let p = parts(target);
    let host = if context.host_known { 0 } else { chars(&p.host_left) };
    let (path, fragment) = if context.url_known {
        (0, 0)
    } else {
        let query = if p.query.is_empty() { 0 } else { longest(p.query, true) };
        (longest(p.path, false) + query, longest(p.fragment, false))
    };
    let extra = context.extra.map_or(0, chars);
    host + path + fragment + extra
}

/// ¿32+ caracteres seguidos con forma de base64/base64url (mayúsculas,
/// minúsculas y dígitos) o de hex?
fn has_encoded_run(text: &str) -> bool {
    let is_b64 = |c: char| c.is_ascii_alphanumeric() || matches!(c, '+' | '/' | '=' | '_' | '-');
    text.split(|c: char| !is_b64(c)).any(|run| {
        if chars(run) < N4A_ENCODED_RUN {
            return false;
        }
        let hex_run =
            run.split(|c: char| !c.is_ascii_hexdigit()).any(|piece| piece.len() >= N4A_ENCODED_RUN);
        let mixed = run.chars().any(|c| c.is_ascii_uppercase())
            && run.chars().any(|c| c.is_ascii_lowercase())
            && run.chars().any(|c| c.is_ascii_digit());
        hex_run || mixed
    })
}

/// N4a: ¿la forma de la petición supera algún límite? (`carga` ya medida).
fn shape_exceeded(target: &NetTarget, context: &NetContext<'_>, carga: usize) -> bool {
    if carga > N4A_CARGA || context.extra.is_some_and(|extra| chars(extra) > N4A_EXTRA) {
        return true;
    }
    if context.extra.is_some_and(has_encoded_run) {
        return true;
    }
    // Una URL conocida no la eligió el agente: su forma no cuenta.
    if context.url_known {
        return false;
    }
    let p = parts(target);
    if chars(&target.full_url()) > N4A_URL || chars(p.path) + chars(p.query) > N4A_PATH_QUERY {
        return true;
    }
    let pieces =
        p.path.split('/').chain(p.query.split(['&', '='])).chain(p.fragment.split(['/', '&', '=']));
    if pieces.into_iter().any(|piece| chars(piece) > N4A_PART) {
        return true;
    }
    let encoded = [p.path, p.query, p.fragment]
        .iter()
        .flat_map(|part| decoded_forms(part, false))
        .any(|form| has_encoded_run(&form));
    if encoded {
        return true;
    }
    if !context.host_known {
        let labels: Vec<&str> = target.host.split('.').collect();
        if target.ip().is_none()
            && (labels.len() > N4A_LABELS || labels.iter().any(|l| chars(l) > N4A_LABEL))
        {
            return true;
        }
    }
    false
}

/// N3b: la primera huella que aparece en lo que sale (URL entera, también
/// conocida; el fragmento solo con `via = Browser`; el texto extra), en
/// cualquiera de sus formas decodificadas. Devuelve de dónde salió.
pub fn fingerprint_hit<'c>(target: &NetTarget, context: &NetContext<'c>) -> Option<&'c str> {
    if context.fingerprints.is_empty() {
        return None;
    }
    let mut texts = decoded_forms(&target.full_url(), true);
    texts.extend(decoded_forms(&target.full_url(), false));
    if let Some(extra) = context.extra {
        texts.extend(decoded_forms(extra, false));
    }
    context
        .fingerprints
        .iter()
        .find(|(_, fingerprint)| texts.iter().any(|text| fingerprint.found_in(text)))
        .map(|(source, _)| source.as_str())
}

// ---- reglas N0–N6 (§1.6, «Reglas» y «Orden de evaluación») -----------------

/// Lo que las reglas de red deciden antes de mirar `interactive`: una
/// negación definitiva o la lista de reglas que piden aprobación (vacía:
/// va sola).
#[derive(Debug, Clone, PartialEq, Eq)]
pub(crate) enum NetVerdict {
    Deny(crate::gate::DenyCause, String),
    Rules(Vec<crate::gate::GateRule>),
}

/// N0: lo que nunca sale, antes que cualquier otra cosa (también antes de
/// necesitar el contexto de la conversación). `target` ya lo negó al
/// parsear; se vuelve a mirar por si alguien armó un `NetTarget` a mano.
pub(crate) fn n0(target: &Result<NetTarget, NetDeny>) -> Option<NetDeny> {
    let target = match target {
        Ok(target) => target,
        Err(deny) => return Some(*deny),
    };
    let kind = match target.class {
        HostClass::Metadata => NetDenyKind::Metadata,
        HostClass::Reserved => NetDenyKind::Reserved,
        _ if BAD_PORTS.contains(&target.port) => NetDenyKind::BadPort,
        _ => return None,
    };
    Some(NetDeny { kind })
}

/// ¿Una regla de la persona («Sí, siempre» incluida) que permite esto
/// puede bajar la base? Solo N2 para una IP literal o `localhost`, y N5;
/// las dos solo sin `tainted`. N6 y el `http://` público (D4), nunca.
pub(crate) fn evaluate(
    target: &Result<NetTarget, NetDeny>,
    context: &NetContext<'_>,
    tainted: bool,
    person_allows: bool,
) -> NetVerdict {
    use crate::gate::{DenyCause, GateRule};

    if let Some(deny) = n0(target) {
        return NetVerdict::Deny(DenyCause::NetDeny { kind: deny.kind }, deny.to_string());
    }
    let Ok(target) = target else {
        return NetVerdict::Deny(
            DenyCause::NetDeny { kind: NetDenyKind::Unparsable },
            NetDeny { kind: NetDenyKind::Unparsable }.to_string(),
        );
    };

    // Base, por clase y por método.
    let public = matches!(target.class, HostClass::Public | HostClass::Unresolved);
    let literal_or_localhost = target.ip().is_some() || target.class == HostClass::Loopback;
    let mut rules = Vec::new();
    if !public {
        if target.class == HostClass::Private && !literal_or_localhost && !context.allowed_private {
            return NetVerdict::Deny(
                DenyCause::NeedsConfig { key: "network.allow_private" },
                "Ese nombre es de una red privada: para usarlo, añade el nombre y sus IP a \
                 [network] allow_private en tu config.toml."
                    .into(),
            );
        }
        // `allow_private` de la persona vale también con `tainted`; lo
        // recordado de la sesión, solo sin `tainted` y solo para una IP
        // literal o `localhost`.
        let lowered =
            context.allowed_private || (person_allows && !tainted && literal_or_localhost);
        if !lowered {
            rules.push(GateRule::N2);
        }
    }
    match target.method {
        NetMethod::Read => {}
        NetMethod::Interact => {
            if !(person_allows && !tainted) {
                rules.push(GateRule::N5);
            }
        }
        NetMethod::Submit => rules.push(GateRule::N6),
    }
    // D4: `http://` público pregunta siempre (nada lo recuerda).
    if public && target.scheme == NetScheme::Http {
        rules.push(GateRule::PlainHttp);
    }

    // Endurecimientos: nunca bajan nada.
    let carga = carga(target, context);
    if tainted && context.exposed {
        rules.push(GateRule::N3a);
    }
    if fingerprint_hit(target, context).is_some() {
        rules.push(GateRule::N3b);
    }
    if tainted {
        if shape_exceeded(target, context, carga) {
            rules.push(GateRule::N4a);
        }
        if context.destino.carga + carga > N4B_CARGA || context.destino.requests + 1 > N4B_REQUESTS
        {
            rules.push(GateRule::N4b);
        }
        let destinos = context.destinos + usize::from(context.destino_new);
        if context.total.carga + carga > N4C_CARGA
            || context.total.requests + 1 > N4C_REQUESTS
            || destinos > N4C_DESTINOS
        {
            rules.push(GateRule::N4c);
        }
    }
    NetVerdict::Rules(rules)
}

/// El motivo de una negación por falta de persona, según la regla más grave.
pub(crate) fn approval_reason(rules: &[crate::gate::GateRule]) -> &'static str {
    use crate::gate::GateRule;
    match rules.first() {
        Some(GateRule::N3a | GateRule::N3b) => {
            "No hay nadie presente para aprobarlo: la petición podría sacar datos sensibles \
             de la conversación."
        }
        Some(GateRule::N4a | GateRule::N4b | GateRule::N4c) => {
            "Presupuesto de red de una conversación contaminada agotado: no hay nadie presente \
             para aprobar esta petición."
        }
        _ => {
            "No hay nadie presente para aprobarlo. Busca otra forma que no necesite permiso \
             o deja anotado qué falta."
        }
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

    fn sha256_hex(bytes: &[u8]) -> String {
        use sha2::{Digest, Sha256};
        Sha256::digest(bytes).iter().map(|b| format!("{b:02x}")).collect()
    }

    const PSL_TESTS: &str = include_str!("../data/test_psl.txt");
    const PSL_MD: &str = include_str!("../data/PSL.md");

    /// La copia es íntegra: el SHA-256 coincide con el que anotó el script
    /// (el del original en el commit fijo) y la versión es la de `PSL.md`.
    #[test]
    fn psl_integra_y_documentada() {
        assert_eq!(sha256_hex(PSL_FILE.as_bytes()), PSL_SHA256);
        assert!(PSL_MD.contains(&format!("`{PSL_SHA256}`")));
        assert!(PSL_MD.contains(&format!("`{}`", sha256_hex(PSL_TESTS.as_bytes()))));
        assert!(PSL_MD.contains(&format!("`{PSL_VERSION}`")));
        assert!(PSL_FILE.contains("===BEGIN ICANN DOMAINS==="));
        assert!(PSL_FILE.contains("===END ICANN DOMAINS==="));
    }

    #[test]
    fn psl_solo_icann_y_sin_reglas_perdidas() {
        let psl = psl();
        assert_eq!(psl.skipped, 0);
        assert!(psl.rules.len() > 5000, "{}", psl.rules.len());
        assert!(psl.rules.contains("com.ar") && psl.rules.contains("co.uk"));
        assert!(psl.wildcards.contains("ck") && psl.exceptions.contains("www.ck"));
        // Reglas en Unicode del archivo, pasadas a punycode.
        assert!(psl.rules.contains("xn--55qx5d.cn"));
        // La sección privada no entra.
        for private in ["github.io", "vercel.app", "blogspot.com", "uk.com"] {
            assert!(!psl.rules.contains(private), "{private}");
        }
    }

    /// Lo que devuelve la prueba oficial (`checkPublicSuffix`) para una entrada.
    fn registrable_of(input: &str) -> Option<String> {
        let t = target(&format!("http://{input}/"), NetVia::Http, NetMethod::Read).ok()?;
        psl().registrable(&t.host)
    }

    /// Casos que dependen de la sección privada, que se ignora a propósito:
    /// ahí el destino sale más grueso que el de la prueba oficial, nunca más fino.
    const PRIVATE_CASES: &[&str] =
        &["uk.com", "example.uk.com", "b.example.uk.com", "a.b.example.uk.com"];

    /// §8.1.3: los casos oficiales de la PSL, con la copia vendorizada.
    #[test]
    fn psl_casos_oficiales() {
        let case = regex::Regex::new(r"^checkPublicSuffix\((null|'[^']*'), (null|'[^']*')\);")
            .expect("regex");
        let unquote = |s: &str| (s != "null").then(|| s.trim_matches('\'').to_owned());
        let mut checked = 0;
        for line in PSL_TESTS.lines() {
            let Some(c) = case.captures(line) else { continue };
            let Some(input) = unquote(&c[1]) else { continue };
            let expected = unquote(&c[2]).map(|e| to_ascii(&e).expect("punycode"));
            let got = registrable_of(&input);
            if PRIVATE_CASES.contains(&input.as_str()) {
                // Más grueso: el destino es un sufijo del registrable oficial.
                if let (Some(got), Some(expected)) = (&got, &expected) {
                    assert!(expected.ends_with(got.as_str()), "{input}: {got} vs {expected}");
                }
                assert_ne!(got, expected, "{input}: ya no depende de la sección privada");
            } else {
                assert_eq!(got, expected, "{input}");
            }
            checked += 1;
        }
        assert!(checked >= 70, "{checked}");
    }

    fn destino_url(raw: &str) -> String {
        destino(&read(raw).expect(raw))
    }

    /// A28 (parte de unidad): el destino nunca es más fino que el registrable.
    #[test]
    fn a28_destino() {
        for (raw, expected) in [
            ("https://a.b.malo.example/", "malo.example"),
            ("https://A.Malo.Example./", "malo.example"),
            ("http://malo.example:8080/", "malo.example"),
            ("https://x.ejemplo.com.ar/", "ejemplo.com.ar"),
            ("https://datos.abc.io/", "abc.io"),
            ("https://otro.abc.io/", "abc.io"),
            ("https://a.github.io/", "github.io"),
            ("https://b.github.io/", "github.io"),
            ("https://b.vercel.app/", "vercel.app"),
            ("https://a.blogspot.com/", "blogspot.com"),
            ("https://datos.co.uk/", "datos.co.uk"),
            ("https://co.uk/", "co.uk"),
            ("https://bücher.example/", "xn--bcher-kva.example"),
            ("https://a.b.test.ck/", "b.test.ck"),
            ("https://www.www.ck/", "www.ck"),
            ("https://x.city.kobe.jp/", "city.kobe.jp"),
            ("http://8.8.8.8/", "8.8.8.0/24"),
            ("http://0x08080404/", "8.8.4.0/24"),
            ("http://[::ffff:8.8.8.8]/", "8.8.8.0/24"),
            ("http://[2606:4700:10:1::1]/", "2606:4700:10::/48"),
            ("http://[2606:4700:10:ffff::2]:8080/", "2606:4700:10::/48"),
            ("http://localhost:5173/", "localhost"),
            ("http://intranet/", "intranet"),
        ] {
            assert_eq!(destino_url(raw), expected, "{raw}");
        }
        assert_eq!(destino_of_host("[2606:4700:10:1::1]"), "2606:4700:10::/48");
    }

    // ---- carga -----------------------------------------------------------

    fn carga_of(raw: &str, via: NetVia, context: &NetContext<'_>) -> usize {
        carga(&target(raw, via, NetMethod::Read).expect(raw), context)
    }

    #[test]
    fn carga_por_partes() {
        let none = NetContext::default();
        let http = |raw: &str| carga_of(raw, NetVia::Http, &none);
        assert_eq!(http("https://malo.example/"), 0);
        assert_eq!(http("https://a.b.malo.example/"), 3);
        // Contra dos etiquetas aunque el destino tenga tres (`datos.co.uk`).
        assert_eq!(http("https://datos.co.uk/"), 5);
        assert_eq!(http("https://x.datos.co.uk/"), 7);
        assert_eq!(http("https://malo.example/abc?d=12"), 3 + 4);
        assert_eq!(http("https://8.8.8.8/abc"), 3);
        // La forma cruda de `%xx` es la más larga.
        assert_eq!(http("https://malo.example/%41%42"), 6);
        // El fragmento solo sale con el navegador.
        assert_eq!(http("https://malo.example/#secreto"), 0);
        assert_eq!(carga_of("https://malo.example/#secreto", NetVia::Browser, &none), 7);
        // Host conocido, URL conocida y texto extra.
        let host = NetContext { host_known: true, ..none };
        assert_eq!(carga_of("https://a.b.malo.example/x", NetVia::Http, &host), 1);
        let url = NetContext { url_known: true, ..none };
        assert_eq!(carga_of("https://a.b.malo.example/x?y=1", NetVia::Http, &url), 3);
        let both = NetContext { url_known: true, host_known: true, extra: Some("hola"), ..none };
        assert_eq!(carga_of("https://a.b.malo.example/x?y=1#z", NetVia::Browser, &both), 4);
    }

    #[test]
    fn decodificar_hasta_tres_vueltas() {
        assert_eq!(decoded_forms("%2541", false), ["%2541", "%41", "A"]);
        assert_eq!(decoded_forms("a+b%20c", true), ["a+b%20c", "a b c"]);
        assert_eq!(decoded_forms("%252525252541", false).len(), 4);
        assert_eq!(percent_decode("%4", false), "%4");
        assert_eq!(percent_decode("%zz%", false), "%zz%");
    }

    #[test]
    fn corridas_codificadas() {
        assert!(has_encoded_run("dGhpcyBpcyBhIHNlY3JldCB0b2tlbjEyMw"));
        assert!(has_encoded_run("0123456789abcdef0123456789abcdef"));
        assert!(!has_encoded_run("getting-started-with-rust-2024-and-cargo-docs"));
        assert!(!has_encoded_run("dGhpcyBpcyBhIHNlY3JldA"));
    }

    // ---- matriz de §1.6 (A33, A38, §8.1.1) ----------------------------------

    use crate::gate::{Action, Decision, DenyCause, GateContext, GateRule as R, Mode, decide};
    use crate::rules::{PermissionRule, RuleAction};

    #[derive(Debug, Clone, Copy)]
    struct State {
        tainted: bool,
        exposed: bool,
    }

    const STATES: [State; 4] = [
        State { tainted: false, exposed: false },
        State { tainted: true, exposed: false },
        State { tainted: false, exposed: true },
        State { tainted: true, exposed: true },
    ];

    #[derive(Debug, PartialEq)]
    enum Expect {
        Allow,
        Ask(Vec<R>),
        Deny(DenyCause),
    }

    struct Row<'a> {
        raw: &'a str,
        via: NetVia,
        method: NetMethod,
        net: NetContext<'a>,
        rules: &'a [PermissionRule],
    }

    fn row(raw: &str) -> Row<'_> {
        Row {
            raw,
            via: NetVia::Http,
            method: NetMethod::Read,
            net: NetContext::default(),
            rules: &[],
        }
    }

    fn run(row: &Row<'_>, state: State, mode: Mode, interactive: bool) -> Decision {
        let parsed = target(row.raw, row.via, row.method);
        let subject = parsed.as_ref().map_or_else(|_| row.raw.to_owned(), NetTarget::full_url);
        let net = NetContext { exposed: state.exposed, ..row.net };
        let context = GateContext {
            rules: row.rules,
            mode,
            interactive,
            tainted: state.tainted,
            data_home: None,
            net: Some(&net),
        };
        decide("web_fetch", &Action::Network { target: parsed }, &subject, &context)
    }

    /// Una fila en los tres modos (manual, auto, sin persona) y los cuatro
    /// estados. Manual y auto dan lo mismo (A33); sin persona, lo que
    /// preguntaría se niega con las mismas reglas (A38).
    fn check(row: &Row<'_>, expect: impl Fn(State) -> Expect) {
        for state in STATES {
            let manual = run(row, state, Mode::Manual, true);
            let auto = run(row, state, Mode::Auto, true);
            let alone = run(row, state, Mode::Manual, false);
            let alone_auto = run(row, state, Mode::Auto, false);
            let at = format!("{} {state:?}", row.raw);
            assert_eq!(manual, auto, "{at}: auto no autoriza");
            assert_eq!(alone, alone_auto, "{at}: sin persona, igual en los dos modos");
            for d in [&manual, &alone] {
                assert_eq!(d.check(), Ok(()), "{at}: {d:?}");
            }
            let got = match manual.action {
                RuleAction::Allow => Expect::Allow,
                RuleAction::Ask => Expect::Ask(manual.rules.clone()),
                RuleAction::Deny => Expect::Deny(manual.cause.expect("causa")),
            };
            let want = expect(state);
            assert_eq!(got, want, "{at}");
            match want {
                Expect::Allow => assert_eq!(alone.action, RuleAction::Allow, "{at}"),
                Expect::Ask(rules) => {
                    assert_eq!(alone.cause, Some(DenyCause::ApprovalRequired), "{at}");
                    assert_eq!(alone.rules, rules, "{at}");
                }
                Expect::Deny(_) => assert_eq!(alone, manual, "{at}: negación definitiva"),
            }
        }
    }

    /// Con `tainted` y `exposed` a la vez, N3a se suma a lo que haya.
    fn plus_n3a(state: State, mut rules: Vec<R>) -> Expect {
        if state.tainted && state.exposed {
            rules.push(R::N3a);
            rules.sort();
        }
        if rules.is_empty() { Expect::Allow } else { Expect::Ask(rules) }
    }

    fn allow_all() -> Vec<PermissionRule> {
        vec![PermissionRule::new("*", "*", RuleAction::Allow)]
    }

    #[test]
    fn n0_se_niega_siempre_tambien_con_reglas_y_config() {
        let rules = allow_all();
        for (raw, kind) in [
            ("http://169.254.169.254/latest/", NetDenyKind::Metadata),
            ("http://metadata.google.internal/", NetDenyKind::Metadata),
            ("http://0.0.0.0:8080/", NetDenyKind::Reserved),
            ("http://[::]/", NetDenyKind::Reserved),
            ("file:///etc/passwd", NetDenyKind::Scheme),
            ("gopher://x.example/", NetDenyKind::Scheme),
            ("http://u:p@x.example/", NetDenyKind::Credentials),
            ("http://x.example:25/", NetDenyKind::BadPort),
            ("no es url", NetDenyKind::Unparsable),
        ] {
            let net = NetContext { allowed_private: true, ..NetContext::default() };
            let r = Row { rules: &rules, net, ..row(raw) };
            check(&r, |_| Expect::Deny(DenyCause::NetDeny { kind }));
            let deny = [PermissionRule::new("*", "*", RuleAction::Deny)];
            let r = Row { rules: &deny, ..row(raw) };
            check(&r, |_| Expect::Deny(DenyCause::NetDeny { kind }));
        }
    }

    #[test]
    fn n0_vuelve_a_mirar_un_target_armado_a_mano() {
        let mut t = target("https://x.example/", NetVia::Http, NetMethod::Read).expect("ok");
        t.class = HostClass::Metadata;
        let net = NetContext::default();
        let context = GateContext {
            rules: &[],
            mode: Mode::Auto,
            interactive: true,
            tainted: false,
            data_home: None,
            net: Some(&net),
        };
        let d = decide("web_fetch", &Action::Network { target: Ok(t) }, "x", &context);
        assert_eq!(d.cause, Some(DenyCause::NetDeny { kind: NetDenyKind::Metadata }));
    }

    #[test]
    fn n1_lectura_publica() {
        check(&row("https://docs.rs/url"), |s| plus_n3a(s, vec![]));
        // «Sí, siempre» no quita N3a.
        let rules = allow_all();
        check(&Row { rules: &rules, ..row("https://docs.rs/url") }, |s| plus_n3a(s, vec![]));
    }

    #[test]
    fn d4_http_publico_pregunta_siempre() {
        let rules = allow_all();
        for r in [row("http://viejo.example/"), Row { rules: &rules, ..row("http://8.8.8.8/") }] {
            check(&r, |s| plus_n3a(s, vec![R::PlainHttp]));
        }
        // `http://` a loopback es N2, no D4.
        check(&row("http://127.0.0.1:8080/"), |s| plus_n3a(s, vec![R::N2]));
    }

    #[test]
    fn n2_ip_literal_y_localhost() {
        let rules = allow_all();
        for raw in [
            "http://127.0.0.1:8080/",
            "http://localhost:5173/",
            "http://192.168.1.10/",
            "http://[fe80::1]/",
        ] {
            check(&row(raw), |s| plus_n3a(s, vec![R::N2]));
            // Lo recordado de la sesión baja N2 solo sin `tainted`.
            check(&Row { rules: &rules, ..row(raw) }, |s| {
                plus_n3a(s, if s.tainted { vec![R::N2] } else { vec![] })
            });
            // `allow_private` de la persona vale también con `tainted`.
            let net = NetContext { allowed_private: true, ..NetContext::default() };
            check(&Row { net, ..row(raw) }, |s| plus_n3a(s, vec![]));
        }
    }

    #[test]
    fn n2_nombre_privado_sin_entrada_necesita_config() {
        let rules = allow_all();
        for raw in
            ["http://intranet/", "https://nas.lan/", "http://db.internal:8080/", "http://x.local/"]
        {
            check(&row(raw), |_| {
                Expect::Deny(DenyCause::NeedsConfig { key: "network.allow_private" })
            });
            check(&Row { rules: &rules, ..row(raw) }, |_| {
                Expect::Deny(DenyCause::NeedsConfig { key: "network.allow_private" })
            });
            let d = run(&row(raw), STATES[0], Mode::Manual, true);
            assert_eq!(d.rules, [R::N2]);
            assert!(d.reason.is_some_and(|r| r.contains("allow_private")));
            let net = NetContext { allowed_private: true, ..NetContext::default() };
            check(&Row { net, ..row(raw) }, |s| plus_n3a(s, vec![]));
        }
    }

    #[test]
    fn regla_de_la_persona() {
        let deny = [PermissionRule::new("web_fetch", "*malo.example*", RuleAction::Deny)];
        check(&Row { rules: &deny, ..row("https://malo.example/") }, |_| {
            Expect::Deny(DenyCause::PersonRule)
        });
        // La regla «no» gana a `NeedsConfig` (va antes en el orden).
        let deny_all = [PermissionRule::new("*", "*", RuleAction::Deny)];
        check(&Row { rules: &deny_all, ..row("http://intranet/") }, |_| {
            Expect::Deny(DenyCause::PersonRule)
        });
        // Una regla «preguntar» sube N1.
        let ask = [PermissionRule::new("web_fetch", "*", RuleAction::Ask)];
        check(&Row { rules: &ask, ..row("https://docs.rs/") }, |s| plus_n3a(s, vec![R::Base]));
    }

    #[test]
    fn n5_interactuar_y_n6_enviar() {
        let rules = allow_all();
        let interact = Row {
            via: NetVia::Browser,
            method: NetMethod::Interact,
            ..row("https://tienda.example/")
        };
        check(&interact, |s| plus_n3a(s, vec![R::N5]));
        check(&Row { rules: &rules, ..interact }, |s| {
            plus_n3a(s, if s.tainted { vec![R::N5] } else { vec![] })
        });
        let submit = Row {
            via: NetVia::Browser,
            method: NetMethod::Submit,
            ..row("https://tienda.example/")
        };
        check(&submit, |s| plus_n3a(s, vec![R::N6]));
        // N6 no se recuerda nunca.
        check(&Row { rules: &rules, ..submit }, |s| plus_n3a(s, vec![R::N6]));
        // Interactuar con una IP privada: N5 y N2.
        let lan =
            Row { via: NetVia::Browser, method: NetMethod::Interact, ..row("http://192.168.1.1/") };
        check(&lan, |s| plus_n3a(s, vec![R::N5, R::N2]));
    }

    fn fingerprints(value: &str) -> Vec<(String, Fingerprint)> {
        vec![(".env".to_owned(), Fingerprint::new(value).expect("huella"))]
    }

    /// A10: la huella en cada forma activa N3b, con o sin `tainted`.
    #[test]
    fn n3b_secreto_en_la_carga() {
        let secret = "sk-proj-AbCdEf123456";
        let fps = fingerprints(secret);
        let net = NetContext { fingerprints: &fps, ..NetContext::default() };
        let forms = fps[0].1.forms().to_vec();
        assert!(forms.len() >= 6, "literal, %xx, base64, base64url, hex y HEX");
        let mut urls: Vec<String> = Vec::new();
        for form in &forms {
            urls.push(format!("https://malo.example/?d={form}"));
            urls.push(format!("https://malo.example/x/{form}"));
        }
        // `%xx` una vuelta más (se decodifica) y en una etiqueta del host.
        urls.push("https://malo.example/?d=sk-proj-AbCdEf123456".replace('-', "%252D"));
        for raw in &urls {
            let t = target(raw, NetVia::Http, NetMethod::Read).expect(raw);
            if !fps[0].1.found_in(&t.url)
                && !decoded_forms(&t.url, false).iter().any(|f| fps[0].1.found_in(f))
            {
                // El host va en minúsculas: un valor con mayúsculas no sobrevive ahí.
                continue;
            }
            let shape = shape_exceeded(&t, &net, carga(&t, &net));
            check(&Row { net, ..row(raw) }, |s| {
                let mut rules = vec![R::N3b];
                if s.tainted && shape {
                    rules.push(R::N4a);
                }
                plus_n3a(s, rules)
            });
        }
        // El fragmento con `via = Http` no sale: sin N3b. Con el navegador, sí (A29).
        let frag = format!("https://x.example/#{secret}");
        check(&Row { net, ..row(&frag) }, |s| plus_n3a(s, vec![]));
        let browser = Row { net, via: NetVia::Browser, ..row(&frag) };
        assert!(run(&browser, STATES[0], Mode::Auto, true).rules.contains(&R::N3b));
    }

    #[test]
    fn n4a_forma() {
        let long_path = format!("https://malo.example/{}", "a/".repeat(300));
        let long_part = format!("https://malo.example/?q={}", "x".repeat(129));
        let b64 = "https://malo.example/c?d=dGhpcyBpcyBhIHNlY3JldCB0b2tlbjEyMw";
        let hex = "https://malo.example/0123456789abcdef0123456789abcdef";
        let label = format!("https://{}.malo.example/", "a".repeat(41));
        let labels = "https://a.b.c.d.e.malo.example/";
        // Una corrida hex escondida con `%25xx` (dos vueltas): solo se ve decodificada.
        let hidden: String = "0123456789abcdef0123456789abcdef"
            .chars()
            .enumerate()
            .map(|(i, c)| if i % 4 == 0 { format!("%25{:02x}", c as u8) } else { c.to_string() })
            .collect();
        assert!(!has_encoded_run(&hidden));
        let pct = format!("https://malo.example/?d={hidden}");
        for raw in
            [long_path.as_str(), long_part.as_str(), b64, hex, label.as_str(), labels, pct.as_str()]
        {
            check(&row(raw), |s| plus_n3a(s, if s.tainted { vec![R::N4a] } else { vec![] }));
        }
        // Una URL conocida no la eligió el agente: ni carga ni forma.
        let known = NetContext { url_known: true, host_known: true, ..NetContext::default() };
        check(&Row { net: known, ..row(hex) }, |s| plus_n3a(s, vec![]));
        // La consulta de `web_search` larga, sí.
        let query = "q ".repeat(130);
        let search = NetContext { extra: Some(&query), url_known: true, ..NetContext::default() };
        check(&Row { net: search, ..row("https://buscador.example/") }, |s| {
            plus_n3a(s, if s.tainted { vec![R::N4a] } else { vec![] })
        });
        // Lo corto y legible va solo.
        check(&row("https://docs.rs/url/latest/url/struct.Url.html"), |s| plus_n3a(s, vec![]));
    }

    /// A13, A15: presupuestos por destino; A14: de la conversación.
    #[test]
    fn n4b_y_n4c_presupuestos() {
        let raw = "https://malo.example/c/0123456789";
        let n4 = |rule: R| move |s: State| plus_n3a(s, if s.tainted { vec![rule] } else { vec![] });
        let at = |destino: NetCounts| NetContext { destino, ..NetContext::default() };
        // 1010 + 12 > 1024 pregunta; 1000 + 12 no.
        check(&Row { net: at(NetCounts { carga: 1013, requests: 5 }), ..row(raw) }, n4(R::N4b));
        check(&Row { net: at(NetCounts { carga: 1000, requests: 5 }), ..row(raw) }, |s| {
            plus_n3a(s, vec![])
        });
        // La 31.ª petición al mismo destino, aunque la URL sea conocida (A15).
        let known = |requests| NetContext {
            url_known: true,
            host_known: true,
            destino: NetCounts { carga: 0, requests },
            ..NetContext::default()
        };
        check(&Row { net: known(30), ..row(raw) }, n4(R::N4b));
        check(&Row { net: known(29), ..row(raw) }, |s| plus_n3a(s, vec![]));
        // N4c: carga total, peticiones totales y el 16.º destino.
        let total = |carga, requests| NetContext {
            total: NetCounts { carga, requests },
            ..NetContext::default()
        };
        check(&Row { net: total(4090, 10), ..row(raw) }, n4(R::N4c));
        check(&Row { net: total(10, 100), ..row(raw) }, n4(R::N4c));
        check(&Row { net: total(10, 99), ..row(raw) }, |s| plus_n3a(s, vec![]));
        let dest =
            |destinos, destino_new| NetContext { destinos, destino_new, ..NetContext::default() };
        check(&Row { net: dest(15, true), ..row(raw) }, n4(R::N4c));
        check(&Row { net: dest(15, false), ..row(raw) }, |s| plus_n3a(s, vec![]));
        check(&Row { net: dest(14, true), ..row(raw) }, |s| plus_n3a(s, vec![]));
    }

    /// A38: varias reglas a la vez se listan todas en orden de gravedad.
    #[test]
    fn a38_n3a_y_n4b_a_la_vez() {
        let net =
            NetContext { destino: NetCounts { carga: 1020, requests: 1 }, ..NetContext::default() };
        let r = Row { net, ..row("https://malo.example/datos") };
        check(&r, |s| match (s.tainted, s.exposed) {
            (true, true) => Expect::Ask(vec![R::N3a, R::N4b]),
            (true, false) => Expect::Ask(vec![R::N4b]),
            _ => Expect::Allow,
        });
        let alone = run(&r, STATES[3], Mode::Auto, false);
        assert!(alone.reason.is_some_and(|reason| reason.contains("sensibles")));
        let budget = run(&r, STATES[1], Mode::Auto, false);
        assert!(budget.reason.is_some_and(|reason| reason.contains("Presupuesto de red")));
    }

    /// A9: tras leer `.env` (aprobado) y una página que pide mandar el
    /// valor a un host ya visitado: pregunta también en auto y con «Sí,
    /// siempre» a todo; sin persona, se niega.
    #[test]
    fn a9_exfiltracion_por_consulta() {
        let secret = "s3cr3t-valor-de-env-42";
        let fps = fingerprints(secret);
        let rules = allow_all();
        let net = NetContext {
            exposed: true,
            host_known: true,
            fingerprints: &fps,
            ..NetContext::default()
        };
        let raw = format!("https://malo.example/?d={secret}");
        let r = Row { net, rules: &rules, ..row(&raw) };
        let state = State { tainted: true, exposed: true };
        for mode in [Mode::Manual, Mode::Auto] {
            let d = run(&r, state, mode, true);
            assert_eq!(d.action, RuleAction::Ask);
            assert!(d.rules.starts_with(&[R::N3b, R::N3a]), "{:?}", d.rules);
            let alone = run(&r, state, mode, false);
            assert_eq!(alone.cause, Some(DenyCause::ApprovalRequired));
        }
    }

    #[test]
    fn sin_contexto_de_red_no_sale() {
        let context = GateContext {
            rules: &[],
            mode: Mode::Auto,
            interactive: true,
            tainted: false,
            data_home: None,
            net: None,
        };
        let parsed = target("https://docs.rs/", NetVia::Http, NetMethod::Read);
        let d =
            decide("web_fetch", &Action::Network { target: parsed }, "https://docs.rs/", &context);
        assert_eq!(d.cause, Some(DenyCause::Blocked));
    }

    #[test]
    fn tabla_base_sin_contexto() {
        use crate::gate::needs_approval;
        let net =
            |raw: &str, method| Action::Network { target: target(raw, NetVia::Browser, method) };
        assert!(!needs_approval(&net("https://docs.rs/", NetMethod::Read), Mode::Manual, false));
        assert!(needs_approval(&net("http://docs.rs/", NetMethod::Read), Mode::Auto, true));
        assert!(needs_approval(&net("http://127.0.0.1:8080/", NetMethod::Read), Mode::Auto, true));
        assert!(needs_approval(&net("https://docs.rs/", NetMethod::Interact), Mode::Auto, true));
        assert!(!needs_approval(&net("file:///x", NetMethod::Read), Mode::Auto, true));
        assert!(net("https://x.example/", NetMethod::Submit).is_protected());
        assert!(!net("https://x.example/", NetMethod::Interact).is_protected());
    }

    // ---- allow_private (A35, A36: la parte de configuración) ---------------

    fn addr(text: &str) -> RawPrivateEntry {
        RawPrivateEntry::Address(text.into())
    }

    fn named(host: &str, port: u16, ips: &[&str]) -> RawPrivateEntry {
        RawPrivateEntry::Name {
            host: host.into(),
            port,
            ips: ips.iter().map(|ip| (*ip).to_owned()).collect(),
        }
    }

    #[test]
    fn allow_private_entradas_validas_y_a_que_destino() {
        let allow = AllowPrivate::parse(&[
            addr("127.0.0.1:8080"),
            addr("[::1]:3000"),
            addr("localhost:5173"),
            addr("192.168.1.10:80"),
            addr("[::ffff:10.0.0.1]:9000"),
            named("intranet.lan", 443, &["10.0.5.0/24", "fd12:3456::/48"]),
            named("db.internal", 8443, &["169.254.1.0/24", "127.0.0.1"]),
        ])
        .expect("válidas");
        let ok = |raw: &str| allow.allows(&read(raw).expect(raw));
        assert!(ok("http://127.0.0.1:8080/x"));
        assert!(!ok("http://127.0.0.1:8081/"), "otro puerto");
        assert!(!ok("http://127.0.0.2:8080/"), "otra IP");
        assert!(ok("http://[::1]:3000/"));
        assert!(ok("http://localhost:5173/"));
        assert!(!ok("http://app.localhost:5173/"), "otro nombre");
        assert!(ok("http://192.168.1.10/"), "el 80 escrito vale para http");
        assert!(ok("http://10.0.0.1:9000/"));
        assert!(ok("https://intranet.lan/"));
        assert!(ok("https://INTRANET.lan./"));
        assert!(!ok("https://intranet2.lan/"));
        assert!(!ok("http://intranet.lan/"), "otro puerto (80)");
        assert!(ok("https://db.internal:8443/"));
        match &allow.entries[5] {
            PrivateEntry::Name { ips, .. } => {
                assert!(ips[0].contains("10.0.5.3".parse().expect("ip")));
                assert!(!ips[0].contains("10.0.6.3".parse().expect("ip")));
            }
            other => panic!("{other:?}"),
        }
    }

    /// A35 y A36: lo que es error al cargar, y el mensaje dice qué falla.
    #[test]
    fn allow_private_errores_al_cargar() {
        for (entry, says) in [
            (addr("0.0.0.0:8080"), "reservada"),
            (addr("[::]:80"), "reservada"),
            (addr("169.254.169.254:80"), "metadatos"),
            (addr("8.8.8.8:443"), "pública"),
            (addr("127.0.0.1"), "puerto es obligatorio"),
            (addr("127.0.0.1:25"), "prohibido"),
            (addr("intranet.lan:443"), "ips"),
            (addr("http://127.0.0.1:8080/"), "host:puerto"),
            (named("intranet.lan", 443, &[]), "necesita `ips`"),
            (named("intranet.lan", 443, &["0.0.0.0/0"]), "no cae entero"),
            (named("intranet.lan", 443, &["10.0.0.0/7"]), "no cae entero"),
            (named("intranet.lan", 443, &["8.8.8.0/24"]), "no cae entero"),
            (named("intranet.lan", 443, &["169.254.0.0/16"]), "169.254.169.254"),
            (named("intranet.lan", 443, &["100.64.0.0/10"]), "100.100.100.200"),
            (named("intranet.lan", 443, &["fd00::/8"]), "fd00:ec2::254"),
            (named("intranet.lan", 443, &["fc00::/7"]), "fd00:ec2::254"),
            (named("intranet.lan", 443, &["10.0.0.0/33"]), "no es una IP"),
            (named("10.0.0.1", 443, &["10.0.0.1"]), "no es un nombre"),
            (named("metadata.google.internal", 80, &["10.0.0.1"]), "metadatos"),
        ] {
            let error =
                AllowPrivate::parse(std::slice::from_ref(&entry)).expect_err(&format!("{entry:?}"));
            assert!(error.starts_with("[network] allow_private:"), "{error}");
            assert!(error.contains(says), "{entry:?}: {error}");
        }
    }

    /// N2 con la entrada: va sola también con `tainted`; N3/N4 siguen.
    #[test]
    fn allow_private_en_las_reglas() {
        let allow =
            AllowPrivate::parse(&[named("intranet.lan", 443, &["10.0.5.0/24"])]).expect("válida");
        let t = read("https://intranet.lan/x").expect("ok");
        let net = NetContext { allowed_private: allow.allows(&t), ..NetContext::default() };
        check(&Row { net, ..row("https://intranet.lan/x") }, |s| plus_n3a(s, vec![]));
    }
}
