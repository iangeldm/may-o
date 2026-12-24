//! Las métricas internas (solo Rust): funciones del motor, del store y de
//! las herramientas llamadas directamente, sin proceso ni modelo.
//!
//! Cada [`Internal`] se prepara una vez ([`Prepared::new`]: datos, base,
//! repo) y luego se corre muchas veces ([`Prepared::run_once`]). Lo usan los
//! dos medidores: `benches/internals.rs` (criterion, tiempo) y
//! `mayo-bench internal` bajo valgrind (instrucciones, solo Linux).

use std::path::{Path, PathBuf};

use anyhow::{Context as _, bail, ensure};
use mayo_agent::context;
use mayo_protocol::{Message, Part, ToolSpec};
use mayo_store::Store;
use mayo_tools::fs::{FindFiles, GrepFiles};
use mayo_tools::{Tool, ToolContext, ToolIo};
use serde_json::{Value, json};

use crate::repo;

/// Mensajes de la sesión larga (estimación, poda y store).
pub const MESSAGES: usize = 5_000;
/// Lo reciente que la poda no toca, en tokens.
pub const PRUNE_KEEP_RECENT: u64 = 32_000;

/// Las métricas internas.
#[derive(Debug, Clone, Copy, PartialEq, Eq, clap::ValueEnum)]
pub enum Internal {
    /// `context::estimate_request` sobre la sesión larga y las herramientas reales.
    #[value(name = "estimate")]
    Estimate,
    /// `context::prune` sobre una copia de la sesión larga.
    #[value(name = "prune")]
    Prune,
    /// Abrir la base y leer una sesión de 5 000 mensajes (`Store::messages`).
    #[value(name = "long_session")]
    LongSession,
    /// `fs_grep` directo sobre el repo sintético.
    #[value(name = "fs_grep")]
    FsGrep,
    /// `fs_find` directo sobre el repo sintético.
    #[value(name = "fs_find")]
    FsFind,
}

impl Internal {
    pub const ALL: &[Internal] = &[
        Internal::Estimate,
        Internal::Prune,
        Internal::LongSession,
        Internal::FsGrep,
        Internal::FsFind,
    ];

    pub fn name(self) -> &'static str {
        match self {
            Internal::Estimate => "estimate",
            Internal::Prune => "prune",
            Internal::LongSession => "long_session",
            Internal::FsGrep => "fs_grep",
            Internal::FsFind => "fs_find",
        }
    }

    /// ¿Necesita el repo sintético?
    pub fn needs_repo(self) -> bool {
        matches!(self, Internal::FsGrep | Internal::FsFind)
    }
}

/// Un texto determinista de `length` caracteres (para resultados y mensajes).
fn filler(seed: usize, length: usize) -> String {
    const WORDS: &[&str] =
        &["linea", "valor", "archivo", "mensaje", "contexto", "modelo", "turno", "ruta"];
    let mut text = String::with_capacity(length + 16);
    let mut index = seed;
    while text.len() < length {
        text.push_str(WORDS[index % WORDS.len()]);
        text.push(if index.is_multiple_of(11) { '\n' } else { ' ' });
        index = index.wrapping_mul(31).wrapping_add(7);
    }
    text
}

/// Una conversación larga y realista: cada vuelta de 4 mensajes es una
/// petición, una llamada a `fs_read`, su resultado (~2 KB) y una respuesta.
pub fn session(messages: usize) -> Vec<Message> {
    let mut history = Vec::with_capacity(messages);
    let mut round = 0usize;
    while history.len() < messages {
        let id = format!("c{round}");
        let path = format!("src/m{:02}/f{:05}.rs", round % 20, round);
        let step = match history.len() % 4 {
            0 => Message::user(format!("revisa {path} y dime qué hace ({round})")),
            1 => Message::assistant(vec![
                Part::Text { text: "Lo leo.".into() },
                Part::ToolCall {
                    id: id.clone(),
                    name: "fs_read".into(),
                    input: json!({ "path": path }),
                    signature: None,
                },
            ]),
            2 => Message::tool_results(vec![Part::ToolResult {
                call_id: id,
                name: "fs_read".into(),
                output: Value::String(filler(round, 2_000)),
                is_error: false,
                external: None,
                sensitive: None,
            }]),
            _ => {
                round += 1;
                Message::assistant(vec![Part::Text { text: filler(round, 400) }])
            }
        };
        history.push(step);
    }
    history
}

/// Un interno listo para correr.
// Se crea uno por medición: el tamaño de cada variante no importa aquí.
#[allow(clippy::large_enum_variant)]
#[derive(Debug)]
pub enum Prepared {
    Estimate {
        system: String,
        tools: Vec<ToolSpec>,
        history: Vec<Message>,
    },
    Prune {
        history: Vec<Message>,
    },
    LongSession {
        _dir: tempfile::TempDir,
        db: PathBuf,
        thread: String,
    },
    Fs {
        tool: Internal,
        input: Value,
        context: ToolContext,
        runtime: tokio::runtime::Runtime,
        expected_needles: usize,
    },
}

impl Prepared {
    /// Prepara `internal`. Los de `fs_*` necesitan `repo`: una carpeta con el
    /// repo sintético ya generado (con [`repo::SEED`] y [`repo::FILES`]).
    pub fn new(internal: Internal, repo: Option<&Path>) -> anyhow::Result<Self> {
        Ok(match internal {
            Internal::Estimate => Prepared::Estimate {
                system: filler(1, 12_000),
                tools: mayo_tools::Registry::builtin().specs(|_| false),
                history: session(MESSAGES),
            },
            Internal::Prune => Prepared::Prune { history: session(MESSAGES) },
            Internal::LongSession => {
                let dir = tempfile::tempdir().context("carpeta temporal")?;
                let db = dir.path().join("mayo.db");
                let store = Store::open(&db).context("no pude crear la base")?;
                let thread = store.create_thread("/proyecto", Some("custom:modelo"))?.id;
                for message in session(MESSAGES) {
                    store.append_message(&thread, &message, None)?;
                }
                drop(store);
                Prepared::LongSession { _dir: dir, db, thread }
            }
            Internal::FsGrep | Internal::FsFind => {
                let Some(root) = repo else {
                    bail!("{} necesita el repo sintético (--repo <carpeta>)", internal.name());
                };
                let root = root.to_string_lossy().into_owned();
                let (input, expected_needles) = if internal == Internal::FsGrep {
                    (json!({ "pattern": repo::NEEDLE }), count_needles(&root)?)
                } else {
                    (json!({ "pattern": repo::NEEDLE_GLOB }), 0)
                };
                let runtime = tokio::runtime::Builder::new_current_thread()
                    .enable_all()
                    .build()
                    .context("no pude crear el runtime de tokio")?;
                let context = ToolContext::new(root, "", None);
                Prepared::Fs { tool: internal, input, context, runtime, expected_needles }
            }
        })
    }

    /// Corre el interno una vez. Devuelve algo derivado del resultado para
    /// que el compilador no pueda quitar el trabajo.
    pub fn run_once(&mut self) -> anyhow::Result<u64> {
        match self {
            Prepared::Estimate { system, tools, history } => {
                Ok(context::estimate_request(system, tools, history))
            }
            Prepared::Prune { history } => {
                let mut copy = history.clone();
                Ok(context::prune(&mut copy, PRUNE_KEEP_RECENT).saved_tokens)
            }
            Prepared::LongSession { db, thread, .. } => {
                let store = Store::open(db)?;
                let messages = store.messages(thread)?;
                ensure!(messages.len() == MESSAGES, "la sesión tiene {} mensajes", messages.len());
                Ok(messages.len() as u64)
            }
            Prepared::Fs { tool, input, context, runtime, expected_needles } => {
                let output = if *tool == Internal::FsGrep {
                    runtime.block_on(Tool::run(
                        &GrepFiles,
                        input.clone(),
                        context,
                        ToolIo::default(),
                    ))
                } else {
                    runtime.block_on(Tool::run(
                        &FindFiles,
                        input.clone(),
                        context,
                        ToolIo::default(),
                    ))
                }
                .map_err(|error| anyhow::anyhow!("la herramienta falló: {error:?}"))?;
                let text = output.content.as_str().unwrap_or_default();
                let seen = if *tool == Internal::FsGrep {
                    let seen = text.lines().filter(|line| line.contains(repo::NEEDLE)).count();
                    ensure!(
                        seen == *expected_needles,
                        "fs_grep vio {seen} agujas, no {expected_needles}"
                    );
                    seen
                } else {
                    text.lines().filter(|line| line.ends_with("_needle.rs")).count()
                };
                Ok(seen as u64)
            }
        }
    }
}

/// Las líneas con aguja fuera de lo ignorado, contadas en el disco (sin
/// regenerar: el repo puede venir de otro proceso).
fn count_needles(root: &str) -> anyhow::Result<usize> {
    let mut total = 0;
    let mut pending = vec![PathBuf::from(root)];
    while let Some(dir) = pending.pop() {
        for entry in std::fs::read_dir(&dir)? {
            let entry = entry?;
            let path = entry.path();
            let name = entry.file_name().to_string_lossy().into_owned();
            if entry.file_type()?.is_dir() {
                if !matches!(name.as_str(), ".git" | "vendor" | "node_modules") {
                    pending.push(path);
                }
            } else if name.ends_with(".rs") {
                let text = std::fs::read_to_string(&path).unwrap_or_default();
                total += text.lines().filter(|line| line.contains(repo::NEEDLE)).count();
            }
        }
    }
    Ok(total)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn session_is_deterministic_and_sized() {
        let a = session(400);
        assert_eq!(a.len(), 400);
        assert_eq!(a, session(400));
        assert!(a[1].has_tool_calls());
    }

    #[test]
    fn every_internal_runs_on_a_small_repo() {
        let dir = tempfile::tempdir().expect("temporal");
        let generated = repo::generate(dir.path(), repo::SEED, 3_000).expect("genera");
        for internal in Internal::ALL {
            let mut ready = Prepared::new(*internal, Some(dir.path())).expect("prepara");
            let value = ready.run_once().expect("corre");
            if *internal == Internal::FsGrep {
                assert_eq!(value as usize, generated.visible_needles);
            }
            if *internal == Internal::FsFind {
                assert_eq!(value as usize, generated.visible_names);
            }
        }
    }

    #[test]
    fn prune_prunes_something() {
        let mut ready = Prepared::new(Internal::Prune, None).expect("prepara");
        assert!(ready.run_once().expect("corre") > 0, "la sesión larga debería tener qué podar");
    }

    #[test]
    fn fs_without_repo_says_so() {
        let error = Prepared::new(Internal::FsGrep, None).expect_err("sin repo");
        assert!(error.to_string().contains("--repo"));
    }
}
