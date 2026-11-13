//! `mayo-bench`: la línea de comandos de los benchmarks.

use std::io::Write as _;
use std::path::PathBuf;
use std::process::ExitCode;

use anyhow::Context as _;
use clap::{Parser, Subcommand};
use mayo_bench::medida::{Lado, Tanda};
use mayo_bench::metricas::{self, Metrica, Objetivo};
use mayo_bench::repo;

#[derive(Debug, Parser)]
#[command(name = "mayo-bench", about = "Benchmarks de mayo (Rust frente a TypeScript)")]
struct Cli {
    #[command(subcommand)]
    accion: Accion,
}

#[derive(Debug, Subcommand)]
enum Accion {
    /// Mide las métricas de proceso de un lado y escribe la tanda en JSON.
    Medir {
        /// Qué `mayo` medir.
        #[arg(long, value_enum)]
        lado: Lado,
        /// Las métricas, separadas por comas (por defecto, todas).
        #[arg(long, value_enum, value_delimiter = ',')]
        metrica: Vec<Metrica>,
        /// Corridas medidas por métrica (más una de calentamiento donde aplica).
        #[arg(long, default_value_t = 10)]
        corridas: usize,
        /// El binario de `mayo` (por defecto, el que está junto a este).
        #[arg(long)]
        mayo: Option<PathBuf>,
        /// Dónde escribir la tanda (por defecto, `target/mayo-bench/`).
        #[arg(long)]
        salida: Option<PathBuf>,
    },
    /// Genera el repo sintético en una carpeta vacía y dice su hash.
    Repo {
        /// Dónde generarlo (vacía o que no exista).
        destino: PathBuf,
        #[arg(long, default_value_t = repo::SEMILLA)]
        semilla: u64,
        #[arg(long, default_value_t = repo::ARCHIVOS)]
        archivos: usize,
    },
}

fn main() -> ExitCode {
    match correr(Cli::parse()) {
        Ok(()) => ExitCode::SUCCESS,
        Err(error) => {
            let _ = writeln!(std::io::stderr().lock(), "mayo-bench: {error:#}");
            ExitCode::FAILURE
        }
    }
}

fn correr(cli: Cli) -> anyhow::Result<()> {
    match cli.accion {
        Accion::Medir { lado, metrica, corridas, mayo, salida } => {
            let objetivo = match lado {
                Lado::Rust => Objetivo::rust(mayo.map_or_else(binario_vecino, Ok)?)?,
                Lado::Ts => anyhow::bail!("el lado ts todavía no está (paso 5 del SPEC 70)"),
            };
            let metricas = if metrica.is_empty() { Metrica::TODAS.to_vec() } else { metrica };
            let tanda = metricas::medir(&objetivo, &metricas, corridas)?;
            let carpeta = salida.map_or_else(carpeta_por_defecto, Ok)?;
            let ruta = tanda.guardar(&carpeta)?;
            resumir(&tanda, &ruta)
        }
        Accion::Repo { destino, semilla, archivos } => {
            let vacia =
                std::fs::read_dir(&destino).map_or(true, |mut dentro| dentro.next().is_none());
            anyhow::ensure!(vacia, "{} no está vacía", destino.display());
            let generado = repo::generar(&destino, semilla, archivos)?;
            let hash = repo::hash_arbol(&destino)?;
            let mut salida = std::io::stdout().lock();
            writeln!(salida, "archivos:          {}", generado.archivos)?;
            writeln!(salida, "agujas visibles:   {}", generado.agujas_visibles)?;
            writeln!(salida, "nombres visibles:  {}", generado.nombres_visibles)?;
            writeln!(salida, "sha256 del árbol:  {hash}")?;
            Ok(())
        }
    }
}

/// `target/<perfil>/mayo` junto a `target/<perfil>/mayo-bench`.
fn binario_vecino() -> anyhow::Result<PathBuf> {
    let yo = std::env::current_exe().context("no sé dónde estoy")?;
    let carpeta = yo.parent().context("binario sin carpeta")?;
    Ok(carpeta.join(format!("mayo{}", std::env::consts::EXE_SUFFIX)))
}

/// `target/mayo-bench/` (dos carpetas arriba de este binario).
fn carpeta_por_defecto() -> anyhow::Result<PathBuf> {
    let yo = std::env::current_exe().context("no sé dónde estoy")?;
    let target = yo.parent().and_then(|perfil| perfil.parent()).context("no encuentro target/")?;
    Ok(target.join("mayo-bench"))
}

fn resumir(tanda: &Tanda, ruta: &std::path::Path) -> anyhow::Result<()> {
    let mut salida = std::io::stdout().lock();
    for medida in &tanda.medidas {
        writeln!(
            salida,
            "{:<18} {:>14.2} mediana  {:>14.2} p95  ({} valores, {:?})",
            medida.metrica,
            medida.mediana,
            medida.p95,
            medida.valores.len(),
            medida.unidad
        )?;
    }
    writeln!(salida, "tanda: {}", ruta.display())?;
    Ok(())
}
