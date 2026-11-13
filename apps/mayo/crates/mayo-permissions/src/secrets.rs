//! Secretos en texto (`docs/SEGURIDAD.md` §1.7, N3b).
//!
//! - [`find_secrets`]: el detector. Busca claves privadas PEM, tokens con un
//!   prefijo conocido (`sk-ant-…`, `ghp_…`, `AKIA…`) y asignaciones
//!   `NOMBRE=valor` con nombre de secreto y valor de 8+ caracteres. Lo que
//!   encuentra no se oculta (el modelo puede necesitar un token de prueba
//!   del proyecto): enciende `exposed` y deja huella.
//! - [`is_secret_name`]: qué nombre de variable es de secreto (`*_KEY`,
//!   `*_TOKEN`, `*PASSWORD*`…). Lo usan el detector y el `SecretSet`.
//! - [`Fingerprint`]: las formas de un valor secreto que N3b busca en una
//!   petición (literal, `%xx`, base64, base64url, hex).
//! - [`Redaction`] y [`Redactor`]: ocultan los valores del `SecretSet` en
//!   todas las formas de §1.7, de una vez o en streaming por tubería.
//!
//! Nada de esto guarda ni muestra valores: los `Debug` están hechos a mano.

use std::fmt;
use std::sync::{Arc, LazyLock};

use aho_corasick::{AhoCorasick, AhoCorasickKind, MatchKind};
use regex::Regex;

/// Largo mínimo de un valor secreto (en caracteres): por debajo, ocultar o
/// dejar huella daría falsos positivos constantes.
pub const MIN_SECRET_LEN: usize = 8;

/// Qué clase de secreto encontró el detector.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum SecretKind {
    /// Bloque `-----BEGIN … PRIVATE KEY-----`.
    PrivateKey,
    /// Token con prefijo conocido; el texto nombra al emisor.
    Token(&'static str),
    /// `NOMBRE=valor` (o `NOMBRE: valor`) con nombre de secreto.
    Assignment,
}

/// Un secreto encontrado en un texto.
#[derive(Clone, PartialEq, Eq)]
pub struct Found {
    pub kind: SecretKind,
    /// Nombre para mostrar: el de la variable, el del emisor del token o
    /// `clave privada`. Nunca el valor.
    pub name: String,
    /// El valor secreto (para la huella; nunca se muestra).
    pub value: String,
    /// Tramo del valor en el texto (bytes).
    pub start: usize,
    pub end: usize,
}

impl fmt::Debug for Found {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.debug_struct("Found")
            .field("kind", &self.kind)
            .field("name", &self.name)
            .field("value", &format_args!("[{} bytes]", self.value.len()))
            .field("start", &self.start)
            .field("end", &self.end)
            .finish()
    }
}

static PRIVATE_KEY: LazyLock<Regex> = LazyLock::new(|| {
    compile(
        r"(?s)-----BEGIN ((?:[A-Z0-9]+ )*PRIVATE KEY(?: BLOCK)?)-----.*?(?:-----END [A-Z0-9 ]*-----|\z)",
    )
});

/// Tokens con prefijo conocido: (emisor, patrón). El patrón exige el largo
/// real del token para no confundir un prefijo suelto con una clave.
static TOKENS: LazyLock<Vec<(&'static str, Regex)>> = LazyLock::new(|| {
    [
        ("Anthropic", r"sk-ant-[A-Za-z0-9_\-]{20,}"),
        ("OpenRouter", r"sk-or-v1-[A-Za-z0-9]{32,}"),
        ("OpenAI", r"sk-(?:proj-|svcacct-|admin-)?[A-Za-z0-9_\-]{20,}"),
        ("GitHub", r"gh[pousr]_[A-Za-z0-9]{36,}"),
        ("GitHub", r"github_pat_[A-Za-z0-9_]{22,}"),
        ("GitLab", r"glpat-[A-Za-z0-9_\-]{20,}"),
        ("AWS", r"(?:AKIA|ASIA)[A-Z0-9]{16}"),
        ("Google", r"AIza[0-9A-Za-z_\-]{35}"),
        ("Slack", r"xox[abprs]-[A-Za-z0-9\-]{10,}"),
        ("Stripe", r"(?:sk|rk)_(?:live|test)_[A-Za-z0-9]{20,}"),
        ("Groq", r"gsk_[A-Za-z0-9]{40,}"),
        ("xAI", r"xai-[A-Za-z0-9]{40,}"),
        ("npm", r"npm_[A-Za-z0-9]{36,}"),
        ("Hugging Face", r"hf_[A-Za-z0-9]{34,}"),
        ("JWT", r"eyJ[A-Za-z0-9_\-]{10,}\.eyJ[A-Za-z0-9_\-]{10,}\.[A-Za-z0-9_\-]{10,}"),
    ]
    .into_iter()
    .map(|(issuer, pattern)| {
        // Bordes: un token no empieza ni termina en medio de otra palabra.
        (issuer, compile(&format!(r"(?:^|[^A-Za-z0-9_\-])({pattern})(?:$|[^A-Za-z0-9_\-])")))
    })
    .collect()
});

/// `NOMBRE=valor`, `NOMBRE: valor`, `"nombre": "valor"`, `export NOMBRE=…`,
/// `$env:NOMBRE = "…"`. Grupo 1: nombre; 2/3: valor entre comillas; 4: sin
/// comillas; 5: el separador.
static ASSIGNMENT: LazyLock<Regex> = LazyLock::new(|| {
    compile(
        r#"(?m)(?:^|[^A-Za-z0-9_.\-$])["']?([A-Za-z_][A-Za-z0-9_.\-]*)["']?[ \t]*(:=|=|:)[ \t]*(?:"([^"\r\n]*)"|'([^'\r\n]*)'|([^\s"'`,;#}\]]+))"#,
    )
});

/// Un identificador con puntos (`process.env.API_KEY`, `os.environ`): una
/// referencia, no un valor.
static DOTTED_PATH: LazyLock<Regex> =
    LazyLock::new(|| compile(r"^[A-Za-z_][A-Za-z0-9_]*(?:\.[A-Za-z_][A-Za-z0-9_]*)+$"));

fn compile(pattern: &str) -> Regex {
    Regex::new(pattern).unwrap_or_else(|error| panic!("patrón inválido «{pattern}»: {error}"))
}

/// Todos los secretos que el detector reconoce en `text`, en orden de
/// aparición y sin repetir valores.
pub fn find_secrets(text: &str) -> Vec<Found> {
    let mut found = Vec::new();

    for captures in PRIVATE_KEY.captures_iter(text) {
        let (Some(whole), Some(label)) = (captures.get(0), captures.get(1)) else { continue };
        found.push(Found {
            kind: SecretKind::PrivateKey,
            name: label.as_str().to_lowercase(),
            value: whole.as_str().to_owned(),
            start: whole.start(),
            end: whole.end(),
        });
    }

    for (issuer, regex) in TOKENS.iter() {
        let mut at = 0;
        // Los bordes consumen un carácter: se busca de nuevo desde el final
        // del token para no perder uno pegado al siguiente.
        while let Some(captures) = regex.captures_at(text, at) {
            let Some(token) = captures.get(1) else { break };
            found.push(Found {
                kind: SecretKind::Token(issuer),
                name: (*issuer).to_owned(),
                value: token.as_str().to_owned(),
                start: token.start(),
                end: token.end(),
            });
            at = token.end();
        }
    }

    for captures in ASSIGNMENT.captures_iter(text) {
        let Some(name) = captures.get(1) else { continue };
        if !is_secret_name(name.as_str()) {
            continue;
        }
        let separator = captures.get(2).map_or("=", |m| m.as_str());
        let (value, quoted) = match (captures.get(3), captures.get(4), captures.get(5)) {
            (Some(value), _, _) | (_, Some(value), _) => (value, true),
            (_, _, Some(value)) => (value, false),
            _ => continue,
        };
        if !looks_like_value(value.as_str(), quoted, separator) {
            continue;
        }
        found.push(Found {
            kind: SecretKind::Assignment,
            name: name.as_str().to_owned(),
            value: value.as_str().to_owned(),
            start: value.start(),
            end: value.end(),
        });
    }

    found.sort_by_key(|found| (found.start, std::cmp::Reverse(found.end)));
    let mut seen = std::collections::HashSet::new();
    found.retain(|found| seen.insert(found.value.clone()));
    found
}

/// ¿Hay algún secreto en `text`?
pub fn has_secret(text: &str) -> bool {
    !find_secrets(text).is_empty()
}

/// ¿Es un nombre de variable de secreto? `*_KEY`, `*_TOKEN`, `*_SECRET`,
/// `*PASSWORD*`, `*PASSWD*`, `*_PAT`, `*CREDENTIAL*`, `*_AUTH` (§1.7), sin
/// distinguir mayúsculas y aceptando `camelCase`, puntos y guiones
/// (`apiKey`, `client-secret`, `db.password`).
pub fn is_secret_name(name: &str) -> bool {
    let name = normalize_name(name);
    let suffixes = ["_KEY", "_TOKEN", "_SECRET", "_PAT", "_AUTH"];
    let whole = ["TOKEN", "SECRET", "APIKEY"];
    suffixes.iter().any(|suffix| name.ends_with(suffix))
        || whole.iter().any(|word| name == *word || name.ends_with(&format!("_{word}")))
        || ["PASSWORD", "PASSWD", "CREDENTIAL"].iter().any(|part| name.contains(part))
}

/// `apiKey` → `API_KEY`, `db.password` → `DB_PASSWORD`, `client-secret` →
/// `CLIENT_SECRET`.
fn normalize_name(name: &str) -> String {
    let mut out = String::with_capacity(name.len() + 4);
    let mut previous: Option<char> = None;
    for c in name.chars() {
        if c.is_ascii_uppercase()
            && previous.is_some_and(|p| p.is_ascii_lowercase() || p.is_ascii_digit())
        {
            out.push('_');
        }
        out.push(match c {
            '.' | '-' => '_',
            c => c.to_ascii_uppercase(),
        });
        previous = Some(c);
    }
    out
}

/// ¿El texto a la derecha de un nombre de secreto parece un valor real? Se
/// descartan los vacíos y cortos, las referencias (`$VAR`, `${VAR}`,
/// `%VAR%`, `process.env.X`, `getenv(…)`) y los marcadores (`<tu-clave>`,
/// `your-api-key`, `xxxxxxxx`).
fn looks_like_value(value: &str, quoted: bool, separator: &str) -> bool {
    let value = value.trim();
    if value.chars().count() < MIN_SECRET_LEN {
        return false;
    }
    if value.starts_with('$')
        || (value.starts_with('%') && value.ends_with('%'))
        || (value.starts_with('<') && value.ends_with('>'))
        || (value.starts_with("{{") && value.ends_with("}}"))
    {
        return false;
    }
    let mut chars = value.chars();
    if let Some(first) = chars.next()
        && chars.all(|c| c == first)
    {
        return false;
    }
    let lower = value.to_ascii_lowercase();
    if ["your_", "your-", "yourkey", "changeme", "placeholder"].iter().any(|p| lower.contains(p)) {
        return false;
    }
    if !quoted {
        if value.contains(['(', '[', '<']) || DOTTED_PATH.is_match(value) {
            return false;
        }
        // `token: AccessToken` (una anotación de tipo, YAML con un nombre):
        // con `:` y sin comillas, un valor de solo letras no cuenta.
        if separator == ":" && value.chars().all(|c| c.is_ascii_alphabetic()) {
            return false;
        }
    }
    true
}

/// Las formas de un valor secreto que N3b busca en una petición (§1.6,
/// «N3b: huellas de secretos»): literal, `%xx` en mayúsculas y minúsculas,
/// base64 y base64url (sin relleno ni el último carácter de un grupo
/// incompleto, que depende de lo que venga detrás) y hex en minúsculas y
/// mayúsculas.
#[derive(Clone, PartialEq, Eq)]
pub struct Fingerprint {
    forms: Vec<String>,
}

impl fmt::Debug for Fingerprint {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "Fingerprint([{} formas])", self.forms.len())
    }
}

impl Fingerprint {
    /// La huella de `value`; `None` si mide menos de [`MIN_SECRET_LEN`].
    pub fn new(value: &str) -> Option<Self> {
        if value.chars().count() < MIN_SECRET_LEN {
            return None;
        }
        let bytes = value.as_bytes();
        let mut forms = vec![
            value.to_owned(),
            percent(bytes, true),
            percent(bytes, false),
            base64_core(bytes, STANDARD),
            base64_core(bytes, URL_SAFE),
            hex(bytes, false),
            hex(bytes, true),
        ];
        let mut seen = std::collections::HashSet::new();
        forms.retain(|form| !form.is_empty() && seen.insert(form.clone()));
        Some(Self { forms })
    }

    /// ¿Aparece alguna forma en `text`?
    pub fn found_in(&self, text: &str) -> bool {
        self.forms.iter().any(|form| text.contains(form.as_str()))
    }

    /// Las formas (para construir un buscador de varias a la vez).
    pub fn forms(&self) -> &[String] {
        &self.forms
    }
}

pub(crate) const STANDARD: &[u8; 64] =
    b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
pub(crate) const URL_SAFE: &[u8; 64] =
    b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";

/// base64 sin relleno.
pub(crate) fn base64(bytes: &[u8], alphabet: &[u8; 64]) -> String {
    let mut out = String::with_capacity(bytes.len().div_ceil(3) * 4);
    for chunk in bytes.chunks(3) {
        let b = [chunk[0], chunk.get(1).copied().unwrap_or(0), chunk.get(2).copied().unwrap_or(0)];
        let n = (u32::from(b[0]) << 16) | (u32::from(b[1]) << 8) | u32::from(b[2]);
        let take = chunk.len() + 1;
        for i in 0..take {
            out.push(char::from(alphabet[((n >> (18 - 6 * i)) & 0x3f) as usize]));
        }
    }
    out
}

/// base64 de un valor que puede estar dentro de un base64 más largo
/// alineado al principio: sin el último carácter si el grupo final está
/// incompleto (sus bits bajos dependen del byte siguiente).
pub(crate) fn base64_core(bytes: &[u8], alphabet: &[u8; 64]) -> String {
    let mut encoded = base64(bytes, alphabet);
    if !bytes.len().is_multiple_of(3) {
        encoded.pop();
    }
    encoded
}

pub(crate) fn hex(bytes: &[u8], upper: bool) -> String {
    let digits: &[u8; 16] = if upper { b"0123456789ABCDEF" } else { b"0123456789abcdef" };
    let mut out = String::with_capacity(bytes.len() * 2);
    for byte in bytes {
        out.push(char::from(digits[usize::from(byte >> 4)]));
        out.push(char::from(digits[usize::from(byte & 0x0f)]));
    }
    out
}

/// `%xx` de todos los bytes.
pub(crate) fn percent(bytes: &[u8], upper: bool) -> String {
    let digits = hex(bytes, upper);
    let mut out = String::with_capacity(bytes.len() * 3);
    for pair in digits.as_bytes().chunks(2) {
        out.push('%');
        out.extend(pair.iter().map(|b| char::from(*b)));
    }
    out
}

// ---------------------------------------------------------------------------
// Redacción: ocultar los valores del `SecretSet` (§1.7, punto 4)
// ---------------------------------------------------------------------------

/// Hasta aquí, un valor tiene todas sus formas.
pub const ALL_FORMS_MAX: usize = 512;
/// Hasta aquí, solo la forma literal; más largo no entra.
pub const LITERAL_MAX: usize = 64 * 1024;
/// Como mucho tantos valores.
pub const MAX_VALUES: usize = 256;
/// Como mucho tantos bytes de patrones entre todas las formas.
pub const MAX_PATTERN_BYTES: usize = 2 * 1024 * 1024;
/// Al cerrar, una cola pendiente de al menos tantos bytes se oculta como
/// secreto parcial; más corta se entrega tal cual (R21).
pub const PARTIAL_MIN: usize = 4;

/// Por qué un valor no tiene todas sus formas.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Limit {
    /// Menos de [`MIN_SECRET_LEN`] caracteres.
    TooShort,
    /// Más de [`ALL_FORMS_MAX`] (solo literal) o de [`LITERAL_MAX`] (fuera).
    TooLong,
    /// Se superó [`MAX_VALUES`] o [`MAX_PATTERN_BYTES`].
    Budget,
}

/// Qué cubre la redacción de un valor (para `doctor` y el aviso al arrancar).
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Coverage {
    AllForms,
    LiteralOnly(Limit),
    Omitted(Limit),
}

/// Un buscador de varias formas a la vez y de quién es cada una.
struct PatternSet {
    automaton: AhoCorasick,
    patterns: Vec<Vec<u8>>,
    owners: Vec<usize>,
}

impl PatternSet {
    fn build(forms: Vec<(Vec<u8>, usize)>) -> Option<Self> {
        if forms.is_empty() {
            return None;
        }
        let (patterns, owners): (Vec<_>, Vec<_>) = forms.into_iter().unzip();
        let automaton = AhoCorasick::builder()
            .match_kind(MatchKind::LeftmostLongest)
            .kind(Some(AhoCorasickKind::ContiguousNFA))
            .build(&patterns)
            .unwrap_or_else(|error| {
                panic!("no se pudo construir el buscador de secretos: {error}")
            });
        Some(Self { automaton, patterns, owners })
    }

    fn memory_usage(&self) -> usize {
        self.automaton.memory_usage()
            + self.patterns.iter().map(Vec::len).sum::<usize>()
            + self.owners.len() * std::mem::size_of::<usize>()
    }
}

/// Los valores que se ocultan y sus formas, construidos una vez y
/// compartidos por todos los [`Redactor`] (uno por tubería).
#[derive(Default)]
pub struct Redaction {
    names: Vec<String>,
    coverage: Vec<(String, Coverage)>,
    /// Formas que no son base64: se buscan en el texto tal cual.
    plain: Option<PatternSet>,
    /// Formas base64 y base64url: se buscan en la vista sin `\r\n`.
    base64: Option<PatternSet>,
    /// Largo de la forma más larga (`L`).
    longest: usize,
}

impl fmt::Debug for Redaction {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.debug_struct("Redaction")
            .field("coverage", &self.coverage)
            .field("longest", &self.longest)
            .finish_non_exhaustive()
    }
}

/// Modo de un valor mientras se reparte el presupuesto.
#[derive(Clone, Copy, PartialEq, Eq)]
enum Mode {
    All,
    Literal(Limit),
    Out(Limit),
}

impl Redaction {
    /// Construye la redacción para `values` (nombre, valor), en orden de
    /// prioridad: si no caben todos, primero bajan todos a «solo literal» y
    /// luego se dejan fuera los últimos.
    pub fn new(values: &[(String, String)]) -> Self {
        let mut modes: Vec<Mode> = values
            .iter()
            .map(|(_, value)| {
                let len = value.len();
                if value.chars().count() < MIN_SECRET_LEN {
                    Mode::Out(Limit::TooShort)
                } else if len > LITERAL_MAX {
                    Mode::Out(Limit::TooLong)
                } else if len > ALL_FORMS_MAX {
                    Mode::Literal(Limit::TooLong)
                } else {
                    Mode::All
                }
            })
            .collect();

        let mut included = 0;
        for mode in &mut modes {
            if !matches!(mode, Mode::Out(_)) {
                included += 1;
                if included > MAX_VALUES {
                    *mode = Mode::Out(Limit::Budget);
                }
            }
        }

        let size = |modes: &[Mode]| -> usize {
            values
                .iter()
                .zip(modes)
                .map(|((_, value), mode)| match mode {
                    Mode::All => {
                        let (plain, base64) = forms_of(value);
                        plain.iter().chain(&base64).map(Vec::len).sum()
                    }
                    Mode::Literal(_) => value.len(),
                    Mode::Out(_) => 0,
                })
                .sum()
        };
        if size(&modes) > MAX_PATTERN_BYTES {
            for mode in &mut modes {
                if *mode == Mode::All {
                    *mode = Mode::Literal(Limit::Budget);
                }
            }
        }
        while size(&modes) > MAX_PATTERN_BYTES {
            let Some(last) = modes.iter().rposition(|mode| !matches!(mode, Mode::Out(_))) else {
                break;
            };
            modes[last] = Mode::Out(Limit::Budget);
        }

        let mut names = Vec::new();
        let mut plain = Vec::new();
        let mut base64 = Vec::new();
        let mut coverage = Vec::new();
        for ((name, value), mode) in values.iter().zip(&modes) {
            coverage.push((
                name.clone(),
                match mode {
                    Mode::All => Coverage::AllForms,
                    Mode::Literal(limit) => Coverage::LiteralOnly(*limit),
                    Mode::Out(limit) => Coverage::Omitted(*limit),
                },
            ));
            let owner = names.len();
            match mode {
                Mode::All => {
                    let (forms, encoded) = forms_of(value);
                    plain.extend(forms.into_iter().map(|form| (form, owner)));
                    base64.extend(encoded.into_iter().map(|form| (form, owner)));
                }
                Mode::Literal(_) => plain.push((value.as_bytes().to_vec(), owner)),
                Mode::Out(_) => continue,
            }
            names.push(name.clone());
        }
        let longest = plain.iter().chain(&base64).map(|(form, _)| form.len()).max().unwrap_or(0);
        Self {
            names,
            coverage,
            plain: PatternSet::build(plain),
            base64: PatternSet::build(base64),
            longest,
        }
    }

    /// ¿No hay nada que ocultar?
    pub fn is_empty(&self) -> bool {
        self.plain.is_none() && self.base64.is_none()
    }

    /// Qué cubre de cada valor, en el orden en que llegaron.
    pub fn coverage(&self) -> &[(String, Coverage)] {
        &self.coverage
    }

    /// Largo de la forma más larga: la cola retenida mide como mucho uno menos.
    pub fn longest_form(&self) -> usize {
        self.longest
    }

    /// Memoria de los autómatas y los patrones (para `VALIDACION.md`).
    pub fn memory_usage(&self) -> usize {
        self.plain.as_ref().map_or(0, PatternSet::memory_usage)
            + self.base64.as_ref().map_or(0, PatternSet::memory_usage)
    }

    /// Oculta todo un texto de una vez; el final cuenta como un cierre.
    pub fn redact(&self, text: &[u8]) -> Redacted {
        let mut state = State::default();
        let mut out = self.step(text, false, &mut state);
        let rest = text.get(state.keep_from..).unwrap_or_default().to_vec();
        out.extend(self.step(&rest, true, &mut state));
        Redacted { bytes: out, hidden: state.hidden, partial: state.partial }
    }

    /// Un paso: entrega lo que ya no puede ser el principio de una forma y
    /// deja en `state.keep_from` desde dónde retener. Al cerrar, oculta la
    /// cola de [`PARTIAL_MIN`] bytes o más como secreto parcial.
    fn step(&self, buf: &[u8], closing: bool, state: &mut State) -> Vec<u8> {
        state.keep_from = buf.len();
        if self.is_empty() || buf.is_empty() {
            return buf.to_vec();
        }
        let matches = self.find(buf);

        // Desde dónde retener: la cola más larga que es prefijo propio de
        // una forma, sin cortar un hallazgo que empezó antes. Al cerrar no
        // hay más texto: todo hallazgo completo se oculta y la cola se busca
        // después del último.
        let (mut keep, mut owner) = if closing {
            self.pending_start(buf, matches.iter().map(|m| m.end).max().unwrap_or(0))
        } else {
            self.pending_start(buf, 0)
        };
        loop {
            let cut = matches.iter().filter(|m| m.start < keep).map(|m| m.end).max().unwrap_or(0);
            if cut <= keep {
                break;
            }
            (keep, owner) = self.pending_start(buf, cut);
        }

        let mut out = Vec::with_capacity(buf.len());
        let mut at = 0;
        for found in matches.iter().filter(|m| m.start < keep) {
            out.extend_from_slice(&buf[at..found.start]);
            for owner in &found.owners {
                state.note(&self.names[*owner]);
            }
            state.hits += 1;
            out.extend_from_slice(
                format!("[secreto oculto: {}]", self.names[found.owners[0]]).as_bytes(),
            );
            at = found.end;
        }
        out.extend_from_slice(&buf[at..keep]);

        if closing {
            let tail = &buf[keep..];
            match owner {
                Some(owner) if tail.len() >= PARTIAL_MIN => {
                    let name = &self.names[owner];
                    state.note(name);
                    state.hits += 1;
                    state.partial = true;
                    out.extend_from_slice(format!("[secreto parcial oculto: {name}]").as_bytes());
                }
                _ => out.extend_from_slice(tail),
            }
            state.keep_from = buf.len();
        } else {
            state.keep_from = keep;
        }
        out
    }

    /// Todas las formas completas en `buf` (las base64 también en la vista
    /// sin saltos), como tramos del texto original, unidos si se pisan.
    fn find(&self, buf: &[u8]) -> Vec<Hit> {
        let mut hits = Vec::new();
        if let Some(set) = &self.plain {
            for m in set.automaton.find_iter(buf) {
                hits.push(Hit {
                    start: m.start(),
                    end: m.end(),
                    owners: vec![set.owners[m.pattern().as_usize()]],
                });
            }
        }
        if let Some(set) = &self.base64 {
            let view = Base64View::new(buf, 0);
            for m in set.automaton.find_iter(&view.bytes) {
                hits.push(Hit {
                    start: view.offsets[m.start()],
                    end: view.offsets[m.end() - 1] + 1,
                    owners: vec![set.owners[m.pattern().as_usize()]],
                });
            }
        }
        hits.sort_by_key(|hit| hit.start);
        let mut merged: Vec<Hit> = Vec::with_capacity(hits.len());
        for hit in hits {
            match merged.last_mut() {
                Some(last) if hit.start < last.end => {
                    last.end = last.end.max(hit.end);
                    for owner in hit.owners {
                        if !last.owners.contains(&owner) {
                            last.owners.push(owner);
                        }
                    }
                }
                _ => merged.push(hit),
            }
        }
        merged
    }

    /// Dónde empieza la cola más larga de `buf[from..]` que es prefijo
    /// propio de alguna forma, y de quién es esa forma. Sin cola: `buf.len()`.
    fn pending_start(&self, buf: &[u8], from: usize) -> (usize, Option<usize>) {
        let mut best = (buf.len(), None);
        if let Some(set) = &self.plain {
            let region = &buf[from.min(buf.len())..];
            for (pattern, owner) in set.patterns.iter().zip(&set.owners) {
                let k = suffix_prefix(region, pattern);
                if k > 0 && buf.len() - k < best.0 {
                    best = (buf.len() - k, Some(*owner));
                }
            }
        }
        if let Some(set) = &self.base64 {
            let view = Base64View::new(&buf[from.min(buf.len())..], from);
            for (pattern, owner) in set.patterns.iter().zip(&set.owners) {
                let k = suffix_prefix(&view.bytes, pattern);
                if k > 0 {
                    let start = view.offsets[view.bytes.len() - k];
                    if start < best.0 {
                        best = (start, Some(*owner));
                    }
                }
            }
        }
        best
    }
}

/// Los valores secretos que `mayo` conoce (§1.7, punto 3): las claves que
/// usa (proveedores, sesión de la cuenta, `MAYO_*` con nombre de secreto;
/// del llavero o del entorno) y los de `pass_env` con nombre de secreto. Lo
/// construye el binario al arrancar; vive solo en memoria y lo reciben, de
/// solo lectura, `ToolContext` y el motor. Su `Debug` muestra nombres, nunca
/// valores.
#[derive(Clone, Default)]
pub struct SecretSet {
    redaction: Arc<Redaction>,
    fingerprints: Vec<(String, Fingerprint)>,
}

impl fmt::Debug for SecretSet {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.debug_struct("SecretSet").field("coverage", &self.redaction.coverage()).finish()
    }
}

impl SecretSet {
    /// `values` (nombre, valor) en orden de prioridad: primero las claves de
    /// `mayo`, después `pass_env` en su orden. Un valor repetido se queda con
    /// el primer nombre.
    pub fn new(values: Vec<(String, String)>) -> Self {
        let mut seen = std::collections::HashSet::new();
        let values: Vec<(String, String)> =
            values.into_iter().filter(|(_, value)| seen.insert(value.clone())).collect();
        let fingerprints = values
            .iter()
            .filter_map(|(name, value)| Some((name.clone(), Fingerprint::new(value)?)))
            .collect();
        Self { redaction: Arc::new(Redaction::new(&values)), fingerprints }
    }

    /// Sin secretos (tests, o nadie configuró una clave).
    pub fn empty() -> Self {
        Self::default()
    }

    pub fn is_empty(&self) -> bool {
        self.redaction.coverage().is_empty()
    }

    /// Para crear un [`Redactor`] por tubería o redactar un resultado.
    pub fn redaction(&self) -> &Arc<Redaction> {
        &self.redaction
    }

    /// Qué cubre la redacción de cada valor, por nombre.
    pub fn coverage(&self) -> &[(String, Coverage)] {
        self.redaction.coverage()
    }

    /// Las huellas permanentes de N3b (todos los valores de 8+ caracteres,
    /// también los que la redacción dejó fuera por los topes).
    pub fn fingerprints(&self) -> &[(String, Fingerprint)] {
        &self.fingerprints
    }
}

/// Un tramo oculto del texto original.
struct Hit {
    start: usize,
    end: usize,
    owners: Vec<usize>,
}

#[derive(Default)]
struct State {
    keep_from: usize,
    hidden: Vec<String>,
    partial: bool,
    /// Cuántas veces se ocultó algo (para saber si una lectura trae algo nuevo).
    hits: usize,
}

impl State {
    fn note(&mut self, name: &str) {
        if !self.hidden.iter().any(|hidden| hidden == name) {
            self.hidden.push(name.to_owned());
        }
    }
}

/// Un texto ya oculto.
#[derive(Clone, PartialEq, Eq)]
pub struct Redacted {
    pub bytes: Vec<u8>,
    /// Nombres ocultados (nunca valores), sin repetir.
    pub hidden: Vec<String>,
    /// ¿Se ocultó una cola como secreto parcial al cerrar?
    pub partial: bool,
}

impl fmt::Debug for Redacted {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.debug_struct("Redacted")
            .field("bytes", &self.bytes.len())
            .field("hidden", &self.hidden)
            .field("partial", &self.partial)
            .finish()
    }
}

/// Redacción en streaming de una tubería: [`push`](Self::push) entrega solo
/// lo que ya no puede ser el principio de un secreto y retiene la cola
/// pendiente (como mucho `L − 1` bytes); [`finish`](Self::finish) cierra.
pub struct Redactor {
    redaction: Arc<Redaction>,
    pending: Vec<u8>,
    state: State,
    closed: bool,
}

impl fmt::Debug for Redactor {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.debug_struct("Redactor")
            .field("pending", &self.pending.len())
            .field("hidden", &self.state.hidden)
            .field("partial", &self.state.partial)
            .finish()
    }
}

impl Redactor {
    pub fn new(redaction: Arc<Redaction>) -> Self {
        Self { redaction, pending: Vec::new(), state: State::default(), closed: false }
    }

    /// Recibe un trozo de la tubería y devuelve lo que ya se puede entregar.
    pub fn push(&mut self, chunk: &[u8]) -> Vec<u8> {
        if self.closed {
            return Vec::new();
        }
        if self.redaction.is_empty() {
            return chunk.to_vec();
        }
        self.pending.extend_from_slice(chunk);
        let buf = std::mem::take(&mut self.pending);
        let out = self.redaction.step(&buf, false, &mut self.state);
        self.pending = buf[self.state.keep_from..].to_vec();
        out
    }

    /// Cierra la tubería: oculta lo que quedó completo y, si la cola mide
    /// [`PARTIAL_MIN`] bytes o más, la oculta como secreto parcial. Después
    /// de cerrar, `push` no entrega nada.
    pub fn finish(&mut self) -> Vec<u8> {
        if self.closed {
            return Vec::new();
        }
        self.closed = true;
        let buf = std::mem::take(&mut self.pending);
        self.redaction.step(&buf, true, &mut self.state)
    }

    /// Bytes retenidos ahora mismo.
    pub fn pending_len(&self) -> usize {
        self.pending.len()
    }

    /// Nombres ocultados hasta ahora (nunca valores).
    pub fn hidden(&self) -> &[String] {
        &self.state.hidden
    }

    /// ¿Se ocultó una cola como secreto parcial?
    pub fn partial(&self) -> bool {
        self.state.partial
    }

    /// Cuántas veces se ocultó algo hasta ahora (secretos enteros y colas).
    pub fn hits(&self) -> usize {
        self.state.hits
    }
}

/// Las formas de un valor (§1.7, punto 4): las que no son base64 (literal,
/// `%xx` × 2, hex × 2, UTF-16LE) y las base64 (base64 y base64url × 3
/// alineaciones, solo el núcleo: sin relleno ni los caracteres de los
/// bordes, que dependen de los bytes vecinos). Sin repetir.
fn forms_of(value: &str) -> (Vec<Vec<u8>>, Vec<Vec<u8>>) {
    let bytes = value.as_bytes();
    let utf16: Vec<u8> = value.encode_utf16().flat_map(u16::to_le_bytes).collect();
    let mut plain = vec![
        bytes.to_vec(),
        percent(bytes, true).into_bytes(),
        percent(bytes, false).into_bytes(),
        hex(bytes, false).into_bytes(),
        hex(bytes, true).into_bytes(),
        utf16,
    ];
    let mut encoded = Vec::with_capacity(6);
    for alphabet in [STANDARD, URL_SAFE] {
        for offset in 0..3 {
            encoded.push(base64_aligned(bytes, offset, alphabet).into_bytes());
        }
    }
    dedup(&mut plain);
    dedup(&mut encoded);
    (plain, encoded)
}

fn dedup(forms: &mut Vec<Vec<u8>>) {
    let mut seen = std::collections::HashSet::new();
    forms.retain(|form| !form.is_empty() && seen.insert(form.clone()));
}

/// El núcleo del base64 de `bytes` cuando va precedido de `offset` bytes
/// (0, 1 o 2) dentro de un base64 más largo: sin los caracteres que mezclan
/// bits de los vecinos (2 al principio con `offset` 1, 3 con 2; el último si
/// el grupo final queda incompleto).
pub(crate) fn base64_aligned(bytes: &[u8], offset: usize, alphabet: &[u8; 64]) -> String {
    let mut padded = vec![0u8; offset];
    padded.extend_from_slice(bytes);
    let encoded = base64(&padded, alphabet);
    let skip = match offset {
        0 => 0,
        1 => 2,
        _ => 3,
    };
    let drop_last = usize::from(!padded.len().is_multiple_of(3));
    encoded.get(skip..encoded.len().saturating_sub(drop_last)).unwrap_or_default().to_owned()
}

/// El texto sin los `\r`/`\n` que separan caracteres del alfabeto base64
/// (también los del final, si los precede uno), con el desplazamiento de
/// cada byte en el original (`base` + posición).
struct Base64View {
    bytes: Vec<u8>,
    offsets: Vec<usize>,
}

impl Base64View {
    fn new(buf: &[u8], base: usize) -> Self {
        let is_alphabet =
            |b: u8| b.is_ascii_alphanumeric() || matches!(b, b'+' | b'/' | b'-' | b'_' | b'=');
        let is_break = |b: u8| b == b'\r' || b == b'\n';
        // ¿El siguiente byte que no es salto es del alfabeto (o no hay)?
        let mut next_ok = vec![true; buf.len() + 1];
        for i in (0..buf.len()).rev() {
            next_ok[i] = if is_break(buf[i]) { next_ok[i + 1] } else { is_alphabet(buf[i]) };
        }
        let mut bytes = Vec::with_capacity(buf.len());
        let mut offsets = Vec::with_capacity(buf.len());
        let mut previous_alphabet = false;
        for (i, &b) in buf.iter().enumerate() {
            if is_break(b) && previous_alphabet && next_ok[i + 1] {
                continue;
            }
            previous_alphabet = is_alphabet(b);
            bytes.push(b);
            offsets.push(base + i);
        }
        Self { bytes, offsets }
    }
}

/// Largo del sufijo más largo de `text` que es prefijo **propio** de
/// `pattern` (KMP: lineal en `pattern` + lo que se mira de `text`).
fn suffix_prefix(text: &[u8], pattern: &[u8]) -> usize {
    if pattern.len() < 2 || text.is_empty() {
        return 0;
    }
    // Solo hace falta mirar los últimos `len − 1` bytes; si el primer byte
    // del patrón no está ahí, no hay cola.
    let window = &text[text.len().saturating_sub(pattern.len() - 1)..];
    if !window.contains(&pattern[0]) {
        return 0;
    }
    let mut pi = vec![0usize; pattern.len()];
    let mut k = 0;
    for i in 1..pattern.len() {
        while k > 0 && pattern[i] != pattern[k] {
            k = pi[k - 1];
        }
        if pattern[i] == pattern[k] {
            k += 1;
        }
        pi[i] = k;
    }
    let mut k = 0;
    for &byte in window {
        if k == pattern.len() {
            k = pi[k - 1];
        }
        while k > 0 && pattern[k] != byte {
            k = pi[k - 1];
        }
        if pattern[k] == byte {
            k += 1;
        }
    }
    if k == pattern.len() { pi[k - 1] } else { k }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn kinds(text: &str) -> Vec<(SecretKind, String)> {
        find_secrets(text).into_iter().map(|found| (found.kind, found.value)).collect()
    }

    #[test]
    fn encuentra_claves_privadas_pem() {
        for (text, label) in [
            (
                "-----BEGIN RSA PRIVATE KEY-----\nMIIEow\n-----END RSA PRIVATE KEY-----\n",
                "rsa private key",
            ),
            ("-----BEGIN PRIVATE KEY-----\nMIIEvQ\n-----END PRIVATE KEY-----", "private key"),
            (
                "x\n-----BEGIN OPENSSH PRIVATE KEY-----\nb3BlbnNzaA\n-----END OPENSSH PRIVATE KEY-----",
                "openssh private key",
            ),
            ("-----BEGIN EC PRIVATE KEY-----\nMHcCAQ (cortado)", "ec private key"),
            (
                "-----BEGIN PGP PRIVATE KEY BLOCK-----\nlQ\n-----END PGP PRIVATE KEY BLOCK-----",
                "pgp private key block",
            ),
        ] {
            let found = find_secrets(text);
            assert_eq!(found.len(), 1, "{text}");
            assert_eq!(found[0].kind, SecretKind::PrivateKey, "{text}");
            assert_eq!(found[0].name, label, "{text}");
            assert!(found[0].value.starts_with("-----BEGIN"), "{text}");
        }
    }

    #[test]
    fn encuentra_tokens_con_prefijo_conocido() {
        let cases = [
            ("Anthropic", "sk-ant-api03-AbCdEfGhIjKlMnOpQrStUvWxYz0123456789"),
            ("OpenRouter", "sk-or-v1-0123456789abcdef0123456789abcdef0123456789abcdef"),
            ("OpenAI", "sk-proj-AbCdEfGhIjKlMnOpQrStUvWx0123"),
            ("OpenAI", "sk-AbCdEfGhIjKlMnOpQrStUvWx01234567"),
            ("GitHub", "ghp_AbCdEfGhIjKlMnOpQrStUvWxYz0123456789"),
            ("GitHub", "gho_AbCdEfGhIjKlMnOpQrStUvWxYz0123456789"),
            ("GitHub", "github_pat_11ABCDEFG0123456789_abcdefghijKLMNOP"),
            ("GitLab", "glpat-AbCdEfGhIjKlMnOpQrSt"),
            ("AWS", "AKIAIOSFODNN7EXAMPLE"),
            ("Google", "AIzaSyA-0123456789abcdefghijklmnopqrstu"),
            ("Slack", "xoxb-1234567890-abcdefghij"),
            ("Stripe", "sk_live_0123456789abcdefghijKLMN"),
            ("Groq", "gsk_0123456789abcdefghijABCDEFGHIJ0123456789ab"),
            ("xAI", "xai-0123456789abcdefghijABCDEFGHIJ0123456789ab"),
            ("npm", "npm_0123456789abcdefghijABCDEFGHIJ012345"),
            ("Hugging Face", "hf_0123456789abcdefghijABCDEFGHIJ0123"),
            (
                "JWT",
                "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.dozjgNryP4J3jVmNHl0w5N_XgL0n3I9PlFUP0THsR8U",
            ),
        ];
        for (issuer, token) in cases {
            for text in [token.to_owned(), format!("clave: {token} fin"), format!("\"{token}\"")] {
                let found = find_secrets(&text);
                assert!(
                    found.iter().any(|f| f.kind == SecretKind::Token(issuer) && f.value == token),
                    "{issuer}: {text} → {found:?}"
                );
            }
        }
    }

    #[test]
    fn encuentra_asignaciones_con_nombre_de_secreto() {
        for (text, value) in [
            ("OPENAI_API_KEY=abc123def456ghi", "abc123def456ghi"),
            ("export GITHUB_TOKEN=tok_9f8e7d6c5b", "tok_9f8e7d6c5b"),
            ("DB_PASSWORD='hunter2hunter2'", "hunter2hunter2"),
            ("db.password = \"s3cr3t-pass\"", "s3cr3t-pass"),
            ("\"apiKey\": \"0a1b2c3d4e5f\"", "0a1b2c3d4e5f"),
            ("client_secret: abcd1234efgh", "abcd1234efgh"),
            ("$env:MY_SERVICE_TOKEN = \"zz99yy88xx77\"", "zz99yy88xx77"),
            ("const AUTH_TOKEN = 'q1w2e3r4t5y6';", "q1w2e3r4t5y6"),
            ("SMTP_PASSWD=correcthorsebattery", "correcthorsebattery"),
            ("AZURE_CREDENTIALS=9z8y7x6w5v4u", "9z8y7x6w5v4u"),
            ("NPM_AUTH=Zm9vYmFyYmF6cXV4", "Zm9vYmFyYmF6cXV4"),
            ("  SECRET=abcdefgh1", "abcdefgh1"),
        ] {
            let found = kinds(text);
            assert!(
                found.contains(&(SecretKind::Assignment, value.to_owned())),
                "{text} → {found:?}"
            );
        }
    }

    #[test]
    fn no_confunde_lo_que_no_es_secreto() {
        for text in [
            // `.env.example` con valores vacíos o marcadores.
            "OPENAI_API_KEY=\nGITHUB_TOKEN=\nDB_PASSWORD=",
            "OPENAI_API_KEY=sk-...\nANTHROPIC_API_KEY=<tu-clave>",
            "API_KEY=your-api-key-here\nSECRET=changeme123",
            "API_KEY=xxxxxxxxxxxx\nTOKEN=${GITHUB_TOKEN}\nPASSWORD=$DB_PASSWORD",
            "set API_KEY=%OPENAI_API_KEY%",
            // Referencias en código.
            "const apiKey = process.env.OPENAI_API_KEY;",
            "password = os.getenv(\"DB_PASSWORD\")",
            "let token = config[\"token\"];",
            // Anotaciones de tipo.
            "token: AccessTokenResponse,\napiKey: Option<String>,",
            // Hashes de `Cargo.lock`, UUID sueltos, commits.
            "checksum = \"5a1e7b3c9f0d2e4a6b8c0d1e2f3a4b5c6d7e8f9a0b1c2d3e4f5a6b7c8d9e0f1a\"",
            "id = \"550e8400-e29b-41d4-a716-446655440000\"",
            "commit 9372861f0a1b2c3d4e5f60718293a4b5c6d7e8f9",
            // Nombres que no son de secreto.
            "PATH=/usr/local/bin:/usr/bin\nHOME=/home/persona\nKEYBOARD=latin-american",
            // Prefijos sueltos o dentro de otra palabra.
            "sk-ant- y ghp_ y AKIA sin más",
            "risk-assessment-and-planning-document-v2",
            "-----BEGIN PUBLIC KEY-----\nMIIBIj\n-----END PUBLIC KEY-----",
            "-----BEGIN CERTIFICATE-----\nMIIC\n-----END CERTIFICATE-----",
        ] {
            assert!(find_secrets(text).is_empty(), "{text} → {:?}", find_secrets(text));
        }
    }

    #[test]
    fn no_repite_un_valor_ni_lo_muestra_en_debug() {
        let text = "OPENAI_API_KEY=sk-proj-AbCdEfGhIjKlMnOpQrStUvWx0123";
        let found = find_secrets(text);
        assert_eq!(found.len(), 1, "{found:?}");
        assert_eq!(&text[found[0].start..found[0].end], found[0].value);
        let debug = format!("{found:?}");
        assert!(!debug.contains("AbCdEf"), "{debug}");
        assert!(has_secret(text));
        assert!(!has_secret("nada por aquí"));
    }

    #[test]
    fn nombres_de_secreto() {
        for name in [
            "OPENAI_API_KEY",
            "GITHUB_TOKEN",
            "AWS_SECRET",
            "DB_PASSWORD",
            "MYPASSWORD_FILE",
            "SMTP_PASSWD",
            "GH_PAT",
            "GOOGLE_CREDENTIALS",
            "NPM_AUTH",
            "apiKey",
            "clientSecret",
            "client-secret",
            "db.password",
            "token",
            "SECRET",
            "APIKEY",
        ] {
            assert!(is_secret_name(name), "{name}");
        }
        for name in
            ["PATH", "HOME", "KEYBOARD", "AUTHOR", "TOKENIZER", "PATHEXT", "MAYO_HOME", "KEY"]
        {
            assert!(!is_secret_name(name), "{name}");
        }
    }

    #[test]
    fn huella_en_cada_forma() {
        let value = "sk-test-0123456789";
        let print = Fingerprint::new(value).expect("8+ caracteres");
        let bytes = value.as_bytes();
        for form in [
            value.to_owned(),
            percent(bytes, true),
            percent(bytes, false),
            hex(bytes, false),
            hex(bytes, true),
            base64(bytes, STANDARD),
            base64(bytes, URL_SAFE),
        ] {
            assert!(print.found_in(&format!("https://x.example/?q={form}&z=1")), "{form}");
        }
        // Dentro de un base64 más largo, alineado al principio.
        let longer = base64(format!("{value}-y-algo-más").as_bytes(), STANDARD);
        assert!(print.found_in(&longer), "{longer}");
        assert!(!print.found_in("sk-test-01234"));
        assert!(Fingerprint::new("corto").is_none());
        assert!(!format!("{print:?}").contains("sk-test"));
    }

    #[test]
    fn codificaciones_conocidas() {
        assert_eq!(base64(b"foobar", STANDARD), "Zm9vYmFy");
        assert_eq!(base64(b"fooba", STANDARD), "Zm9vYmE");
        assert_eq!(base64(b"\xfb\xff", STANDARD), "+/8");
        assert_eq!(base64(b"\xfb\xff", URL_SAFE), "-_8");
        assert_eq!(base64_core(b"fooba", STANDARD), "Zm9vYm");
        assert_eq!(hex(b"\x00\xab", false), "00ab");
        assert_eq!(hex(b"\x00\xab", true), "00AB");
        assert_eq!(percent(b"a/", true), "%61%2F");
        assert_eq!(percent(b"a/", false), "%61%2f");
    }
}

#[cfg(test)]
mod redaction_tests {
    use super::*;

    const NAME: &str = "OPENAI_API_KEY";
    const VALUE: &str = "sk-test-AbCdEf0123456789xyz";

    fn redaction() -> Arc<Redaction> {
        Arc::new(Redaction::new(&[(NAME.to_owned(), VALUE.to_owned())]))
    }

    /// Las 12 formas de §1.7 del valor, escritas dentro de otro texto.
    fn every_form(value: &str) -> Vec<(&'static str, Vec<u8>)> {
        let bytes = value.as_bytes();
        let mut forms = vec![
            ("literal", bytes.to_vec()),
            ("%XX", percent(bytes, true).into_bytes()),
            ("%xx", percent(bytes, false).into_bytes()),
            ("hex", hex(bytes, false).into_bytes()),
            ("HEX", hex(bytes, true).into_bytes()),
            ("utf-16le", value.encode_utf16().flat_map(u16::to_le_bytes).collect()),
        ];
        for (label, alphabet) in [("base64", STANDARD), ("base64url", URL_SAFE)] {
            for prefix in ["", "a", "ab"] {
                let mut text = prefix.as_bytes().to_vec();
                text.extend_from_slice(bytes);
                text.extend_from_slice(b"-cola");
                forms.push((label, base64(&text, alphabet).into_bytes()));
            }
            // Con relleno, solo.
            let mut padded = base64(bytes, alphabet);
            while !padded.len().is_multiple_of(4) {
                padded.push('=');
            }
            forms.push((label, padded.into_bytes()));
        }
        forms
    }

    fn leaks(out: &[u8]) -> bool {
        let text = String::from_utf8_lossy(out);
        text.contains("AbCdEf0123456789") || out.windows(VALUE.len()).any(|w| w == VALUE.as_bytes())
    }

    fn contains(haystack: &[u8], needle: &str) -> bool {
        haystack.windows(needle.len()).any(|w| w == needle.as_bytes())
    }

    #[test]
    fn oculta_cada_forma_de_una_vez() {
        let redaction = redaction();
        for (label, form) in every_form(VALUE) {
            let mut text = b"antes ".to_vec();
            text.extend_from_slice(&form);
            text.extend_from_slice(b" despues");
            let redacted = redaction.redact(&text);
            assert!(contains(&redacted.bytes, "[secreto oculto: OPENAI_API_KEY]"), "{label}");
            assert!(contains(&redacted.bytes, "antes "), "{label}");
            assert!(contains(&redacted.bytes, " despues"), "{label}");
            assert!(
                !contains(&redacted.bytes, std::str::from_utf8(&form[..12]).unwrap_or(""))
                    || label == "utf-16le",
                "{label}"
            );
            assert!(!leaks(&redacted.bytes), "{label}");
            assert_eq!(redacted.hidden, vec![NAME.to_owned()], "{label}");
            assert!(!redacted.partial, "{label}");
        }
    }

    #[test]
    fn oculta_base64_partido_en_lineas() {
        let redaction = redaction();
        let mut long = b"cabecera-".to_vec();
        long.extend_from_slice(VALUE.as_bytes());
        long.extend_from_slice(&[b'z'; 80]);
        let encoded = base64(&long, STANDARD);
        for (width, newline) in [(76, "\n"), (64, "\r\n"), (10, "\n"), (7, "\r\n")] {
            let mut text = String::from("certutil:\n");
            for line in encoded.as_bytes().chunks(width) {
                text.push_str(std::str::from_utf8(line).unwrap_or(""));
                text.push_str(newline);
            }
            let redacted = redaction.redact(text.as_bytes());
            assert!(contains(&redacted.bytes, "[secreto oculto: OPENAI_API_KEY]"), "{width}");
            assert!(contains(&redacted.bytes, "certutil:\n"), "{width}");
        }
        // Otros separadores quedan fuera (R21).
        let spaced: String = encoded.chars().flat_map(|c| [c, ' ']).collect();
        assert!(redaction.redact(spaced.as_bytes()).hidden.is_empty());
    }

    #[test]
    fn no_toca_lo_que_no_es_secreto() {
        let redaction = redaction();
        let text = "PATH=/usr/bin\nsk-test-AbC y otra cosa\r\nZm9vYmFy\n";
        let redacted = redaction.redact(text.as_bytes());
        assert_eq!(redacted.bytes, text.as_bytes());
        assert!(redacted.hidden.is_empty());
        let empty = Redaction::default();
        assert!(empty.is_empty());
        assert_eq!(empty.redact(VALUE.as_bytes()).bytes, VALUE.as_bytes());
    }

    #[test]
    fn retiene_solo_la_cola_pendiente() {
        let mut redactor = Redactor::new(redaction());
        assert_eq!(redactor.push(b"hola mundo\n"), b"hola mundo\n");
        assert_eq!(redactor.pending_len(), 0);
        assert_eq!(redactor.push(b"clave sk-te"), b"clave ");
        assert_eq!(redactor.pending_len(), 5);
        // Deja de poder ser una forma: se entrega sin ocultar.
        assert_eq!(redactor.push(b"rminal"), b"sk-terminal");
        assert_eq!(redactor.pending_len(), 0);
        let mut out = redactor.push(b" y sk-test-AbCdEf01");
        out.extend(redactor.push(b"23456789xyz fin"));
        out.extend(redactor.finish());
        assert_eq!(out, b" y [secreto oculto: OPENAI_API_KEY] fin");
        assert_eq!(redactor.hidden(), [NAME.to_owned()]);
        assert!(redactor.push(b"tarde").is_empty());
    }

    #[test]
    fn al_cerrar_oculta_la_cola_de_cuatro_bytes_o_mas() {
        for (tail, partial) in
            [("sk-test-AbCdEf", true), ("sk-t", true), ("sk-", false), ("s", false)]
        {
            let mut redactor = Redactor::new(redaction());
            let mut out = redactor.push(format!("salida {tail}").as_bytes());
            assert_eq!(out, b"salida ", "{tail}");
            out.extend(redactor.finish());
            let expected = if partial {
                "salida [secreto parcial oculto: OPENAI_API_KEY]".to_owned()
            } else {
                format!("salida {tail}")
            };
            assert_eq!(String::from_utf8_lossy(&out), expected, "{tail}");
            assert_eq!(redactor.partial(), partial, "{tail}");
            let oneshot = redaction().redact(format!("salida {tail}").as_bytes());
            assert_eq!(oneshot.bytes, out, "{tail}");
        }
    }

    /// Generador sencillo y repetible (sin depender de un crate de pruebas
    /// de propiedades).
    struct Rng(u64);
    impl Rng {
        fn next(&mut self) -> u64 {
            self.0 ^= self.0 << 13;
            self.0 ^= self.0 >> 7;
            self.0 ^= self.0 << 17;
            self.0
        }
        fn below(&mut self, n: usize) -> usize {
            (self.next() % n as u64) as usize
        }
    }

    fn noise(rng: &mut Rng, len: usize) -> Vec<u8> {
        const ALPHABET: &[u8] = b"abcdefsk-tAbC0123 \n\r=+/_%xyz";
        (0..len).map(|_| ALPHABET[rng.below(ALPHABET.len())]).collect()
    }

    fn stream(redactor: &mut Redactor, text: &[u8], cuts: &[usize]) -> Vec<u8> {
        let mut out = Vec::new();
        let mut at = 0;
        for &cut in cuts {
            out.extend(redactor.push(&text[at..cut]));
            assert!(redactor.pending_len() < redactor.redaction.longest_form());
            at = cut;
        }
        out.extend(redactor.push(&text[at..]));
        out.extend(redactor.finish());
        out
    }

    #[test]
    fn cortado_en_cualquier_byte_da_lo_mismo_que_de_una_vez() {
        let redaction = redaction();
        for (label, form) in every_form(VALUE) {
            let mut text = b"inicio ".to_vec();
            text.extend_from_slice(&form);
            text.extend_from_slice(b" medio ");
            text.extend_from_slice(&form);
            let oneshot = redaction.redact(&text);
            assert!(!leaks(&oneshot.bytes), "{label}");
            for cut in 0..=text.len() {
                let out = stream(&mut Redactor::new(redaction.clone()), &text, &[cut]);
                assert_eq!(out, oneshot.bytes, "{label} cortado en {cut}");
            }
        }
    }

    #[test]
    fn propiedad_con_ruido_y_cortes_al_azar() {
        let redaction = redaction();
        let forms = every_form(VALUE);
        let mut rng = Rng(0x9e37_79b9_7f4a_7c15);
        for _ in 0..400 {
            let len = rng.below(60);
            let mut text = noise(&mut rng, len);
            let (_, form) = &forms[rng.below(forms.len())];
            text.extend_from_slice(form);
            let len = rng.below(60);
            text.extend(noise(&mut rng, len));
            let mut cuts: Vec<usize> =
                (0..rng.below(6)).map(|_| rng.below(text.len() + 1)).collect();
            cuts.sort_unstable();
            let oneshot = redaction.redact(&text);
            let out = stream(&mut Redactor::new(redaction.clone()), &text, &cuts);
            assert_eq!(out, oneshot.bytes, "cortes {cuts:?}");
            assert!(!leaks(&out));
            assert!(contains(&out, "[secreto oculto: OPENAI_API_KEY]"));
        }
    }

    #[test]
    fn dos_tuberias_intercaladas_no_parten_un_secreto() {
        let redaction = redaction();
        let mut stdout = Redactor::new(redaction.clone());
        let mut stderr = Redactor::new(redaction.clone());
        let (a, b) = VALUE.as_bytes().split_at(10);
        let mut mixed = Vec::new();
        mixed.extend(stdout.push(a));
        mixed.extend(stderr.push(b"error: "));
        mixed.extend(stderr.push(a));
        mixed.extend(stdout.push(b));
        mixed.extend(stderr.push(b));
        mixed.extend(stdout.finish());
        mixed.extend(stderr.finish());
        assert!(!leaks(&mixed));
        assert_eq!(
            String::from_utf8_lossy(&mixed),
            "error: [secreto oculto: OPENAI_API_KEY][secreto oculto: OPENAI_API_KEY]"
        );
    }

    #[test]
    fn varios_valores_y_topes() {
        let values = vec![
            ("CORTA".to_owned(), "1234567".to_owned()),
            ("GITHUB_TOKEN".to_owned(), "ghp_0123456789abcdef".to_owned()),
            ("PEM".to_owned(), "x".repeat(600) + "y"),
            ("ENORME".to_owned(), "z".repeat(LITERAL_MAX + 1)),
        ];
        let redaction = Redaction::new(&values);
        assert_eq!(
            redaction.coverage().iter().map(|(_, c)| *c).collect::<Vec<_>>(),
            [
                Coverage::Omitted(Limit::TooShort),
                Coverage::AllForms,
                Coverage::LiteralOnly(Limit::TooLong),
                Coverage::Omitted(Limit::TooLong),
            ]
        );
        let text = format!("a {} b {} c", hex(b"ghp_0123456789abcdef", true), values[2].1);
        let redacted = redaction.redact(text.as_bytes());
        assert_eq!(
            String::from_utf8_lossy(&redacted.bytes),
            "a [secreto oculto: GITHUB_TOKEN] b [secreto oculto: PEM] c"
        );
        assert_eq!(redacted.hidden, ["GITHUB_TOKEN", "PEM"]);
        assert!(!format!("{redaction:?} {redacted:?}").contains("ghp_"));

        // Más de 256 valores: los últimos quedan fuera.
        let many: Vec<_> = (0..MAX_VALUES + 3)
            .map(|i| (format!("K{i}"), format!("valor-secreto-{i:04}")))
            .collect();
        let redaction = Redaction::new(&many);
        let omitted = redaction
            .coverage()
            .iter()
            .filter(|(_, c)| *c == Coverage::Omitted(Limit::Budget))
            .count();
        assert_eq!(omitted, 3);
        assert_eq!(redaction.coverage()[0].1, Coverage::AllForms);

        // Más de 2 MiB de patrones: todos a «solo literal», y fuera los últimos.
        let big: Vec<_> =
            (0..250).map(|i| (format!("B{i}"), format!("{i:04}{}", "z".repeat(500)))).collect();
        let redaction = Redaction::new(&big);
        assert!(
            redaction.coverage().iter().all(|(_, c)| *c == Coverage::LiteralOnly(Limit::Budget))
        );
        let huge: Vec<_> =
            (0..40).map(|i| (format!("H{i}"), format!("{i:04}{}", "w".repeat(60_000)))).collect();
        let redaction = Redaction::new(&huge);
        let kept =
            redaction.coverage().iter().filter(|(_, c)| !matches!(c, Coverage::Omitted(_))).count();
        assert!(
            kept * 60_004 <= MAX_PATTERN_BYTES && (kept + 1) * 60_004 > MAX_PATTERN_BYTES,
            "{kept}"
        );
        assert!(matches!(redaction.coverage()[39].1, Coverage::Omitted(Limit::Budget)));
    }

    #[test]
    fn el_secret_set_no_repite_valores_ni_los_muestra() {
        let set = SecretSet::new(vec![
            ("OPENAI_API_KEY".to_owned(), VALUE.to_owned()),
            ("clave de openai (llavero)".to_owned(), VALUE.to_owned()),
            ("CORTA".to_owned(), "1234".to_owned()),
            ("GH_TOKEN".to_owned(), "ghp_0123456789abcdef".to_owned()),
        ]);
        assert_eq!(
            set.coverage().iter().map(|(name, _)| name.as_str()).collect::<Vec<_>>(),
            ["OPENAI_API_KEY", "CORTA", "GH_TOKEN"]
        );
        assert_eq!(set.fingerprints().len(), 2);
        let debug = format!("{set:?}");
        assert!(debug.contains("OPENAI_API_KEY") && !debug.contains("sk-test"), "{debug}");
        let redacted = set.redaction().redact(format!("x {VALUE} y").as_bytes());
        assert_eq!(redacted.bytes, b"x [secreto oculto: OPENAI_API_KEY] y");
        assert!(SecretSet::empty().is_empty());
    }

    #[test]
    fn sufijo_que_es_prefijo_propio() {
        assert_eq!(suffix_prefix(b"xx abc", b"abcdef"), 3);
        assert_eq!(suffix_prefix(b"abcdef", b"abcdef"), 0);
        assert_eq!(suffix_prefix(b"abab", b"ababa"), 4);
        assert_eq!(suffix_prefix(b"aaaa", b"aaab"), 3);
        assert_eq!(suffix_prefix(b"zzz", b"abc"), 0);
    }

    /// Memoria del peor caso de los topes (`VALIDACION.md`):
    /// `cargo test -p mayo-permissions --release medir_memoria -- --ignored --nocapture`.
    #[test]
    #[ignore = "mide memoria y tiempo; se corre a mano en release"]
    #[allow(clippy::print_stderr)]
    fn medir_memoria_del_redactor() {
        let mut rng = Rng(0x2545_f491_4f6c_dd1d);
        let mut random = |len: usize| -> String {
            const ALPHABET: &[u8] =
                b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
            (0..len).map(|_| char::from(ALPHABET[rng.below(ALPHABET.len())])).collect()
        };
        let typical: Vec<_> = (0..5).map(|i| (format!("CLAVE_{i}"), random(100))).collect();
        // 256 valores con todas las formas, lo más largos que caben en 2 MiB.
        let all_forms: Vec<_> = (0..MAX_VALUES).map(|i| (format!("T{i}"), random(380))).collect();
        // Solo literal, 2 MiB.
        let literal: Vec<_> = (0..32).map(|i| (format!("L{i}"), random(LITERAL_MAX))).collect();
        let text: Vec<u8> = random(1 << 20).into_bytes();
        for (label, values) in [
            ("típico", typical),
            ("peor, todas las formas", all_forms),
            ("peor, solo literal", literal),
        ] {
            let started = std::time::Instant::now();
            let redaction = Arc::new(Redaction::new(&values));
            let built = started.elapsed();
            let patterns: usize = redaction
                .plain
                .iter()
                .chain(&redaction.base64)
                .flat_map(|s| &s.patterns)
                .map(Vec::len)
                .sum();
            let started = std::time::Instant::now();
            let mut redactor = Redactor::new(redaction.clone());
            for chunk in text.chunks(8 * 1024) {
                redactor.push(chunk);
            }
            redactor.finish();
            let streamed = started.elapsed();
            eprintln!(
                "{label}: {} valores, patrones {} KiB, memoria {} KiB, L {}, construir {built:?}, 1 MiB en trozos de 8 KiB {streamed:?}",
                values.len(),
                patterns / 1024,
                redaction.memory_usage() / 1024,
                redaction.longest_form(),
            );
            assert!(patterns <= MAX_PATTERN_BYTES);
        }
    }
}
