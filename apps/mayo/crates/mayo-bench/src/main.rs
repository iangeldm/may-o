//! `mayo-bench`: la línea de comandos de los benchmarks.

use std::io::Write as _;
use std::path::{Path, PathBuf};
use std::process::ExitCode;

use anyhow::Context as _;
use clap::{Parser, Subcommand};
use mayo_bench::instructions;
use mayo_bench::internals::{Internal, Prepared};
use mayo_bench::measurement::{Batch, Side};
use mayo_bench::metrics::{self, Metric, Target};
use mayo_bench::repo;

#[derive(Debug, Parser)]
#[command(name = "mayo-bench", about = "Benchmarks de mayo (Rust frente a TypeScript)")]
struct Cli {
    #[command(subcommand)]
    command: Action,
}

#[derive(Debug, Subcommand)]
enum Action {
    /// Mide las métricas de proceso de un lado y escribe la tanda en JSON.
    Measure {
        /// Qué `mayo` medir.
        #[arg(long, value_enum)]
        side: Side,
        /// Las métricas, separadas por comas (por defecto, todas).
        #[arg(long, value_enum, value_delimiter = ',')]
        metric: Vec<Metric>,
        /// Corridas medidas por métrica (más una de calentamiento donde aplica).
        #[arg(long, default_value_t = 10)]
        runs: usize,
        /// El binario de `mayo` (por defecto, el que está junto a este).
        #[arg(long)]
        mayo: Option<PathBuf>,
        /// Dónde escribir la tanda (por defecto, `target/mayo-bench/`).
        #[arg(long)]
        out: Option<PathBuf>,
    },
    /// Genera el repo sintético en una carpeta vacía y dice su hash.
    Repo {
        /// Dónde generarlo (vacía o que no exista).
        dest: PathBuf,
        /// Semilla del generador.
        #[arg(long, default_value_t = repo::SEED)]
        seed: u64,
        /// Cuántos archivos.
        #[arg(long, default_value_t = repo::FILES)]
        files: usize,
    },
    /// Corre un interno `--times` veces (lo que valgrind cuenta).
    Internal {
        #[arg(value_enum)]
        internal: Internal,
        /// Cuántas veces.
        #[arg(long, default_value_t = 1)]
        times: usize,
        /// El repo sintético ya generado (para `fs_grep` y `fs_find`).
        #[arg(long)]
        repo: Option<PathBuf>,
    },
    /// Cuenta las instrucciones de los internos con valgrind (solo Linux).
    Instructions {
        /// Los internos, separados por comas (por defecto, todos).
        #[arg(long, value_enum, value_delimiter = ',')]
        internal: Vec<Internal>,
        /// Veces que se corre cada uno (la preparación se descuenta).
        #[arg(long, default_value_t = 2)]
        times: usize,
        /// Dónde escribir la tanda (por defecto, `target/mayo-bench/`).
        #[arg(long)]
        out: Option<PathBuf>,
    },
}

fn main() -> ExitCode {
    match run(Cli::parse()) {
        Ok(()) => ExitCode::SUCCESS,
        Err(error) => {
            let _ = writeln!(std::io::stderr().lock(), "mayo-bench: {error:#}");
            ExitCode::FAILURE
        }
    }
}

fn run(cli: Cli) -> anyhow::Result<()> {
    match cli.command {
        Action::Measure { side, metric, runs, mayo, out } => {
            let target = match side {
                Side::Rust => Target::rust(mayo.map_or_else(sibling_binary, Ok)?)?,
                Side::Ts => anyhow::bail!("el lado ts todavía no está (paso 5 del SPEC 70)"),
            };
            let metrics = if metric.is_empty() { Metric::ALL.to_vec() } else { metric };
            let batch = metrics::measure(&target, &metrics, runs)?;
            let dir = out.map_or_else(default_out_dir, Ok)?;
            let path = batch.save(&dir)?;
            summarize(&batch, &path)
        }
        Action::Repo { dest, seed, files } => {
            let empty = std::fs::read_dir(&dest).map_or(true, |mut inside| inside.next().is_none());
            anyhow::ensure!(empty, "{} no está vacía", dest.display());
            let generated = repo::generate(&dest, seed, files)?;
            let hash = repo::tree_hash(&dest)?;
            let mut out = std::io::stdout().lock();
            writeln!(out, "archivos:          {}", generated.files)?;
            writeln!(out, "agujas visibles:   {}", generated.visible_needles)?;
            writeln!(out, "nombres visibles:  {}", generated.visible_names)?;
            writeln!(out, "sha256 del árbol:  {hash}")?;
            Ok(())
        }
        Action::Internal { internal, times, repo } => {
            let mut ready = Prepared::new(internal, repo.as_deref())?;
            let mut last = 0;
            for _ in 0..times {
                last = ready.run_once()?;
            }
            writeln!(std::io::stdout().lock(), "{} × {times}: {last}", internal.name())?;
            Ok(())
        }
        Action::Instructions { internal, times, out } => {
            let internals = if internal.is_empty() { Internal::ALL.to_vec() } else { internal };
            let batch = instructions::count(&internals, times)?;
            let dir = out.map_or_else(default_out_dir, Ok)?;
            let path = batch.save(&dir)?;
            summarize(&batch, &path)
        }
    }
}

/// `target/<perfil>/mayo` junto a `target/<perfil>/mayo-bench`.
fn sibling_binary() -> anyhow::Result<PathBuf> {
    let me = std::env::current_exe().context("no sé dónde estoy")?;
    let dir = me.parent().context("binario sin carpeta")?;
    Ok(dir.join(format!("mayo{}", std::env::consts::EXE_SUFFIX)))
}

/// `target/mayo-bench/` (dos carpetas arriba de este binario).
fn default_out_dir() -> anyhow::Result<PathBuf> {
    let me = std::env::current_exe().context("no sé dónde estoy")?;
    let target =
        me.parent().and_then(|profile| profile.parent()).context("no encuentro target/")?;
    Ok(target.join("mayo-bench"))
}

fn summarize(batch: &Batch, path: &Path) -> anyhow::Result<()> {
    let mut out = std::io::stdout().lock();
    for measurement in &batch.measurements {
        writeln!(
            out,
            "{:<18} {:>14.2} mediana  {:>14.2} p95  ({} valores, {:?})",
            measurement.metric,
            measurement.median,
            measurement.p95,
            measurement.values.len(),
            measurement.unit
        )?;
    }
    writeln!(out, "tanda: {}", path.display())?;
    Ok(())
}
