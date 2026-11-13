//! Conteo de instrucciones de los internos con valgrind (solo Linux): la
//! cifra determinista que el CI puede comparar con un umbral estrecho.
//!
//! Se corre `mayo-bench internal <x> --times 0` y `--times K` bajo
//! `valgrind --tool=callgrind`: la diferencia, dividida entre K, es lo que
//! cuesta una vez, sin la preparación (datos, base, repo).

use std::path::{Path, PathBuf};
use std::process::Command;

use anyhow::{Context as _, bail, ensure};

use crate::internals::Internal;
use crate::measurement::{Batch, Measurement, Side, Unit, unix_now};
use crate::repo;

/// El nombre de la métrica de instrucciones de un interno.
pub fn metric(internal: Internal) -> String {
    format!("instr_{}", internal.name())
}

/// Lee `Collected : N` de lo que callgrind escribe en stderr.
pub fn collected(stderr: &str) -> Option<u64> {
    stderr.lines().find_map(|line| {
        let (_, rest) = line.split_once("Collected :")?;
        rest.trim().parse().ok()
    })
}

/// Instrucciones de `mayo-bench internal <internal> --times <times>`.
fn under_valgrind(me: &Path, internal: Internal, times: usize, repo: &Path) -> anyhow::Result<u64> {
    let output = Command::new("valgrind")
        .args(["--tool=callgrind", "--callgrind-out-file=/dev/null"])
        .arg(me)
        .args(["internal", internal.name(), "--times", &times.to_string(), "--repo"])
        .arg(repo)
        .output()
        .context("no pude lanzar valgrind (¿está instalado?)")?;
    let stderr = String::from_utf8_lossy(&output.stderr);
    ensure!(output.status.success(), "valgrind salió con {}: {stderr}", output.status);
    collected(&stderr).with_context(|| format!("callgrind no dijo cuántas recogió: {stderr}"))
}

/// Cuenta las instrucciones de `internals` y devuelve la tanda.
pub fn count(internals: &[Internal], times: usize) -> anyhow::Result<Batch> {
    if !cfg!(target_os = "linux") {
        bail!("el conteo de instrucciones usa valgrind: solo en Linux");
    }
    ensure!(times > 0, "hace falta al menos una vez");
    let me: PathBuf = std::env::current_exe().context("no sé dónde estoy")?;
    let dir = tempfile::tempdir().context("carpeta temporal")?;
    if internals.iter().any(|internal| internal.needs_repo()) {
        repo::generate(dir.path(), repo::SEED, repo::FILES)?;
    }
    let mut measurements = Vec::new();
    for internal in internals {
        let base = under_valgrind(&me, *internal, 0, dir.path())
            .with_context(|| format!("{} sin correr", internal.name()))?;
        let total = under_valgrind(&me, *internal, times, dir.path())
            .with_context(|| format!("{} corriendo {times} veces", internal.name()))?;
        let once = total.saturating_sub(base) as f64 / times as f64;
        measurements.push(Measurement::new(
            &metric(*internal),
            Side::Rust,
            Unit::Instructions,
            vec![once],
        ));
    }
    Ok(Batch {
        side: Side::Rust,
        unix_time: unix_now(),
        runs: times,
        program: me.display().to_string(),
        measurements,
        skipped: Vec::new(),
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_callgrind_output() {
        let stderr = "==123== Events    : Ir\n==123== Collected : 98765432\n==123==\n";
        assert_eq!(collected(stderr), Some(98_765_432));
        assert_eq!(collected("nada"), None);
    }

    #[test]
    fn names_the_metrics() {
        assert_eq!(metric(Internal::LongSession), "instr_long_session");
    }
}
