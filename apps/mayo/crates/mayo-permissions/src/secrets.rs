//! Secretos en texto (`docs/FASE5.md` §1.7, N3b).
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
//!
//! Nada de esto guarda ni muestra valores: los `Debug` están hechos a mano.

use std::fmt;
use std::sync::LazyLock;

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
