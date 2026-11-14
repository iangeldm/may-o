//! `mayo-bench`: la línea de comandos de los benchmarks.

use std::io::Write as _;
use std::path::{Path, PathBuf};
use std::process::ExitCode;

use anyhow::Context as _;
use clap::{Args, Parser, Subcommand};
use mayo_bench::instructions;
use mayo_bench::internals::{Internal, Prepared};
use mayo_bench::measurement::{Batch, Side};
use mayo_bench::metrics::{self, Metric, Target};
use mayo_bench::{compare, machine, panel, repo};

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
        #[command(flatten)]
        programs: Programs,
        /// Dónde escribir la tanda (por defecto, `target/mayo-bench/`).
        #[arg(long)]
        out: Option<PathBuf>,
    },
    /// Mide los dos lados y reescribe el panel de `docs/PERFORMANCE.md`.
    Panel {
        /// Corridas medidas por métrica.
        #[arg(long, default_value_t = 10)]
        runs: usize,
        #[command(flatten)]
        programs: Programs,
        /// El documento con el panel (por defecto, `apps/mayo/docs/PERFORMANCE.md`).
        #[arg(long)]
        doc: Option<PathBuf>,
        /// No medir: usar esta tanda de Rust ya escrita (con --ts-batch).
        #[arg(long, requires = "ts_batch")]
        rust_batch: Option<PathBuf>,
        /// No medir: usar esta tanda de TS ya escrita (con --rust-batch).
        #[arg(long, requires = "rust_batch")]
        ts_batch: Option<PathBuf>,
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
    /// Compara una rama con `main`: falla si alguna métrica empeora más que
    /// su umbral de `thresholds.toml`.
    Compare {
        /// La carpeta con el `mayo` de `main` (su `target/release`).
        base: PathBuf,
        /// La carpeta con el `mayo` de la rama.
        branch: PathBuf,
        /// Las métricas de proceso, separadas por comas (por defecto, todas).
        #[arg(long, value_enum, value_delimiter = ',')]
        metric: Vec<Metric>,
        /// Corridas por métrica y lado.
        #[arg(long, default_value_t = 10)]
        runs: usize,
        /// Comparar también las instrucciones de los internos (Linux, valgrind).
        #[arg(long)]
        instructions: bool,
        /// La PR tiene la etiqueta `bench:aceptado`: publicar la tabla y no fallar.
        #[arg(long)]
        accept: bool,
    },
}

/// Dónde están los dos `mayo` medidos.
#[derive(Debug, Args)]
struct Programs {
    /// El binario de `mayo` (por defecto, el que está junto a este).
    #[arg(long)]
    mayo: Option<PathBuf>,
    /// El CLI de TypeScript construido (por defecto, `apps/cli/dist/mayo.js`).
    #[arg(long)]
    cli: Option<PathBuf>,
    /// El ejecutable de Node (por defecto, el `node` del PATH).
    #[arg(long)]
    node: Option<PathBuf>,
}

impl Programs {
    fn mayo(&self) -> anyhow::Result<PathBuf> {
        self.mayo.clone().map_or_else(sibling_binary, Ok)
    }

    fn cli(&self) -> PathBuf {
        self.cli.clone().unwrap_or_else(|| apps_dir().join("cli").join("dist").join("mayo.js"))
    }

    /// La ruta absoluta de Node (la PTY no busca en el PATH igual en todas
    /// partes).
    fn node(&self) -> anyhow::Result<PathBuf> {
        if let Some(node) = &self.node {
            return Ok(node.clone());
        }
        let output = std::process::Command::new("node")
            .args(["-p", "process.execPath"])
            .output()
            .context("no encuentro Node en el PATH (pasa --node <ruta>)")?;
        anyhow::ensure!(output.status.success(), "`node -p process.execPath` falló");
        Ok(PathBuf::from(String::from_utf8_lossy(&output.stdout).trim()))
    }

    fn target(&self, side: Side) -> anyhow::Result<Target> {
        match side {
            Side::Rust => Target::rust(self.mayo()?),
            Side::Ts => Target::ts(self.node()?, self.cli()),
        }
    }
}

/// `apps/` del monorepo (tres carpetas arriba de este crate).
fn apps_dir() -> PathBuf {
    let crate_dir = Path::new(env!("CARGO_MANIFEST_DIR"));
    crate_dir.ancestors().nth(3).map_or_else(|| crate_dir.to_path_buf(), Path::to_path_buf)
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
        Action::Measure { side, metric, runs, programs, out } => {
            let target = programs.target(side)?;
            let metrics = if metric.is_empty() { Metric::ALL.to_vec() } else { metric };
            let batch = metrics::measure(&target, &metrics, runs)?;
            let dir = out.map_or_else(default_out_dir, Ok)?;
            let path = batch.save(&dir)?;
            summarize(&batch, &path)
        }
        Action::Panel { runs, programs, doc, rust_batch, ts_batch } => {
            let doc =
                doc.unwrap_or_else(|| apps_dir().join("mayo").join("docs").join("PERFORMANCE.md"));
            let (rust, ts) = match (rust_batch, ts_batch) {
                (Some(rust), Some(ts)) => (Batch::load(&rust)?, Batch::load(&ts)?),
                _ => {
                    let dir = default_out_dir()?;
                    let mut both = Vec::new();
                    for side in [Side::Rust, Side::Ts] {
                        let batch = metrics::measure(&programs.target(side)?, Metric::ALL, runs)?;
                        let path = batch.save(&dir)?;
                        summarize(&batch, &path)?;
                        both.push(batch);
                    }
                    let ts = both.pop().context("falta la tanda de TS")?;
                    let rust = both.pop().context("falta la tanda de Rust")?;
                    (rust, ts)
                }
            };
            let described =
                machine::describe(&programs.mayo()?, &apps_dir().join("cli"), &programs.node()?);
            let date = panel::date_from_unix(rust.unix_time.max(ts.unix_time));
            let block = panel::render(&described, &date, &rust, &ts);
            let document = std::fs::read_to_string(&doc)
                .with_context(|| format!("no pude leer {}", doc.display()))?;
            let updated = panel::replace(&document, &block)?;
            std::fs::write(&doc, updated)
                .with_context(|| format!("no pude escribir {}", doc.display()))?;
            writeln!(std::io::stdout().lock(), "panel: {}", doc.display())?;
            Ok(())
        }
        Action::Compare { base, branch, metric, runs, instructions, accept } => {
            let metrics = if metric.is_empty() { Metric::ALL.to_vec() } else { metric };
            let sides = compare::Sides { base, branch };
            let (rows, notes) = compare::run(&sides, &metrics, runs, instructions)?;
            let table = compare::table(&rows, &notes, accept);
            writeln!(std::io::stdout().lock(), "{table}")?;
            // En GitHub Actions, la tabla va también al resumen del job.
            if let Some(summary) = std::env::var_os("GITHUB_STEP_SUMMARY") {
                let mut file = std::fs::OpenOptions::new()
                    .create(true)
                    .append(true)
                    .open(&summary)
                    .context("no pude abrir $GITHUB_STEP_SUMMARY")?;
                writeln!(file, "{table}")?;
            }
            anyhow::ensure!(
                !compare::fails(&rows, accept),
                "hay regresiones frente a main (ver la tabla)"
            );
            Ok(())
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
