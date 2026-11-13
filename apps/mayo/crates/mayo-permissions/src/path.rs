//! Dónde puede tocar el agente. Toda ruta pasa por aquí antes de leer,
//! escribir o borrar: se resuelve (relativa a la carpeta de trabajo, `~`,
//! «Escritorio»…) y se clasifica.
//!
//! - bloqueada: el sistema (Windows, Program Files, `/etc`, `/System`…) y
//!   las rutas de red. Nunca.
//! - sensible: claves y secretos (`.ssh`, `.env`, `*.pem`…). Leerlas pide
//!   permiso: una página con instrucciones escondidas podría pedir que se
//!   las envíe.
//! - dentro / fuera de la carpeta de trabajo: fuera, escribir pide permiso.
//! - en una carpeta de la persona (Escritorio, Documentos…): crear algo
//!   nuevo no pide permiso; cambiar lo que ya existe, sí.
//!
//! Se clasifica la ruta **real**: un enlace o junction dentro de la carpeta
//! que apunta afuera (`mklink /J salida C:\Users\ana`) cuenta como afuera.

use crate::hardline::is_agent_spill;
use crate::re::{Lazy, detects, lazy_regex};

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Platform {
    Windows,
    Posix,
}

impl Platform {
    pub fn local() -> Self {
        if cfg!(windows) { Platform::Windows } else { Platform::Posix }
    }

    fn is_separator(self, c: char) -> bool {
        c == '/' || (self == Platform::Windows && c == '\\')
    }

    fn separator(self) -> char {
        if self == Platform::Windows { '\\' } else { '/' }
    }

    /// Windows y macOS no distinguen mayúsculas; Linux sí.
    fn case_insensitive(self) -> bool {
        self == Platform::Windows || (self == Platform::local() && cfg!(target_os = "macos"))
    }
}

/// Sigue enlaces y junctions: la ruta real, o un error si no existe.
pub type Realpath<'a> = &'a dyn Fn(&str) -> std::io::Result<String>;

#[derive(Debug, Clone, Copy, Default)]
pub struct Jail<'a> {
    pub root: &'a str,
    /// Otras carpetas permitidas (el spill del agente).
    pub also: &'a [&'a str],
}

#[derive(Clone, Copy)]
pub struct PathContext<'a> {
    /// La carpeta de trabajo de la conversación (absoluta).
    pub workspace: &'a str,
    /// La carpeta de la persona (`C:\Users\…`, `/Users/…`).
    pub home: &'a str,
    /// Carpetas con nombre: («escritorio», `C:\Users\…\Desktop`). La clave
    /// va en minúsculas y sin tildes.
    pub known: &'a [(&'a str, &'a str)],
    /// `C:\Windows` (de `%SystemRoot%`).
    pub system_root: Option<&'a str>,
    pub platform: Platform,
    /// Sin ella, el disco de este equipo (si la plataforma es la local).
    pub realpath: Option<Realpath<'a>>,
    /// Varias personas en un servidor: fuera de la jaula todo queda
    /// bloqueado (también por enlaces).
    pub jail: Option<Jail<'a>>,
}

impl std::fmt::Debug for PathContext<'_> {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.debug_struct("PathContext")
            .field("workspace", &self.workspace)
            .field("home", &self.home)
            .field("platform", &self.platform)
            .finish_non_exhaustive()
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ResolvedPath {
    /// Como la escribió el modelo, ya absoluta y limpia.
    pub path: String,
    /// La ruta real (enlaces y alias resueltos: `/var` → `/private/var`,
    /// nombres 8.3). Lo que nunca se toca se mira por las dos.
    pub real: String,
    pub blocked: bool,
    pub sensitive: bool,
    pub inside: bool,
    /// Dentro de Escritorio, Documentos, Descargas, Imágenes, Música o Videos.
    pub user_folder: bool,
}

/// Lo del sistema: ni leer para escribir ni borrar.
const BLOCKED_DIRS: &[&str] = &[
    "windows",
    "program files",
    "program files (x86)",
    "programdata\\microsoft",
    "$recycle.bin",
    "system volume information",
    "recovery",
    "boot",
];
const BLOCKED_POSIX: &[&str] = &[
    "/bin",
    "/sbin",
    "/boot",
    "/dev",
    "/etc",
    "/lib",
    "/lib64",
    "/proc",
    "/sys",
    "/usr",
    "/opt",
    "/private/etc",
    "/private/var/db",
    "/var/db",
    "/var/root",
    "/system",
    "/library",
    "/applications",
    "/cores",
];

/// Secretos de la persona: leerlos pide permiso.
const SENSITIVE_PARTS: &[&str] = &[
    ".ssh",
    ".aws",
    ".azure",
    ".gnupg",
    ".kube",
    ".docker",
    ".config\\gh",
    ".config\\gcloud",
    "appdata\\roaming\\microsoft\\credentials",
    "appdata\\local\\microsoft\\credentials",
    "appdata\\roaming\\microsoft\\protect",
    "appdata\\local\\google\\chrome\\user data",
    "appdata\\local\\microsoft\\edge\\user data",
    "appdata\\roaming\\mozilla\\firefox\\profiles",
    "appdata\\roaming\\may-o",
    "appdata\\roaming\\may-o-desktop",
    "appdata\\roaming\\mayo",
    "library\\keychains",
    "library\\cookies",
    "library\\application support\\google\\chrome",
    "library\\application support\\firefox",
    "library\\application support\\may-o",
    "library\\application support\\mayo",
    ".config\\google-chrome",
    ".mozilla",
    ".config\\may-o",
    ".local\\share\\mayo",
];
static SENSITIVE_FILES: Lazy = lazy_regex!(
    r"(?i)(^|\\)(\.env(\..*)?|id_[a-z0-9]+|.*\.(pem|key|pfx|p12|kdbx|ppk)|credentials(\.json)?|\.npmrc|\.pypirc|\.git-credentials|\.netrc)$"
);

/// Ruta como la escribió el modelo → absoluta y clasificada.
pub fn resolve_path(raw: &str, context: &PathContext<'_>) -> ResolvedPath {
    let platform = context.platform;
    let input = raw.trim();
    let input = input.strip_prefix(['"', '\'']).unwrap_or(input);
    let input = input.strip_suffix(['"', '\'']).unwrap_or(input);

    // «Documentos\Facturas»: la primera parte puede ser una carpeta con nombre.
    let mut pieces = input.split(['\\', '/']).filter(|piece| !piece.is_empty());
    let first = if input.starts_with(['\\', '/']) { "" } else { pieces.next().unwrap_or("") };
    let folded = fold_key(first);
    let known = context
        .known
        .iter()
        .find(|(name, _)| !folded.is_empty() && *name == folded)
        .map(|(_, folder)| *folder);

    let absolute = if let Some(folder) = known {
        let rest: Vec<&str> = pieces.collect();
        join(folder, &rest, platform)
    } else if let Some(rest) = input.strip_prefix('~') {
        format!("{}{}{rest}", context.home, platform.separator())
    } else {
        absolutize(context.workspace, input, platform)
    };
    let clean = normalize(&absolute, platform);

    // Lo bloqueado ni se toca en disco (una ruta de red tarda segundos en fallar).
    if is_blocked(&clean, context.system_root, platform) {
        return ResolvedPath {
            sensitive: is_sensitive(&clean, context.home, platform),
            real: clean.clone(),
            path: clean,
            blocked: true,
            inside: false,
            user_folder: false,
        };
    }
    let real = follow_links(&clean, context);
    let workspace = follow_links(context.workspace, context);
    ResolvedPath {
        blocked: is_blocked(&real, context.system_root, platform)
            || outside_jail(&clean, &real, context),
        sensitive: is_sensitive(&clean, context.home, platform)
            || is_sensitive(&real, context.home, platform),
        // Dentro solo si la ruta escrita Y la real lo están.
        inside: is_inside(&clean, context.workspace, platform)
            && is_inside(&real, &workspace, platform),
        user_folder: context.known.iter().any(|(_, folder)| {
            key(folder, platform) != key(context.home, platform)
                && is_inside(&real, &follow_links(folder, context), platform)
        }),
        path: clean,
        real,
    }
}

/// ¿Fuera de la jaula? La ruta escrita y la real tienen que estar dentro.
fn outside_jail(clean: &str, real: &str, context: &PathContext<'_>) -> bool {
    let Some(jail) = context.jail else { return false };
    let platform = context.platform;
    !std::iter::once(jail.root).chain(jail.also.iter().copied()).any(|root| {
        is_inside(clean, root, platform) && is_inside(real, &follow_links(root, context), platform)
    })
}

/// La ruta real: el ancestro más cercano que existe, con sus enlaces
/// resueltos, más lo que falta (lo que aún no existe no puede ser un enlace).
fn follow_links(target: &str, context: &PathContext<'_>) -> String {
    let platform = context.platform;
    let disk = |path: &str| -> std::io::Result<String> {
        let real = std::fs::canonicalize(path)?;
        Ok(strip_verbatim(&real.to_string_lossy()))
    };
    let resolve: Realpath<'_> = match context.realpath {
        Some(resolve) => resolve,
        None if platform == Platform::local() => &disk,
        None => return target.to_owned(),
    };
    let mut missing: Vec<String> = Vec::new();
    let mut current = target.to_owned();
    for _ in 0..64 {
        if let Ok(real) = resolve(&current) {
            missing.reverse();
            let rest: Vec<&str> = missing.iter().map(String::as_str).collect();
            return normalize(&join(&real, &rest, platform), platform);
        }
        let Some((parent, name)) = split_last(&current, platform) else {
            return target.to_owned();
        };
        missing.push(name);
        current = parent;
    }
    target.to_owned()
}

/// `\\?\C:\x` (lo que devuelve Windows al resolver) → `C:\x`.
fn strip_verbatim(path: &str) -> String {
    if let Some(unc) = path.strip_prefix(r"\\?\UNC\") {
        format!(r"\\{unc}")
    } else {
        path.strip_prefix(r"\\?\").unwrap_or(path).to_owned()
    }
}

/// La carpeta que contiene a `path` y su último nombre; `None` en una raíz.
fn split_last(path: &str, platform: Platform) -> Option<(String, String)> {
    let (root, parts) = components(path, platform);
    let (name, rest) = parts.split_last()?;
    Some((assemble(&root, rest, platform), (*name).to_owned()))
}

/// La raíz de una ruta («C:\», «\\», «/» o nada) y sus partes ya limpias
/// de `.` y `..`.
fn components(path: &str, platform: Platform) -> (String, Vec<&str>) {
    let (root, rest) = match platform {
        Platform::Posix => match path.strip_prefix('/') {
            Some(rest) => ("/".to_owned(), rest),
            None => (String::new(), path),
        },
        Platform::Windows => {
            let bytes = path.as_bytes();
            let is_sep = |index: usize| bytes.get(index).is_some_and(|b| *b == b'\\' || *b == b'/');
            if is_sep(0) && is_sep(1) {
                // Ruta de red: se conserva el `\\` para poder bloquearla.
                (r"\\".to_owned(), &path[2..])
            } else if bytes.len() >= 2 && bytes[0].is_ascii_alphabetic() && bytes[1] == b':' {
                (format!("{}:\\", &path[..1]), &path[2..])
            } else if is_sep(0) {
                ("\\".to_owned(), &path[1..])
            } else {
                (String::new(), path)
            }
        }
    };
    let mut parts: Vec<&str> = Vec::new();
    for piece in rest.split(|c| platform.is_separator(c)) {
        match piece {
            "" | "." => {}
            ".." => {
                // Por encima de la raíz no hay nada: se queda en ella.
                if parts.last().is_some_and(|last| *last != "..") {
                    parts.pop();
                } else if root.is_empty() {
                    parts.push("..");
                }
            }
            // Windows ignora los puntos y espacios finales de un nombre:
            // `.ssh.` y `id_rsa ` abren `.ssh` e `id_rsa`. Se clasifica el
            // nombre que de verdad se abre.
            other if platform == Platform::Windows => match other.trim_end_matches(['.', ' ']) {
                "" => parts.push(other),
                trimmed => parts.push(trimmed),
            },
            other => parts.push(other),
        }
    }
    (root, parts)
}

fn assemble(root: &str, parts: &[&str], platform: Platform) -> String {
    let body = parts.join(&platform.separator().to_string());
    if root.is_empty() && body.is_empty() { ".".to_owned() } else { format!("{root}{body}") }
}

/// Sin `.`, `..`, barras repetidas ni barra final (salvo en la raíz).
pub fn normalize(path: &str, platform: Platform) -> String {
    let (root, parts) = components(path, platform);
    assemble(&root, &parts, platform)
}

fn join(base: &str, rest: &[&str], platform: Platform) -> String {
    let mut out = base.to_owned();
    for piece in rest {
        out.push(platform.separator());
        out.push_str(piece);
    }
    out
}

/// `input` tal como se entiende desde `workspace`.
fn absolutize(workspace: &str, input: &str, platform: Platform) -> String {
    let (root, _) = components(input, platform);
    match (platform, root.as_str()) {
        // Relativa.
        (_, "") => format!("{workspace}{}{input}", platform.separator()),
        // `\carpeta` en Windows: en la unidad de la carpeta de trabajo.
        (Platform::Windows, "\\") => {
            let (drive, _) = components(workspace, platform);
            format!("{}{input}", drive.trim_end_matches('\\'))
        }
        _ => input.to_owned(),
    }
}

/// Para comparar: normalizada y, donde toca, en minúsculas.
fn key(value: &str, platform: Platform) -> String {
    let normal = normalize(value, platform);
    if platform.case_insensitive() { normal.to_lowercase() } else { normal }
}

/// ¿`child` está dentro de `parent` (o es la misma)?
fn is_inside(child: &str, parent: &str, platform: Platform) -> bool {
    let child = key(child, platform);
    let parent = key(parent, platform);
    if child == parent {
        return true;
    }
    match child.strip_prefix(&parent) {
        // `web-2` no está dentro de `web`: tiene que seguir una barra.
        Some(rest) => {
            parent.ends_with(platform.separator()) || rest.starts_with(platform.separator())
        }
        None => false,
    }
}

static DRIVE_ROOT: Lazy = lazy_regex!(r"(?i)^[a-z]:[\\/]*$");

/// La raíz de una unidad (`C:\`, `/`) o una ruta del sistema o de red.
pub fn is_blocked(target: &str, system_root: Option<&str>, platform: Platform) -> bool {
    if platform == Platform::Posix {
        if target.chars().all(|c| c == '/') {
            return true;
        }
        // En minúsculas también en Linux: bloquear de más /System no hace daño.
        let value = normalize(target, platform).to_lowercase();
        return BLOCKED_POSIX.iter().any(|dir| is_inside(&value, dir, platform));
    }
    if target.starts_with(r"\\") || target.starts_with("//") {
        return true;
    }
    if detects(&DRIVE_ROOT, target) {
        return true;
    }
    if has_windows_alias(target) {
        return true;
    }
    let value = key(target, platform);
    if system_root.is_some_and(|root| is_inside(&value, root, platform)) {
        return true;
    }
    let drive: String = value.chars().take(3).collect();
    BLOCKED_DIRS.iter().any(|dir| is_inside(&value, &format!("{drive}{dir}"), platform))
}

/// Nombres de dispositivo de Windows: existen en cualquier carpeta.
const WINDOWS_DEVICES: &[&str] = &[
    "con", "prn", "aux", "nul", "conin$", "conout$", "com0", "com1", "com2", "com3", "com4",
    "com5", "com6", "com7", "com8", "com9", "lpt0", "lpt1", "lpt2", "lpt3", "lpt4", "lpt5", "lpt6",
    "lpt7", "lpt8", "lpt9",
];

/// Formas de nombrar en Windows algo distinto de lo que parece: un flujo
/// alterno (`notas.txt:oculto`, `.env::$DATA`: el mismo archivo con otro
/// nombre, que se saltaría la lista de secretos) o un dispositivo (`NUL`,
/// `COM1`, también con extensión). Nunca se tocan.
fn has_windows_alias(target: &str) -> bool {
    let (_, parts) = components(target, Platform::Windows);
    parts.iter().any(|part| {
        if part.contains(':') {
            return true;
        }
        let stem = part.split('.').next().unwrap_or(part).trim_end().to_lowercase();
        WINDOWS_DEVICES.contains(&stem.as_str())
    })
}

/// ¿Guarda claves o secretos? Solo mira el texto de la ruta (sirve para
/// saltarse archivos al recorrer una carpeta sin resolver cada uno).
pub fn is_sensitive(target: &str, home: &str, platform: Platform) -> bool {
    // Todo con `\` y en minúsculas: una sola lista para los dos sistemas.
    let value = target.replace('/', "\\").to_lowercase();
    if is_agent_spill(&value) {
        return false;
    }
    let home_key = home.replace('/', "\\").to_lowercase();
    let home_key = home_key.trim_end_matches('\\');
    SENSITIVE_PARTS.iter().any(|part| {
        // En macOS/Linux, Library, .config y .local solo cuentan dentro de la carpeta personal.
        let home_only = platform == Platform::Posix
            && ["library\\", ".config\\", ".local\\"].iter().any(|prefix| part.starts_with(prefix));
        if home_only {
            value.starts_with(&format!("{home_key}\\{part}"))
        } else {
            // Sin exigir límite de palabra: preguntar de más no hace daño.
            value.contains(&format!("\\{part}"))
        }
    }) || detects(&SENSITIVE_FILES, &value)
}

/// «Escritorio», «descargas» → la clave de `known` (minúsculas, sin tildes).
fn fold_key(text: &str) -> String {
    text.to_lowercase()
        .chars()
        .filter_map(|c| match c {
            'á' | 'à' | 'ä' | 'â' => Some('a'),
            'é' | 'è' | 'ë' | 'ê' => Some('e'),
            'í' | 'ì' | 'ï' | 'î' => Some('i'),
            'ó' | 'ò' | 'ö' | 'ô' => Some('o'),
            'ú' | 'ù' | 'ü' | 'û' => Some('u'),
            'ñ' => Some('n'),
            'a'..='z' => Some(c),
            _ => None,
        })
        .collect()
}

#[cfg(test)]
pub(crate) mod tests {
    use super::*;

    /// Un disco sin enlaces: cada ruta es su propia ruta real.
    pub(crate) fn no_links(path: &str) -> std::io::Result<String> {
        Ok(path.to_owned())
    }

    pub(crate) const KNOWN: &[(&str, &str)] =
        &[("escritorio", r"C:\Users\ana\Desktop"), ("descargas", r"C:\Users\ana\Downloads")];

    pub(crate) fn windows() -> PathContext<'static> {
        PathContext {
            workspace: r"C:\Users\ana\Proyectos\web",
            home: r"C:\Users\ana",
            known: KNOWN,
            system_root: Some(r"C:\Windows"),
            platform: Platform::Windows,
            realpath: Some(&no_links),
            jail: None,
        }
    }

    fn posix_context() -> PathContext<'static> {
        PathContext {
            workspace: "/home/ana/web",
            home: "/home/ana",
            known: &[("descargas", "/home/ana/Downloads")],
            system_root: None,
            platform: Platform::Posix,
            realpath: Some(&no_links),
            jail: None,
        }
    }

    fn at(raw: &str) -> ResolvedPath {
        resolve_path(raw, &windows())
    }

    #[test]
    fn resuelve_relativas_virgulilla_y_carpetas_con_nombre() {
        assert_eq!(at(r"src\app.ts").path, r"C:\Users\ana\Proyectos\web\src\app.ts");
        assert_eq!(at("~/Documents").path, r"C:\Users\ana\Documents");
        assert_eq!(at("Escritorio").path, r"C:\Users\ana\Desktop");
        assert_eq!(at("Descargas/Facturas").path, r"C:\Users\ana\Downloads\Facturas");
        assert_eq!(at(r#""src/a b.ts""#).path, r"C:\Users\ana\Proyectos\web\src\a b.ts");
        assert_eq!(at(r"\tmp\x").path, r"C:\tmp\x");
        assert_eq!(at(r"a\.\b\..\c").path, r"C:\Users\ana\Proyectos\web\a\c");
    }

    #[test]
    fn sabe_que_esta_dentro_de_la_carpeta_de_trabajo() {
        assert!(at("./notas.md").inside);
        assert!(at(r"c:\users\ana\proyectos\WEB\a").inside);
        assert!(at(".").inside);
        assert!(!at(r"..\otra").inside);
        assert!(!at(r"C:\Users\ana\Proyectos\web-2").inside);
        assert!(!at(r"src\..\..\..\fuera.txt").inside);
    }

    #[test]
    fn bloquea_el_sistema_las_raices_y_las_rutas_de_red() {
        for blocked in [
            r"C:\Windows\System32",
            r"C:\Program Files\App",
            r"D:\Program Files (x86)",
            r"C:\",
            r"\\servidor\compartida",
            r"..\..\..\..\Windows\win.ini",
        ] {
            assert!(at(blocked).blocked, "{blocked}");
        }
        assert!(!at(r"C:\Users\ana\Documents").blocked);
        assert!(!at(r"C:\WindowsApps-mias\x").blocked);
    }

    #[test]
    fn los_alias_de_windows_no_se_saltan_la_clasificacion() {
        // Puntos y espacios finales: Windows abre el nombre sin ellos.
        assert!(at(r"C:\Users\ana\.ssh.\id_rsa").sensitive);
        assert!(at(r"C:\Users\ana\Proyectos\web\id_rsa ").sensitive);
        assert!(at(r".env.").sensitive);
        assert_eq!(at(r"src.\main.rs. ").path, r"C:\Users\ana\Proyectos\web\src\main.rs");
        assert!(at(r"C:\Windows.\System32").blocked);
        // Flujos alternos: el mismo archivo con otro nombre.
        assert!(at(r".env::$DATA").blocked);
        assert!(at(r"notas.txt:oculto").blocked);
        // Dispositivos, con o sin extensión, en cualquier carpeta.
        for device in ["NUL", "con", r"src\COM1", "aux.txt", r"C:\Users\ana\lpt1.log"] {
            assert!(at(device).blocked, "{device}");
        }
        // Nombres parecidos que son archivos normales.
        for normal in ["console.rs", "nulo.txt", "com10.txt", "auxiliar/x.rs"] {
            assert!(!at(normal).blocked, "{normal}");
        }
    }

    #[test]
    fn marca_los_secretos() {
        for secret in
            ["~/.ssh/id_rsa", ".env", ".env.local", r"certs\server.pem", "~/.aws/credentials"]
        {
            assert!(at(secret).sensitive, "{secret}");
        }
        assert!(!at("README.md").sensitive);
        assert!(!at("src/environment.ts").sensitive);
        assert!(at(r"C:\Users\ana\AppData\Roaming\mayo\v2\config.toml").sensitive);
    }

    #[test]
    fn las_carpetas_de_la_persona() {
        assert!(at("Descargas/Facturas").user_folder);
        assert!(!at("Descargas/Facturas").inside);
        assert!(!at("~/otra/cosa").user_folder);
    }

    #[test]
    fn un_enlace_que_apunta_afuera_cuenta_como_afuera() {
        let junction = |path: &str| -> std::io::Result<String> {
            Ok(path.replace(r"C:\Users\ana\Proyectos\web\salida", r"C:\Users\ana"))
        };
        let context = PathContext { realpath: Some(&junction), ..windows() };
        let through = resolve_path(r"salida\.ssh\id_rsa", &context);
        assert!(!through.inside, "la ruta real está fuera");
        assert!(through.sensitive, "y es un secreto");
        assert!(resolve_path(r"src\app.ts", &context).inside);

        let to_system = |path: &str| -> std::io::Result<String> {
            Ok(path.replace(r"C:\Users\ana\Proyectos\web\sys", r"C:\Windows"))
        };
        let context = PathContext { realpath: Some(&to_system), ..windows() };
        assert!(resolve_path(r"sys\win.ini", &context).blocked);
    }

    #[test]
    fn lo_que_aun_no_existe_se_resuelve_desde_su_ancestro() {
        // Solo existe la carpeta de trabajo, y es un enlace a otro disco.
        let only_workspace = |path: &str| -> std::io::Result<String> {
            if path.eq_ignore_ascii_case(r"C:\Users\ana\Proyectos\web") {
                Ok(r"D:\repos\web".to_owned())
            } else {
                Err(std::io::ErrorKind::NotFound.into())
            }
        };
        let context = PathContext { realpath: Some(&only_workspace), ..windows() };
        assert!(resolve_path(r"nueva\carpeta\a.txt", &context).inside);
    }

    #[test]
    fn la_jaula_bloquea_todo_lo_de_fuera() {
        let jail = Jail { root: r"C:\srv\ana\files", also: &[r"C:\srv\ana\data\spill"] };
        let context = PathContext {
            workspace: r"C:\srv\ana\files",
            home: r"C:\srv\ana",
            jail: Some(jail),
            ..windows()
        };
        assert!(!resolve_path("notas.md", &context).blocked);
        assert!(!resolve_path(r"C:\srv\ana\data\spill\x.txt", &context).blocked);
        assert!(resolve_path(r"C:\srv\otra\files\x", &context).blocked);
        assert!(resolve_path(r"..\data\mayo.db", &context).blocked);

        let escape = |path: &str| -> std::io::Result<String> {
            Ok(path.replace(r"C:\srv\ana\files\truco", r"C:\srv\otra"))
        };
        let context = PathContext { realpath: Some(&escape), ..context };
        assert!(resolve_path(r"truco\secreto.txt", &context).blocked);
    }

    #[test]
    fn posix() {
        let context = posix_context();
        let at = |raw: &str| resolve_path(raw, &context);
        assert_eq!(at("src/../a.ts").path, "/home/ana/web/a.ts");
        assert_eq!(at("~/x").path, "/home/ana/x");
        assert!(at("src/a.ts").inside);
        assert!(!at("/home/ana/web2/a").inside);
        for blocked in ["/", "/etc/passwd", "/usr/bin/env", "/System/Library", "../../../etc/hosts"]
        {
            assert!(at(blocked).blocked, "{blocked}");
        }
        assert!(!at("/home/ana/etc/x").blocked);
        assert!(at("~/.config/gh/hosts.yml").sensitive);
        assert!(at("~/.local/share/mayo/v2/config.toml").sensitive);
        // Fuera de la carpeta personal, `.config/may-o` es un nombre cualquiera.
        assert!(!at("/srv/app/.config/may-o/x").sensitive);
        assert!(at("Descargas/a.pdf").user_folder);
    }

    #[test]
    fn normaliza() {
        assert_eq!(normalize(r"C:\a\\b\.\c\..\d\", Platform::Windows), r"C:\a\b\d");
        assert_eq!(normalize(r"C:\..\..", Platform::Windows), r"C:\");
        assert_eq!(normalize("c:/x/y", Platform::Windows), r"c:\x\y");
        assert_eq!(normalize("/a/./b//c/..", Platform::Posix), "/a/b");
        assert_eq!(normalize("/..", Platform::Posix), "/");
        assert_eq!(normalize("../x", Platform::Posix), "../x");
        assert_eq!(strip_verbatim(r"\\?\C:\x"), r"C:\x");
        assert_eq!(strip_verbatim(r"\\?\UNC\srv\share"), r"\\srv\share");
    }
}
