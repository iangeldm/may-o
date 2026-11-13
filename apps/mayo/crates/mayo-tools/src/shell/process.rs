//! Lanzar un comando en la consola del sistema, capturar lo que escribe y
//! poder matarlo con todo lo que haya lanzado.

use std::process::Stdio;
use std::sync::{Arc, Mutex, PoisonError};

use mayo_permissions::command::{
    CommandRisk, classify_command, fetches_network, is_compound_command, reads_secrets,
};
use mayo_permissions::gate::Action;
use mayo_permissions::path::ResolvedPath;
use mayo_permissions::secrets::{Redactor, SecretSet};
use mayo_permissions::split::{Dialect, command_prefix};
use serde::Deserialize;
use tokio::io::{AsyncRead, AsyncReadExt};
use tokio::process::{Child, Command};
use tokio::sync::mpsc;
use tokio::task::JoinHandle;

use crate::text::{Utf8Stream, clip};
use crate::{Plan, ToolContext, ToolError};

/// La consola que interpreta el comando.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Shell {
    Powershell,
    Cmd,
    Bash,
}

impl Shell {
    pub fn local() -> Self {
        if cfg!(windows) { Shell::Powershell } else { Shell::Bash }
    }

    fn is_supported(self) -> bool {
        match self {
            Shell::Powershell | Shell::Cmd => cfg!(windows),
            Shell::Bash => !cfg!(windows),
        }
    }

    pub fn label(self) -> &'static str {
        match self {
            Shell::Powershell => "powershell",
            Shell::Cmd => "cmd",
            Shell::Bash => "bash",
        }
    }
}

/// Un comando ya validado: con qué consola, dónde y qué permiso pide.
#[derive(Debug)]
pub(crate) struct Prepared {
    pub shell: Shell,
    pub cwd: ResolvedPath,
    pub plan: Plan,
    /// Vuelca variables de entorno o lee el llavero: su salida enciende
    /// `exposed` aunque no se reconozca un secreto en ella.
    pub reads_secrets: bool,
    /// Trae contenido de la red (`curl`, `iwr`, `git pull`…): su salida es
    /// externa, con este origen (`docs/SEGURIDAD.md` §1.1). Heurística.
    pub network: Option<String>,
}

/// Parte una línea de `cmd` en sus comandos (`&`, `&&`, `|`, `||`, saltos),
/// respetando comillas dobles y el escape `^`.
fn split_cmd(command: &str) -> Vec<String> {
    let mut parts = Vec::new();
    let mut current = String::new();
    let mut quoted = false;
    let mut chars = command.chars();
    while let Some(c) = chars.next() {
        match c {
            '"' => {
                quoted = !quoted;
                current.push(c);
            }
            '^' if !quoted => current.extend(chars.next()),
            '&' | '|' | '\n' | '\r' if !quoted => {
                parts.push(std::mem::take(&mut current));
            }
            _ => current.push(c),
        }
    }
    parts.push(current);
    parts.into_iter().map(|part| part.trim().to_owned()).filter(|part| !part.is_empty()).collect()
}

/// Valida un comando y arma su [`Plan`]. No lanza nada.
pub(crate) fn prepare(
    command: &str,
    cwd: Option<&str>,
    shell: Option<Shell>,
    background: bool,
    context: &ToolContext,
) -> Result<Prepared, ToolError> {
    if command.trim().is_empty() {
        return Err(ToolError::InvalidInput("`command` no puede estar vacío".into()));
    }
    let shell = shell.unwrap_or_else(Shell::local);
    if !shell.is_supported() {
        let available = if cfg!(windows) { "powershell o cmd" } else { "bash" };
        return Err(ToolError::InvalidInput(format!(
            "en este sistema no hay `{}`: usa {available}",
            shell.label()
        )));
    }
    let cwd = context.resolve(cwd.unwrap_or("."));

    let (risk, dialect, subject, remember) = match shell {
        Shell::Cmd => {
            // El analizador no entiende `cmd`: cada parte se mira como si
            // fuera PowerShell y nunca cuenta como «solo lectura». Las
            // reglas ven `cmd /c …` para que `git status*` no lo apruebe.
            let risk = split_cmd(command)
                .iter()
                .map(|part| classify_command(part, Dialect::PowerShell))
                .max()
                .unwrap_or(CommandRisk::Normal)
                .max(CommandRisk::Normal);
            (risk, Dialect::PowerShell, format!("cmd /c {command}"), Vec::new())
        }
        Shell::Powershell | Shell::Bash => {
            let dialect = if shell == Shell::Bash { Dialect::Posix } else { Dialect::PowerShell };
            let risk = classify_command(command, dialect);
            // «Sí, en esta sesión» aprueba el tipo de comando (`git commit`),
            // no una cadena de varios.
            let remember = if is_compound_command(command, dialect)
                || mayo_permissions::split_command(command, dialect).len() != 1
            {
                Vec::new()
            } else {
                let prefix = command_prefix(command);
                if prefix.is_empty() { Vec::new() } else { vec![format!("{prefix} *"), prefix] }
            };
            (risk, dialect, command.to_owned(), remember)
        }
    };

    let reads_secrets = match shell {
        Shell::Cmd => {
            split_cmd(command).iter().any(|part| reads_secrets(part, Dialect::PowerShell))
        }
        Shell::Powershell | Shell::Bash => reads_secrets(command, dialect),
    };
    let fetches = match shell {
        Shell::Cmd => {
            split_cmd(command).iter().any(|part| fetches_network(part, Dialect::PowerShell))
        }
        Shell::Powershell | Shell::Bash => fetches_network(command, dialect),
    };
    // El origen nombra el tipo de comando, no la línea entera (que podría
    // llevar datos).
    let network = fetches.then(|| format!("comando de red: {}", command_prefix(command)));

    let first_line = command.trim().lines().next().unwrap_or_default();
    let mut summary = format!("$ {}", clip(first_line, 120));
    if command.trim().lines().count() > 1 {
        summary.push_str(" …");
    }
    if shell == Shell::Cmd {
        summary.push_str(" (cmd)");
    }
    if background {
        summary.push_str(" (segundo plano)");
    }
    if context.display(&cwd.path) != "." {
        summary.push_str(&format!(" · en {}", context.display(&cwd.path)));
    }
    Ok(Prepared {
        shell,
        plan: Plan {
            action: Some(Action::Command { risk, cwd: cwd.clone(), dialect }),
            subject,
            summary,
            remember,
        },
        cwd,
        reads_secrets,
        network,
    })
}

/// `pwsh` (PowerShell 7) si está instalado; si no, el de Windows.
#[cfg(windows)]
fn powershell_program() -> &'static str {
    static PROGRAM: std::sync::OnceLock<&'static str> = std::sync::OnceLock::new();
    PROGRAM.get_or_init(|| {
        let found = std::env::var_os("PATH").is_some_and(|path| {
            std::env::split_paths(&path).any(|dir| dir.join("pwsh.exe").is_file())
        });
        if found { "pwsh.exe" } else { "powershell.exe" }
    })
}

/// Sin ventana de consola propia: el proceso no puede pintar ni leer en la
/// terminal de la TUI.
#[cfg(windows)]
const CREATE_NO_WINDOW: u32 = 0x0800_0000;

fn build(shell: Shell, command: &str) -> Command {
    match shell {
        #[cfg(windows)]
        Shell::Powershell => {
            // UTF-8 en la salida, sin barras de progreso, y el código de
            // salida del último programa (con `-Command` se perdería).
            let script = format!(
                "[Console]::OutputEncoding = [System.Text.Encoding]::UTF8\n\
                 $ProgressPreference = 'SilentlyContinue'\n\
                 {command}\n\
                 if (-not $?) {{ if ($LASTEXITCODE) {{ exit $LASTEXITCODE }} else {{ exit 1 }} }}"
            );
            let mut process = Command::new(powershell_program());
            process.args(["-NoLogo", "-NoProfile", "-NonInteractive", "-Command", &script]);
            process
        }
        #[cfg(windows)]
        Shell::Cmd => {
            let mut process = Command::new("cmd.exe");
            // `cmd` no sigue las reglas de comillas de los demás programas:
            // con `/s`, lo que va entre las comillas de fuera llega tal cual.
            process.raw_arg(format!("/d /s /c \"{command}\""));
            process
        }
        _ => {
            let mut process = Command::new("bash");
            process.args(["-c", command]);
            process
        }
    }
}

// ---- Entorno de los hijos (`docs/SEGURIDAD.md` §1.7, `pass_env`) -------------
//
// Un hijo cuyo comando eligió el modelo no hereda el entorno de `mayo` (las
// claves de proveedor suelen vivir en variables): recibe solo la base de su
// plataforma, `[shell] pass_env` de la persona y lo que fija `mayo`. Nombres
// exactos, sin prefijos ni comodines: una variable nueva con una clave no se
// cuela. Fuera a propósito (vuelven con `pass_env`): `SSH_AUTH_SOCK`,
// `GPG_AGENT_INFO`, `DBUS_SESSION_BUS_ADDRESS`, `DISPLAY`, `WAYLAND_DISPLAY`,
// `*_PROXY`, `NODE_OPTIONS`, `npm_config_*`, `VIRTUAL_ENV`, `CONDA_*`,
// `AWS_*`, `GOOGLE_APPLICATION_CREDENTIALS`, `KUBECONFIG`, `DOCKER_HOST`,
// `*_TOKEN`/`*_KEY`, `MAYO_*`, `COLORTERM`, `COMPUTERNAME`, `USERDOMAIN`,
// `LOGONSERVER`.

/// Las tres plataformas.
const BASE_COMMON: &[&str] = &[
    "PATH",
    "HOME",
    "LANG",
    "LANGUAGE",
    "LC_ALL",
    "LC_CTYPE",
    "LC_MESSAGES",
    "LC_COLLATE",
    "LC_NUMERIC",
    "LC_TIME",
    "LC_MONETARY",
    "TZ",
    "CARGO_HOME",
    "RUSTUP_HOME",
    "GOPATH",
    "JAVA_HOME",
];

#[cfg(windows)]
const BASE_PLATFORM: &[&str] = &[
    "SystemRoot",
    "windir",
    "SystemDrive",
    "ComSpec",
    "PATHEXT",
    "PSModulePath",
    "TEMP",
    "TMP",
    "USERPROFILE",
    "HOMEDRIVE",
    "HOMEPATH",
    "APPDATA",
    "LOCALAPPDATA",
    "ProgramData",
    "ProgramFiles",
    "ProgramFiles(x86)",
    "ProgramW6432",
    "CommonProgramFiles",
    "CommonProgramFiles(x86)",
    "CommonProgramW6432",
    "NUMBER_OF_PROCESSORS",
    "PROCESSOR_ARCHITECTURE",
    "PROCESSOR_ARCHITEW6432",
    "OS",
    "USERNAME",
];

#[cfg(target_os = "macos")]
const BASE_PLATFORM: &[&str] = &[
    "USER",
    "LOGNAME",
    "SHELL",
    "TERM",
    "TMPDIR",
    "__CF_USER_TEXT_ENCODING",
    "XDG_CONFIG_HOME",
    "XDG_CACHE_HOME",
    "XDG_DATA_HOME",
    "XDG_STATE_HOME",
    "XDG_CONFIG_DIRS",
    "XDG_DATA_DIRS",
    "XDG_RUNTIME_DIR",
];

#[cfg(not(any(windows, target_os = "macos")))]
const BASE_PLATFORM: &[&str] = &[
    "USER",
    "LOGNAME",
    "SHELL",
    "TMPDIR",
    "TERM",
    "XDG_CONFIG_HOME",
    "XDG_CACHE_HOME",
    "XDG_DATA_HOME",
    "XDG_STATE_HOME",
    "XDG_CONFIG_DIRS",
    "XDG_DATA_DIRS",
    "XDG_RUNTIME_DIR",
];

/// Lo que fija `mayo`: nada que espere a una persona (sin paginador ni
/// preguntas de git) y sin colores. Gana a `pass_env`.
const FIXED: &[(&str, &str)] =
    &[("GIT_TERMINAL_PROMPT", "0"), ("PAGER", "cat"), ("GIT_PAGER", "cat"), ("NO_COLOR", "1")];

/// ¿Es la misma variable? En Windows sin distinguir mayúsculas (suele
/// llamarse `Path`).
fn same_name(a: &str, b: &str) -> bool {
    if cfg!(windows) { a.eq_ignore_ascii_case(b) } else { a == b }
}

/// Las variables de `mayo` (nombre, valor).
pub(crate) fn parent_env() -> Vec<(String, String)> {
    std::env::vars_os()
        .filter_map(|(name, value)| Some((name.into_string().ok()?, value.into_string().ok()?)))
        .collect()
}

/// El entorno de un hijo: la base de la plataforma y `pass_env` tomados de
/// `parent` (con su nombre original; lo que no existe no se inventa) y lo
/// que fija `mayo`.
pub fn child_env(parent: &[(String, String)], pass_env: &[String]) -> Vec<(String, String)> {
    let mut env: Vec<(String, String)> = Vec::new();
    let mut add = |name: &str, value: &str| {
        if let Some(slot) = env.iter_mut().find(|(key, _)| same_name(key, name)) {
            *slot = (slot.0.clone(), value.to_owned());
        } else {
            env.push((name.to_owned(), value.to_owned()));
        }
    };
    let wanted =
        BASE_COMMON.iter().chain(BASE_PLATFORM).copied().chain(pass_env.iter().map(String::as_str));
    for name in wanted {
        if let Some((key, value)) = parent.iter().find(|(key, _)| same_name(key, name)) {
            add(key, value);
        }
    }
    for (name, value) in FIXED {
        add(name, value);
    }
    env
}

/// Lanza el comando con su salida entubada, sin entrada y con solo el
/// entorno `env` (ver [`child_env`]).
pub(crate) fn spawn(
    shell: Shell,
    command: &str,
    cwd: &str,
    env: &[(String, String)],
) -> Result<Child, ToolError> {
    match std::fs::metadata(cwd) {
        Ok(metadata) if metadata.is_dir() => {}
        Ok(_) => return Err(ToolError::failed(format!("{cwd} no es una carpeta."))),
        Err(error) => return Err(ToolError::io("usar como carpeta", cwd, &error)),
    }
    let mut process = build(shell, command);
    process
        .current_dir(cwd)
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .env_clear()
        .envs(env.iter().map(|(name, value)| (name, value)))
        .kill_on_drop(true);
    #[cfg(windows)]
    process.creation_flags(CREATE_NO_WINDOW);
    // Grupo propio: al matarlo caen también sus hijos.
    #[cfg(unix)]
    process.process_group(0);
    process
        .spawn()
        .map_err(|error| ToolError::failed(format!("No pude lanzar {}: {error}.", shell.label())))
}

/// Lo que se espera tras pedirle a un proceso que termine, antes de matarlo.
#[cfg(not(windows))]
const TERM_GRACE: std::time::Duration = std::time::Duration::from_millis(1500);

/// Manda una señal al grupo de procesos de `pid`.
#[cfg(not(windows))]
async fn signal_group(signal: &str, pid: u32) -> std::io::Result<std::process::ExitStatus> {
    Command::new("kill")
        .args([signal, "--", &format!("-{pid}")])
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .status()
        .await
}

/// Mata el proceso y todo lo que lanzó, y espera a que termine.
pub(crate) async fn kill_tree(child: &mut Child) {
    if let Some(pid) = child.id() {
        #[cfg(windows)]
        let mut killer = {
            let mut killer = Command::new("taskkill");
            killer.args(["/PID", &pid.to_string(), "/T", "/F"]).creation_flags(CREATE_NO_WINDOW);
            killer
        };
        #[cfg(not(windows))]
        let mut killer = {
            // Primero se pide por las buenas (TERM al grupo): un servidor o
            // una compilación pueden cerrar sus archivos. Si en `TERM_GRACE`
            // no cayó, KILL.
            let _ = signal_group("-TERM", pid).await;
            if tokio::time::timeout(TERM_GRACE, child.wait()).await.is_ok() {
                // El jefe cayó; lo que quede del grupo, también.
                let _ = signal_group("-KILL", pid).await;
                return;
            }
            let mut killer = Command::new("kill");
            killer.args(["-KILL", "--", &format!("-{pid}")]);
            killer
        };
        let _ =
            killer.stdin(Stdio::null()).stdout(Stdio::null()).stderr(Stdio::null()).status().await;
    }
    let _ = child.start_kill();
    let _ = child.wait().await;
}

/// Lo más que se guarda de la salida de un proceso.
const MAX_CAPTURE_BYTES: usize = 1024 * 1024;

#[derive(Debug, Default)]
struct CaptureInner {
    text: String,
    /// Bytes ya descartados del principio (la salida más vieja).
    dropped: usize,
    /// Nombres de los secretos ocultados (nunca valores), sin repetir.
    hidden: Vec<String>,
    /// Cuántas veces se ocultó algo, entre las dos tuberías.
    hits: usize,
}

/// Lo que se ocultó en una salida.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub(crate) struct Hidden {
    pub names: Vec<String>,
    pub hits: usize,
}

impl Hidden {
    /// Para el resumen de la persona: «oculto: OPENAI_API_KEY».
    pub(crate) fn note(&self) -> Option<String> {
        (self.hits > 0).then(|| format!("oculto: {}", self.names.join(", ")))
    }
}

/// Lo que un proceso ha escrito (stdout y stderr, en orden de llegada).
#[derive(Debug, Default)]
pub(crate) struct Capture {
    inner: Mutex<CaptureInner>,
}

impl Capture {
    fn push(&self, chunk: &str) {
        let mut inner = self.inner.lock().unwrap_or_else(PoisonError::into_inner);
        inner.text.push_str(chunk);
        if inner.text.len() > MAX_CAPTURE_BYTES {
            let mut cut = inner.text.len() - MAX_CAPTURE_BYTES / 2;
            while !inner.text.is_char_boundary(cut) {
                cut += 1;
            }
            inner.text.drain(..cut);
            inner.dropped += cut;
        }
    }

    /// Anota lo que un `Redactor` ocultó (antes de guardar su texto: quien
    /// lea el texto ve también la marca).
    fn note_hidden(&self, names: &[String], new_hits: usize) {
        let mut inner = self.inner.lock().unwrap_or_else(PoisonError::into_inner);
        for name in names {
            if !inner.hidden.contains(name) {
                inner.hidden.push(name.clone());
            }
        }
        inner.hits += new_hits;
    }

    /// Lo que se ocultó hasta ahora.
    pub(crate) fn hidden(&self) -> Hidden {
        let inner = self.inner.lock().unwrap_or_else(PoisonError::into_inner);
        Hidden { names: inner.hidden.clone(), hits: inner.hits }
    }

    /// Todo lo guardado y cuántos bytes se perdieron del principio.
    pub(crate) fn snapshot(&self) -> (String, usize) {
        let inner = self.inner.lock().unwrap_or_else(PoisonError::into_inner);
        (inner.text.clone(), inner.dropped)
    }

    /// Lo escrito desde `offset` (bytes desde el inicio del proceso) y el
    /// offset nuevo.
    pub(crate) fn since(&self, offset: usize) -> (String, usize) {
        let inner = self.inner.lock().unwrap_or_else(PoisonError::into_inner);
        let end = inner.dropped + inner.text.len();
        let mut start = offset.saturating_sub(inner.dropped).min(inner.text.len());
        while !inner.text.is_char_boundary(start) {
            start += 1;
        }
        (inner.text[start..].to_owned(), end)
    }
}

/// Lee un extremo de la tubería hasta que se cierra. Cada trozo pasa por
/// el `Redactor` de esta tubería **antes** de decodificarse y llegar a
/// `Capture` o a la salida en vivo (`docs/SEGURIDAD.md` §1.7, punto 4): el
/// original no se guarda en ningún sitio. Al cerrar, la cola retenida se
/// trata antes de dar la salida por terminada.
pub(crate) fn pump<R>(
    mut reader: R,
    capture: Arc<Capture>,
    live: Option<mpsc::Sender<String>>,
    mut redactor: Redactor,
) -> JoinHandle<()>
where
    R: AsyncRead + Unpin + Send + 'static,
{
    tokio::spawn(async move {
        let mut decoder = Utf8Stream::default();
        let mut buffer = vec![0u8; 8192];
        let mut hits = 0;
        loop {
            let safe = match reader.read(&mut buffer).await {
                Ok(0) | Err(_) => break,
                Ok(read) => redactor.push(&buffer[..read]),
            };
            note(&capture, &redactor, &mut hits);
            // Los finales de línea de Windows no le sirven al modelo.
            let text = decoder.push(&safe).replace("\r\n", "\n");
            if text.is_empty() {
                continue;
            }
            capture.push(&text);
            if let Some(live) = &live {
                let _ = live.send(text).await;
            }
        }
        let tail = redactor.finish();
        note(&capture, &redactor, &mut hits);
        let mut rest = decoder.push(&tail).replace("\r\n", "\n");
        rest.push_str(&decoder.finish());
        if !rest.is_empty() {
            capture.push(&rest);
            if let Some(live) = &live {
                let _ = live.send(rest).await;
            }
        }
    })
}

/// Pasa a `Capture` lo nuevo que ocultó el `Redactor`.
fn note(capture: &Capture, redactor: &Redactor, seen: &mut usize) {
    if redactor.hits() > *seen {
        capture.note_hidden(redactor.hidden(), redactor.hits() - *seen);
        *seen = redactor.hits();
    }
}

/// Empieza a leer stdout y stderr de un proceso recién lanzado, cada una
/// con su `Redactor` (un secreto que cada una escribió entero no se parte
/// al intercalarlas).
pub(crate) fn pump_both(
    child: &mut Child,
    capture: &Arc<Capture>,
    live: Option<&mpsc::Sender<String>>,
    secrets: &SecretSet,
) -> Vec<JoinHandle<()>> {
    let redactor = || Redactor::new(secrets.redaction().clone());
    let mut pumps = Vec::new();
    if let Some(stdout) = child.stdout.take() {
        pumps.push(pump(stdout, capture.clone(), live.cloned(), redactor()));
    }
    if let Some(stderr) = child.stderr.take() {
        pumps.push(pump(stderr, capture.clone(), live.cloned(), redactor()));
    }
    pumps
}

/// Espera a que las tuberías se vacíen. Un nieto que las dejó abiertas no
/// retiene el resultado: pasado un segundo se sueltan.
pub(crate) async fn drain(pumps: Vec<JoinHandle<()>>) {
    for pump in pumps {
        let abort = pump.abort_handle();
        if tokio::time::timeout(std::time::Duration::from_secs(1), pump).await.is_err() {
            abort.abort();
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parte_lineas_de_cmd() {
        assert_eq!(split_cmd("dir & del x"), vec!["dir", "del x"]);
        assert_eq!(split_cmd("a && b || c | d"), vec!["a", "b", "c", "d"]);
        assert_eq!(split_cmd(r#"echo "a & b" & c"#), vec![r#"echo "a & b""#, "c"]);
        assert_eq!(split_cmd("echo a ^& b"), vec!["echo a & b"]);
    }

    fn vars(list: &[(&str, &str)]) -> Vec<(String, String)> {
        list.iter().map(|(name, value)| ((*name).to_owned(), (*value).to_owned())).collect()
    }

    fn names(env: &[(String, String)]) -> Vec<&str> {
        env.iter().map(|(name, _)| name.as_str()).collect()
    }

    /// A24: lista permitida, no lista negada.
    #[test]
    fn el_hijo_solo_recibe_la_base_pass_env_y_lo_fijo() {
        let parent = vars(&[
            (if cfg!(windows) { "Path" } else { "PATH" }, "/bin"),
            ("LANG", "es_CO.UTF-8"),
            ("CARGO_HOME", "/opt/cargo"),
            ("ANTHROPIC_API_KEY", "sk-ant-x"),
            ("GITHUB_TOKEN", "ghp_x"),
            ("SSH_AUTH_SOCK", "/tmp/agent"),
            ("HTTPS_PROXY", "http://usuario:clave@proxy"),
            ("NODE_OPTIONS", "--require x.js"),
            ("AWS_SECRET_ACCESS_KEY", "aws"),
            ("MAYO_HOME", "/datos"),
            ("COMPUTERNAME", "PC"),
            ("PAGER", "less"),
        ]);
        let env = child_env(&parent, &[]);
        let got = names(&env);
        assert!(got.contains(&(if cfg!(windows) { "Path" } else { "PATH" })), "{got:?}");
        assert!(got.contains(&"LANG") && got.contains(&"CARGO_HOME"), "{got:?}");
        for blocked in [
            "ANTHROPIC_API_KEY",
            "GITHUB_TOKEN",
            "SSH_AUTH_SOCK",
            "HTTPS_PROXY",
            "NODE_OPTIONS",
            "AWS_SECRET_ACCESS_KEY",
            "MAYO_HOME",
            "COMPUTERNAME",
        ] {
            assert!(!got.contains(&blocked), "{blocked} no debe pasar: {got:?}");
        }
        // Lo que fija `mayo` gana; lo que no existe no se inventa.
        assert!(env.contains(&("PAGER".to_owned(), "cat".to_owned())));
        assert!(env.contains(&("NO_COLOR".to_owned(), "1".to_owned())));
        assert!(!got.contains(&"TZ") && !got.contains(&"HOME"), "{got:?}");

        // `pass_env` devuelve lo que la persona eligió, con su nombre original.
        let asked = if cfg!(windows) { "github_token" } else { "GITHUB_TOKEN" };
        let env = child_env(&parent, &[asked.to_owned(), "NO_EXISTE".to_owned()]);
        assert!(env.contains(&("GITHUB_TOKEN".to_owned(), "ghp_x".to_owned())), "{env:?}");
        assert!(!names(&env).contains(&"NO_EXISTE"));
        let unix_case = child_env(&parent, &["github_token".to_owned()]);
        assert_eq!(names(&unix_case).contains(&"GITHUB_TOKEN"), cfg!(windows));
    }

    /// A24 con un proceso de verdad: una clave del entorno de `mayo` no
    /// llega al hijo y `PATH` sí (se encuentran `cargo` y `git`).
    #[tokio::test]
    async fn un_hijo_real_no_ve_las_claves() {
        let mut parent = parent_env();
        parent.push(("ANTHROPIC_API_KEY".to_owned(), "sk-ant-no-debe-verse".to_owned()));
        let env = child_env(&parent, &[]);
        let cwd = std::env::temp_dir().to_string_lossy().into_owned();
        let shells: &[(Shell, &str)] = if cfg!(windows) {
            &[
                (
                    Shell::Powershell,
                    "Write-Output \"[$env:ANTHROPIC_API_KEY]\"; cargo --version; git --version",
                ),
                (Shell::Cmd, "echo [%ANTHROPIC_API_KEY%] & cargo --version & git --version"),
            ]
        } else {
            &[(Shell::Bash, "echo \"[$ANTHROPIC_API_KEY]\"; cargo --version; git --version")]
        };
        for (shell, command) in shells {
            let mut child = spawn(*shell, command, &cwd, &env).expect("lanza");
            let capture = Arc::new(Capture::default());
            let pumps = pump_both(&mut child, &capture, None, &SecretSet::empty());
            let status = child.wait().await.expect("espera");
            drain(pumps).await;
            let (text, _) = capture.snapshot();
            assert!(status.success(), "{shell:?}: {text}");
            assert!(!text.contains("sk-ant-no-debe-verse"), "{shell:?}: {text}");
            assert!(text.contains("cargo "), "{shell:?}: {text}");
            assert!(text.contains("git version"), "{shell:?}: {text}");
        }
    }

    #[test]
    fn la_captura_recorta_lo_viejo_y_sirve_por_tramos() {
        let capture = Capture::default();
        capture.push("hola ");
        let (first, offset) = capture.since(0);
        assert_eq!((first.as_str(), offset), ("hola ", 5));
        capture.push("mundo");
        assert_eq!(capture.since(offset), ("mundo".to_owned(), 10));
        assert_eq!(capture.since(10), (String::new(), 10));

        let big = "x".repeat(MAX_CAPTURE_BYTES);
        capture.push(&big);
        let (text, dropped) = capture.snapshot();
        assert!(text.len() <= MAX_CAPTURE_BYTES);
        assert!(dropped > 0);
        // Un lector atrasado recibe lo que queda, sin pánico.
        let (rest, end) = capture.since(3);
        assert_eq!(rest.len(), text.len());
        assert_eq!(end, dropped + text.len());
    }
}
