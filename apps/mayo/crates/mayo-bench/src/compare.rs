//! `mayo-bench compare`: una rama frente a `main`, en la misma máquina.
//!
//! Se miden los dos `mayo` en tandas alternadas (una métrica la mide
//! primero `main`, la siguiente primero la rama), así el ruido de la máquina
//! les toca a los dos por igual. Cada métrica se juzga con su umbral de
//! `thresholds.toml` sobre la mediana:
//!
//! - determinista (tamaño, memoria, instrucciones): falla a la primera;
//! - de reloj: si pasa el umbral, se repite en una segunda tanda (en el
//!   orden contrario) y solo falla si se confirma.

use std::collections::BTreeMap;
use std::fmt::Write as _;

use anyhow::Context as _;
use serde::Deserialize;

use crate::measurement::{Measurement, Unit};

/// Los umbrales, tal como vienen en `thresholds.toml`.
pub const THRESHOLDS: &str = include_str!("../thresholds.toml");

#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Class {
    Deterministic,
    Clock,
}

#[derive(Debug, Clone, Copy, PartialEq, Deserialize)]
pub struct Threshold {
    pub class: Class,
    pub threshold_pct: f64,
}

#[derive(Debug, Deserialize)]
struct File {
    metrics: BTreeMap<String, Threshold>,
}

/// Lee los umbrales (de `thresholds.toml` o de otro texto).
pub fn thresholds(text: &str) -> anyhow::Result<BTreeMap<String, Threshold>> {
    let file: File = toml::from_str(text).context("thresholds.toml no es válido")?;
    Ok(file.metrics)
}

/// Cuánto cambió la mediana de la rama frente a la de `main`, en %.
pub fn change_pct(base: &Measurement, branch: &Measurement) -> f64 {
    if base.median == 0.0 {
        if branch.median == 0.0 { 0.0 } else { f64::INFINITY }
    } else {
        (branch.median - base.median) / base.median.abs() * 100.0
    }
}

/// Cómo quedó una métrica.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Verdict {
    /// Dentro del umbral.
    Ok,
    /// Pasó el umbral en la primera tanda, no en la segunda: ruido.
    Noise,
    /// Empeoró más que el umbral (confirmado si es de reloj).
    Regression,
}

/// Una fila de la comparación.
#[derive(Debug, Clone, PartialEq)]
pub struct Row {
    pub metric: String,
    pub unit: Unit,
    pub base: f64,
    pub branch: f64,
    pub change_pct: f64,
    /// El cambio de la segunda tanda, si hizo falta.
    pub second_pct: Option<f64>,
    pub threshold: Threshold,
    pub verdict: Verdict,
}

/// Juzga una métrica. `second` mide la segunda tanda (`main`, rama) y solo
/// se llama si es de reloj y la primera pasó el umbral.
pub fn judge(
    metric: &str,
    threshold: Threshold,
    first: (&Measurement, &Measurement),
    second: impl FnOnce() -> anyhow::Result<(Measurement, Measurement)>,
) -> anyhow::Result<Row> {
    let (base, branch) = first;
    let change = change_pct(base, branch);
    let over = |pct: f64| pct > threshold.threshold_pct;
    let (second_pct, verdict) = if !over(change) {
        (None, Verdict::Ok)
    } else if threshold.class == Class::Deterministic {
        (None, Verdict::Regression)
    } else {
        let (base2, branch2) = second().with_context(|| format!("segunda tanda de {metric}"))?;
        let again = change_pct(&base2, &branch2);
        (Some(again), if over(again) { Verdict::Regression } else { Verdict::Noise })
    };
    Ok(Row {
        metric: metric.to_owned(),
        unit: base.unit,
        base: base.median,
        branch: branch.median,
        change_pct: change,
        second_pct,
        threshold,
        verdict,
    })
}

fn value(unit: Unit, value: f64) -> String {
    match unit {
        Unit::Ms => format!("{value:.1} ms"),
        Unit::Bytes => format!("{:.2} MiB", value / f64::from(1u32 << 20)),
        Unit::Instructions => format!("{value:.0}"),
    }
}

fn pct(value: f64) -> String {
    if value.is_finite() { format!("{value:+.1} %") } else { "∞".into() }
}

/// La tabla en Markdown (para la terminal y `$GITHUB_STEP_SUMMARY`).
/// `accepted`: la PR tiene la etiqueta `bench:aceptado`.
pub fn table(rows: &[Row], notes: &[String], accepted: bool) -> String {
    let mut out = String::new();
    let regressions = rows.iter().filter(|row| row.verdict == Verdict::Regression).count();
    let _ = writeln!(out, "## mayo-bench: rama frente a `main`");
    let _ = writeln!(out);
    let _ = match (regressions, accepted) {
        (0, _) => writeln!(out, "Sin regresiones."),
        (n, true) => writeln!(
            out,
            "{n} regresión(es), **aceptadas** con la etiqueta `bench:aceptado` (la razón va en \
             las decisiones del spec que la causa)."
        ),
        (n, false) => writeln!(out, "**{n} regresión(es).**"),
    };
    let _ = writeln!(out);
    let _ = writeln!(out, "| Métrica | main | rama | cambio | 2.ª tanda | umbral | |");
    let _ = writeln!(out, "| --- | ---: | ---: | ---: | ---: | ---: | --- |");
    for row in rows {
        let class = match row.threshold.class {
            Class::Clock => "reloj",
            Class::Deterministic => "fijo",
        };
        let state = match row.verdict {
            Verdict::Ok => "✅",
            Verdict::Noise => "✅ ruido",
            Verdict::Regression => "❌",
        };
        let _ = writeln!(
            out,
            "| `{}` | {} | {} | {} | {} | +{:.0} % ({class}) | {state} |",
            row.metric,
            value(row.unit, row.base),
            value(row.unit, row.branch),
            pct(row.change_pct),
            row.second_pct.map_or_else(|| "—".to_owned(), pct),
            row.threshold.threshold_pct,
        );
    }
    if !notes.is_empty() {
        let _ = writeln!(out);
        for note in notes {
            let _ = writeln!(out, "- {note}");
        }
    }
    out
}

/// Las dos carpetas comparadas (`target/release` de `main` y de la rama).
#[derive(Debug, Clone)]
pub struct Sides {
    pub base: std::path::PathBuf,
    pub branch: std::path::PathBuf,
}

fn exe(dir: &std::path::Path, name: &str) -> std::path::PathBuf {
    dir.join(format!("{name}{}", std::env::consts::EXE_SUFFIX))
}

/// Mide una métrica de proceso en los dos lados; `base_first` decide el orden.
fn measure_pair(
    sides: &Sides,
    metric: crate::metrics::Metric,
    runs: usize,
    base_first: bool,
) -> anyhow::Result<(Measurement, Measurement)> {
    let one = |dir: &std::path::Path| -> anyhow::Result<Measurement> {
        let target = crate::metrics::Target::rust(exe(dir, "mayo"))?;
        let batch = crate::metrics::measure(&target, &[metric], runs)?;
        batch.measurements.into_iter().next().context("la tanda vino vacía")
    };
    if base_first {
        let base = one(&sides.base)?;
        Ok((base, one(&sides.branch)?))
    } else {
        let branch = one(&sides.branch)?;
        Ok((one(&sides.base)?, branch))
    }
}

/// Las instrucciones de los internos de un lado, con el `mayo-bench` de ese
/// lado (el código medido va dentro de él).
fn instructions_of(dir: &std::path::Path) -> anyhow::Result<Vec<Measurement>> {
    let out = tempfile::tempdir().context("carpeta temporal")?;
    let status = std::process::Command::new(exe(dir, "mayo-bench"))
        .args(["instructions", "--out"])
        .arg(out.path())
        .status()
        .with_context(|| format!("no pude lanzar el mayo-bench de {}", dir.display()))?;
    anyhow::ensure!(status.success(), "`mayo-bench instructions` de {} falló", dir.display());
    let path = std::fs::read_dir(out.path())?
        .flatten()
        .map(|entry| entry.path())
        .find(|path| path.extension().is_some_and(|ext| ext == "json"))
        .context("`mayo-bench instructions` no escribió su tanda")?;
    Ok(crate::measurement::Batch::load(&path)?.measurements)
}

/// Compara la rama con `main`: devuelve las filas y las notas.
pub fn run(
    sides: &Sides,
    metrics: &[crate::metrics::Metric],
    runs: usize,
    with_instructions: bool,
) -> anyhow::Result<(Vec<Row>, Vec<String>)> {
    let limits = thresholds(THRESHOLDS)?;
    let threshold_of = |name: &str| {
        limits.get(name).copied().with_context(|| format!("{name} no está en thresholds.toml"))
    };
    let mut rows = Vec::new();
    let mut notes = Vec::new();
    for (index, metric) in metrics.iter().enumerate() {
        // Tandas alternadas: una métrica empieza por `main`, la siguiente por la rama.
        let base_first = index % 2 == 0;
        let first = measure_pair(sides, *metric, runs, base_first)
            .with_context(|| format!("falló {}", metric.name()))?;
        rows.push(judge(
            metric.name(),
            threshold_of(metric.name())?,
            (&first.0, &first.1),
            || measure_pair(sides, *metric, runs, !base_first),
        )?);
    }
    if !with_instructions {
        notes.push("Instrucciones: no se pidieron (`--instructions`).".into());
    } else if !cfg!(target_os = "linux") {
        notes.push("Instrucciones: solo en Linux (valgrind).".into());
    } else if !exe(&sides.base, "mayo-bench").is_file() {
        notes.push(
            "Instrucciones: `main` todavía no tiene `mayo-bench`; se comparan desde el siguiente \
             cambio."
                .into(),
        );
    } else {
        let base = instructions_of(&sides.base)?;
        let branch = instructions_of(&sides.branch)?;
        for after in &branch {
            match base.iter().find(|before| before.metric == after.metric) {
                Some(before) => rows.push(judge(
                    &after.metric,
                    threshold_of(&after.metric)?,
                    (before, after),
                    || anyhow::bail!("una métrica determinista no repite tanda"),
                )?),
                None => notes
                    .push(format!("`{}`: nueva en la rama, sin cifra de `main`.", after.metric)),
            }
        }
    }
    Ok((rows, notes))
}

/// ¿Debe fallar el job?
pub fn fails(rows: &[Row], accepted: bool) -> bool {
    !accepted && rows.iter().any(|row| row.verdict == Verdict::Regression)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::measurement::Side;

    fn ms(median: f64) -> Measurement {
        Measurement::new("x", Side::Rust, Unit::Ms, vec![median])
    }

    const CLOCK: Threshold = Threshold { class: Class::Clock, threshold_pct: 25.0 };
    const FIXED: Threshold = Threshold { class: Class::Deterministic, threshold_pct: 5.0 };

    fn never() -> anyhow::Result<(Measurement, Measurement)> {
        anyhow::bail!("no debía medir otra tanda")
    }

    #[test]
    fn the_shipped_thresholds_cover_every_metric() {
        let table = thresholds(THRESHOLDS).expect("válido");
        for metric in crate::metrics::Metric::ALL {
            assert!(table.contains_key(metric.name()), "falta {}", metric.name());
        }
        for internal in crate::internals::Internal::ALL {
            let name = crate::instructions::metric(*internal);
            assert_eq!(table[&name].class, Class::Deterministic, "{name}");
        }
        assert_eq!(table["tui_startup"], CLOCK);
        assert_eq!(table["installed_size"], FIXED);
    }

    #[test]
    fn within_the_threshold_is_ok_without_a_second_batch() {
        let row = judge("x", CLOCK, (&ms(100.0), &ms(120.0)), never).expect("juzga");
        assert_eq!(row.verdict, Verdict::Ok);
        assert!((row.change_pct - 20.0).abs() < 1e-9);
    }

    #[test]
    fn deterministic_fails_at_once() {
        let row = judge("x", FIXED, (&ms(100.0), &ms(106.0)), never).expect("juzga");
        assert_eq!(row.verdict, Verdict::Regression);
        assert!(fails(std::slice::from_ref(&row), false));
        assert!(!fails(&[row], true), "bench:aceptado deja el job en verde");
    }

    #[test]
    fn a_clock_spike_that_does_not_repeat_is_noise() {
        let row = judge("x", CLOCK, (&ms(100.0), &ms(140.0)), || Ok((ms(100.0), ms(105.0))))
            .expect("juzga");
        assert_eq!(row.verdict, Verdict::Noise);
        assert_eq!(row.second_pct, Some(5.0));
        assert!(!fails(&[row], false));
    }

    #[test]
    fn a_confirmed_clock_regression_fails() {
        let row = judge("x", CLOCK, (&ms(100.0), &ms(300.0)), || Ok((ms(100.0), ms(290.0))))
            .expect("juzga");
        assert_eq!(row.verdict, Verdict::Regression);
        assert!(fails(&[row], false));
    }

    #[test]
    fn getting_faster_never_fails() {
        let row = judge("x", FIXED, (&ms(100.0), &ms(10.0)), never).expect("juzga");
        assert_eq!(row.verdict, Verdict::Ok);
    }

    #[test]
    fn the_table_shows_every_row() {
        let rows = vec![
            judge("a", CLOCK, (&ms(100.0), &ms(101.0)), never).expect("juzga"),
            judge("b", FIXED, (&ms(100.0), &ms(200.0)), never).expect("juzga"),
        ];
        let text = table(&rows, &["una nota".into()], false);
        assert!(text.contains("**1 regresión(es).**"));
        assert!(text.contains("| `a` | 100.0 ms | 101.0 ms | +1.0 % | — | +25 % (reloj) | ✅ |"));
        assert!(text.contains("| `b` | 100.0 ms | 200.0 ms | +100.0 % | — | +5 % (fijo) | ❌ |"));
        assert!(text.contains("- una nota"));
    }
}
