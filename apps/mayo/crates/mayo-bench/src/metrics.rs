//! Las métricas de proceso: cada una lanza el `mayo` de un lado contra el
//! modelo simulado y devuelve sus valores. Una corrida que falla (código de
//! salida, respuesta que no llega, tope de tiempo) hace fallar la métrica:
//! nunca se mezcla un valor roto con los buenos.

use std::ffi::OsString;
use std::path::{Path, PathBuf};
use std::process::Command;
use std::sync::Arc;
use std::time::Duration;

use anyhow::{Context as _, bail, ensure};
use serde_json::{Value, json};

use crate::fake_model::{self, FakeModel, Script};
use crate::measurement::{Batch, Measurement, Side, Unit, unix_now};
use crate::process::time_process;
use crate::pty::Terminal;
use crate::repo::{self, Repo};
use crate::rss::rss;
use crate::sandbox::Sandbox;

/// Lo que dice el modelo simulado en `p_hello`: se busca en la salida para
/// saber que la respuesta llegó de verdad.
const HELLO_REPLY: &str = "Hola, soy el modelo simulado de mayo-bench.";

/// Tope por corrida de proceso: nada de lo medido debería acercarse.
const PROCESS_LIMIT: Duration = Duration::from_secs(60);
/// Tope para que la TUI se vea lista o muestre una tecla o una respuesta.
const SCREEN_LIMIT: Duration = Duration::from_secs(30);
/// Cuánto tiene que pasar sin dibujar nada para dar la TUI por quieta.
const QUIET: Duration = Duration::from_millis(750);

/// Mensajes enviados en `rss_200` (cada uno con su respuesta: 200 en total).
const RSS_MESSAGES: usize = 100;

/// Con qué empieza lo tecleado en `key_to_frame`: no aparece en ninguna
/// otra parte de la pantalla, así que encontrarlo es encontrar el compositor.
const KEY_PREFIX: &str = "zq";
/// Letras tecleadas antes de vaciar el compositor (para que no salte de línea).
const KEYS_PER_LINE: usize = 20;

/// Las métricas de proceso.
#[derive(Debug, Clone, Copy, PartialEq, Eq, clap::ValueEnum)]
pub enum Metric {
    /// Desde lanzar el proceso hasta que la TUI muestra el compositor listo.
    #[value(name = "tui_startup")]
    TuiStartup,
    /// Desde escribir una tecla en la PTY hasta que su carácter se ve.
    #[value(name = "key_to_frame")]
    KeyToFrame,
    /// `mayo -p "hola"` contra el modelo simulado, hasta el exit.
    #[value(name = "p_hello")]
    PHello,
    /// Memoria residente con la TUI lista y quieta.
    #[value(name = "rss_idle")]
    RssIdle,
    /// Memoria residente tras 100 mensajes y sus 100 respuestas.
    #[value(name = "rss_200")]
    Rss200,
    /// Lo que ocupa instalado (Rust: el binario de release).
    #[value(name = "installed_size")]
    InstalledSize,
    /// Un `-p` que pide `fs_grep` sobre el repo sintético, menos `p_hello`.
    #[value(name = "fs_grep_repo")]
    FsGrepRepo,
    /// Un `-p` que pide `fs_find` sobre el repo sintético, menos `p_hello`.
    #[value(name = "fs_find_repo")]
    FsFindRepo,
}

impl Metric {
    pub const ALL: &[Metric] = &[
        Metric::TuiStartup,
        Metric::KeyToFrame,
        Metric::PHello,
        Metric::RssIdle,
        Metric::Rss200,
        Metric::InstalledSize,
        Metric::FsGrepRepo,
        Metric::FsFindRepo,
    ];

    pub fn name(self) -> &'static str {
        match self {
            Metric::TuiStartup => "tui_startup",
            Metric::KeyToFrame => "key_to_frame",
            Metric::PHello => "p_hello",
            Metric::RssIdle => "rss_idle",
            Metric::Rss200 => "rss_200",
            Metric::InstalledSize => "installed_size",
            Metric::FsGrepRepo => "fs_grep_repo",
            Metric::FsFindRepo => "fs_find_repo",
        }
    }
}

/// Lo que la TUI de un lado muestra en cada estado: lo único que el
/// ejecutor PTY sabe de ella.
#[derive(Debug, Clone, Copy)]
pub struct Markers {
    /// El compositor vacío y listo para escribir.
    pub composer: &'static str,
    /// La TUI quieta, sin turno en curso.
    pub idle: &'static str,
}

/// Las de `crates/mayo-tui/src/view.rs`.
pub const RUST_MARKERS: Markers = Markers { composer: "Escribe un mensaje…", idle: "● listo" };

/// Qué `mayo` se mide y cómo se lanza.
#[derive(Debug, Clone)]
pub struct Target {
    pub side: Side,
    /// Rust: el binario.
    pub program: PathBuf,
    /// Argumentos que van antes de los de cada medición.
    pub prefix_args: Vec<OsString>,
    pub markers: Markers,
}

impl Target {
    pub fn rust(binary: PathBuf) -> anyhow::Result<Self> {
        ensure!(
            binary.is_file(),
            "no encuentro el binario de mayo en {} (compílalo con `cargo build --release -p \
             mayo` o pasa --mayo <ruta>)",
            binary.display()
        );
        Ok(Self {
            side: Side::Rust,
            program: binary,
            prefix_args: Vec::new(),
            markers: RUST_MARKERS,
        })
    }

    fn args(&self, args: &[&str]) -> Vec<OsString> {
        self.prefix_args.iter().cloned().chain(args.iter().map(OsString::from)).collect()
    }

    /// Un `Command` que lanza este `mayo` con `args`, aislado en `sandbox`.
    fn command(&self, sandbox: &Sandbox, args: &[&str]) -> Command {
        let mut command = Command::new(&self.program);
        command.args(self.args(args));
        sandbox.apply(&mut command);
        command
    }

    /// Abre la TUI de este `mayo` en una PTY, aislada en `sandbox`.
    fn tui(&self, sandbox: &Sandbox) -> anyhow::Result<Terminal> {
        Terminal::open(&self.program, &self.args(&[]), &sandbox.project, &sandbox.vars())
    }
}

/// Mide `metrics` en `target`, `runs` veces cada una.
pub fn measure(target: &Target, metrics: &[Metric], runs: usize) -> anyhow::Result<Batch> {
    ensure!(runs > 0, "hace falta al menos una corrida");
    let mut measurements = Vec::new();
    // El repo sintético se genera una vez y lo comparten las dos de `fs_*`.
    let mut repo: Option<RepoBench> = None;
    for metric in metrics {
        let measurement = match metric {
            Metric::TuiStartup => tui_startup(target, runs),
            Metric::KeyToFrame => key_to_frame(target, runs),
            Metric::PHello => p_hello(target, runs),
            Metric::RssIdle => rss_idle(target, runs),
            Metric::Rss200 => rss_200(target, runs),
            Metric::InstalledSize => installed_size(target, runs),
            Metric::FsGrepRepo | Metric::FsFindRepo => {
                let ready = match repo.take() {
                    Some(ready) => ready,
                    None => RepoBench::new()?,
                };
                let measurement = fs_repo(target, &ready, *metric, runs);
                repo = Some(ready);
                measurement
            }
        }
        .with_context(|| format!("falló {}", metric.name()))?;
        measurements.push(measurement);
    }
    Ok(Batch {
        side: target.side,
        unix_time: unix_now(),
        runs,
        program: target.program.display().to_string(),
        measurements,
    })
}

fn ms(duration: Duration) -> f64 {
    duration.as_secs_f64() * 1000.0
}

/// Repite `once` `runs` veces tras una de calentamiento que no cuenta.
fn with_warmup(
    runs: usize,
    mut once: impl FnMut() -> anyhow::Result<f64>,
) -> anyhow::Result<Vec<f64>> {
    once().context("corrida de calentamiento")?;
    (1..=runs).map(|run| once().with_context(|| format!("corrida {run}"))).collect()
}

// ---- -p ---------------------------------------------------------------------

/// Una corrida de `-p "hola"`: el tiempo hasta el exit, en ms.
fn p_hello_once(target: &Target, sandbox: &Sandbox, model: &FakeModel) -> anyhow::Result<f64> {
    let before = model.requests();
    let outcome = time_process(&mut target.command(sandbox, &["-p", "hola"]), PROCESS_LIMIT)?;
    if !outcome.status.success() {
        bail!("salió con {}: {}", outcome.status, outcome.stderr.trim());
    }
    ensure!(
        outcome.stdout.contains(HELLO_REPLY),
        "la respuesta del modelo no llegó a la salida: {:?}",
        outcome.stdout
    );
    ensure!(model.requests() > before, "el modelo simulado no recibió la petición");
    Ok(ms(outcome.duration))
}

fn p_hello(target: &Target, runs: usize) -> anyhow::Result<Measurement> {
    let model = FakeModel::start(0, fake_model::always(HELLO_REPLY))?;
    // Una carpeta de datos para todas las corridas, como la de una persona:
    // la de calentamiento crea la base y sus migraciones.
    let sandbox = Sandbox::new(&model.base_url())?;
    let values = with_warmup(runs, || p_hello_once(target, &sandbox, &model))?;
    Ok(Measurement::new(Metric::PHello.name(), target.side, Unit::Ms, values))
}

// ---- TUI --------------------------------------------------------------------

/// Abre la TUI y espera el compositor listo.
fn ready_tui(target: &Target, sandbox: &Sandbox) -> anyhow::Result<(Terminal, Duration)> {
    let mut terminal = target.tui(sandbox)?;
    let ready = terminal.wait_for_text(target.markers.composer, SCREEN_LIMIT)?;
    let startup = ready - terminal.started;
    Ok((terminal, startup))
}

fn tui_startup(target: &Target, runs: usize) -> anyhow::Result<Measurement> {
    let model = FakeModel::start(0, fake_model::always(HELLO_REPLY))?;
    let sandbox = Sandbox::new(&model.base_url())?;
    let values = with_warmup(runs, || Ok(ms(ready_tui(target, &sandbox)?.1)))?;
    Ok(Measurement::new(Metric::TuiStartup.name(), target.side, Unit::Ms, values))
}

/// Teclea una letra y espera a ver `expected` (lo que debe quedar escrito).
fn type_key(terminal: &mut Terminal, key: char, expected: &str) -> anyhow::Result<f64> {
    let mut bytes = [0u8; 4];
    let typed = terminal.write(key.encode_utf8(&mut bytes).as_bytes())?;
    let seen = terminal.wait_for_text(expected, SCREEN_LIMIT)?;
    Ok(ms(seen.saturating_duration_since(typed)))
}

/// Vacía el compositor (Ctrl+U) y vuelve a escribir el prefijo, sin medir.
fn reset_composer(terminal: &mut Terminal, markers: Markers) -> anyhow::Result<()> {
    terminal.write(b"\x15")?;
    terminal.wait_for_text(markers.composer, SCREEN_LIMIT)?;
    terminal.write(KEY_PREFIX.as_bytes())?;
    terminal.wait_for_text(KEY_PREFIX, SCREEN_LIMIT)?;
    Ok(())
}

fn key_to_frame(target: &Target, runs: usize) -> anyhow::Result<Measurement> {
    let model = FakeModel::start(0, fake_model::always(HELLO_REPLY))?;
    let sandbox = Sandbox::new(&model.base_url())?;
    let (mut terminal, _) = ready_tui(target, &sandbox)?;
    terminal.wait_quiet(QUIET, SCREEN_LIMIT)?;
    reset_composer(&mut terminal, target.markers)?;
    // Una tecla de calentamiento que no cuenta.
    let mut typed = String::from(KEY_PREFIX);
    typed.push('a');
    type_key(&mut terminal, 'a', &typed).context("tecla de calentamiento")?;

    let mut values = Vec::with_capacity(runs);
    for run in 0..runs {
        if typed.len() - KEY_PREFIX.len() >= KEYS_PER_LINE {
            reset_composer(&mut terminal, target.markers)?;
            typed = String::from(KEY_PREFIX);
        }
        let key = char::from(b'b' + (run % 25) as u8);
        typed.push(key);
        values.push(
            type_key(&mut terminal, key, &typed).with_context(|| format!("tecla {}", run + 1))?,
        );
    }
    Ok(Measurement::new(Metric::KeyToFrame.name(), target.side, Unit::Ms, values))
}

/// RSS del proceso de la TUI, tras dejarla quieta.
fn quiet_rss(terminal: &mut Terminal) -> anyhow::Result<f64> {
    terminal.wait_quiet(QUIET, SCREEN_LIMIT)?;
    let pid = terminal.pid().context("la pseudoterminal no dio el pid del proceso")?;
    Ok(rss(pid)? as f64)
}

fn rss_idle(target: &Target, runs: usize) -> anyhow::Result<Measurement> {
    let model = FakeModel::start(0, fake_model::always(HELLO_REPLY))?;
    let sandbox = Sandbox::new(&model.base_url())?;
    let values = with_warmup(runs, || {
        let (mut terminal, _) = ready_tui(target, &sandbox)?;
        quiet_rss(&mut terminal)
    })?;
    Ok(Measurement::new(Metric::RssIdle.name(), target.side, Unit::Bytes, values))
}

/// El texto que pide la persona en el mensaje `n` de `rss_200`…
fn message(n: usize) -> String {
    format!("mensaje {n} del banco")
}

/// …y el que contesta el modelo simulado.
fn reply(n: usize) -> String {
    format!("respuesta {n} del banco lista")
}

/// Contesta `reply(n)` al último `message(n)` que vea en la petición.
fn echo_script() -> Script {
    Arc::new(|request: &Value| {
        let last = fake_model::contents(request, "user").pop().unwrap_or_default();
        let n = last
            .strip_prefix("mensaje ")
            .and_then(|rest| rest.split_whitespace().next())
            .and_then(|number| number.parse().ok())
            .unwrap_or(0);
        fake_model::text(&[&reply(n)])
    })
}

/// Una sesión de 100 mensajes con sus respuestas; la RSS al final.
fn rss_200_once(target: &Target, sandbox: &Sandbox, model: &FakeModel) -> anyhow::Result<f64> {
    let (mut terminal, _) = ready_tui(target, sandbox)?;
    let before = model.requests();
    for n in 1..=RSS_MESSAGES {
        terminal.write(format!("{}\r", message(n)).as_bytes())?;
        let expected = reply(n);
        let idle = target.markers.idle;
        terminal
            .wait_until(&format!("{expected:?} y la TUI en reposo"), SCREEN_LIMIT, |screen| {
                screen.contains(&expected) && screen.contains(idle)
            })
            .with_context(|| format!("mensaje {n}"))?;
    }
    ensure!(
        model.requests() - before >= RSS_MESSAGES,
        "el modelo simulado recibió {} peticiones, no {RSS_MESSAGES}",
        model.requests() - before
    );
    quiet_rss(&mut terminal)
}

fn rss_200(target: &Target, runs: usize) -> anyhow::Result<Measurement> {
    let model = FakeModel::start(0, echo_script())?;
    let mut values = Vec::with_capacity(runs);
    for run in 1..=runs {
        // Una carpeta nueva por corrida: cada sesión empieza vacía.
        let sandbox = Sandbox::new(&model.base_url())?;
        values.push(
            rss_200_once(target, &sandbox, &model).with_context(|| format!("corrida {run}"))?,
        );
    }
    Ok(Measurement::new(Metric::Rss200.name(), target.side, Unit::Bytes, values))
}

// ---- herramientas sobre el repo sintético ------------------------------------

/// Lo que pide la persona en `fs_grep_repo` y `fs_find_repo`.
const ASK_GREP: &str = "busca la aguja en el repo";
const ASK_FIND: &str = "busca los archivos aguja del repo";

/// Lo que contesta el modelo tras ver el resultado: cuántas encontró.
fn found(count: usize) -> String {
    format!("Encontré {count} agujas en total.")
}

/// El modelo de las métricas `fs_*`: a «hola» contesta como en `p_hello`; a
/// [`ASK_GREP`]/[`ASK_FIND`] pide la herramienta y, con su resultado
/// delante, dice cuántas líneas con aguja vio. Así la corrida solo vale si
/// la herramienta recorrió el repo entero y respetó el `.gitignore`.
fn fs_script() -> Script {
    Arc::new(|request: &Value| {
        let asked = fake_model::contents(request, "user").pop().unwrap_or_default();
        if fake_model::last_role(request) == "tool" {
            let result = fake_model::contents(request, "tool").pop().unwrap_or_default();
            let count = if asked.contains(ASK_GREP) {
                result.lines().filter(|line| line.contains(repo::NEEDLE)).count()
            } else {
                result.lines().filter(|line| line.trim_end().ends_with("_needle.rs")).count()
            };
            return fake_model::text(&[&found(count)]);
        }
        if asked.contains(ASK_GREP) {
            fake_model::tool_call("g1", "fs_grep", &json!({ "pattern": repo::NEEDLE }))
        } else if asked.contains(ASK_FIND) {
            fake_model::tool_call("f1", "fs_find", &json!({ "pattern": repo::NEEDLE_GLOB }))
        } else {
            fake_model::text(&[HELLO_REPLY])
        }
    })
}

/// El repo sintético ya generado, con su modelo y su carpeta de datos.
struct RepoBench {
    model: FakeModel,
    sandbox: Sandbox,
    repo: Repo,
}

impl RepoBench {
    fn new() -> anyhow::Result<Self> {
        let model = FakeModel::start(0, fs_script())?;
        let sandbox = Sandbox::new(&model.base_url())?;
        let repo = repo::generate(&sandbox.project, repo::SEED, repo::FILES)
            .context("no pude generar el repo sintético")?;
        Ok(Self { model, sandbox, repo })
    }
}

/// Una corrida de `-p <ask>`: el tiempo hasta el exit, validando que el
/// modelo vio `expected` agujas.
fn fs_once(target: &Target, bench: &RepoBench, ask: &str, expected: usize) -> anyhow::Result<f64> {
    let outcome = time_process(&mut target.command(&bench.sandbox, &["-p", ask]), PROCESS_LIMIT)?;
    if !outcome.status.success() {
        bail!("salió con {}: {}", outcome.status, outcome.stderr.trim());
    }
    ensure!(
        outcome.stdout.contains(&found(expected)),
        "la herramienta no vio las {expected} agujas del repo: {:?}",
        outcome.stdout
    );
    Ok(ms(outcome.duration))
}

/// Cada valor es una pareja medida seguida: `-p` con la herramienta menos
/// `-p "hola"`, en la misma carpeta y el mismo repo. Lo que queda es el
/// coste de la herramienta (y de su resultado en el turno), no el arranque.
fn fs_repo(
    target: &Target,
    bench: &RepoBench,
    metric: Metric,
    runs: usize,
) -> anyhow::Result<Measurement> {
    let (ask, expected) = match metric {
        Metric::FsGrepRepo => (ASK_GREP, bench.repo.visible_needles),
        _ => (ASK_FIND, bench.repo.visible_names),
    };
    let values = with_warmup(runs, || {
        let hello = p_hello_once(target, &bench.sandbox, &bench.model)?;
        let tool = fs_once(target, bench, ask, expected)?;
        Ok(tool - hello)
    })?;
    Ok(Measurement::new(metric.name(), target.side, Unit::Ms, values))
}

// ---- tamaño -----------------------------------------------------------------

/// Rust: el tamaño del binario de release. (El de TS llega con su lado.)
fn installed_size(target: &Target, runs: usize) -> anyhow::Result<Measurement> {
    let mut values = Vec::with_capacity(runs);
    for _ in 0..runs {
        values.push(file_size(&target.program)? as f64);
    }
    Ok(Measurement::new(Metric::InstalledSize.name(), target.side, Unit::Bytes, values))
}

fn file_size(path: &Path) -> anyhow::Result<u64> {
    Ok(std::fs::metadata(path).with_context(|| format!("no pude leer {}", path.display()))?.len())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn echo_replies_to_the_last_message() {
        let script = echo_script();
        let request = json!({ "messages": [
            { "role": "user", "content": message(1) },
            { "role": "assistant", "content": reply(1) },
            { "role": "user", "content": message(2) },
        ] });
        assert!(script(&request).contains(&reply(2)));
    }

    #[test]
    fn no_reply_contains_another() {
        // Si «respuesta 1» estuviera dentro de «respuesta 10», la espera
        // del mensaje 1 se daría por cumplida con el 10.
        for a in 1..=RSS_MESSAGES {
            for b in 1..=RSS_MESSAGES {
                if a != b {
                    assert!(!reply(b).contains(&reply(a)), "{a} en {b}");
                }
            }
        }
    }
}
