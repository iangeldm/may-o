//! Lo que sale de medir: una [`Measurement`] por métrica y lado, y un
//! [`Batch`] (todas las medidas de una corrida de `mayo-bench measure`) por
//! archivo JSON.

use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};

use anyhow::Context as _;
use serde::{Deserialize, Serialize};

/// Qué `mayo` se midió.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, clap::ValueEnum)]
#[serde(rename_all = "lowercase")]
pub enum Side {
    /// El binario de Rust (`apps/mayo`).
    Rust,
    /// El CLI de TypeScript (`apps/cli`).
    Ts,
}

impl Side {
    pub fn name(self) -> &'static str {
        match self {
            Side::Rust => "rust",
            Side::Ts => "ts",
        }
    }
}

/// En qué se cuentan los valores.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Unit {
    /// Milisegundos de reloj.
    Ms,
    /// Bytes (tamaño en disco, memoria residente).
    Bytes,
    /// Instrucciones ejecutadas (valgrind, solo Linux).
    Instructions,
}

/// Los valores de una métrica en un lado, con su mediana y su p95.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Measurement {
    pub metric: String,
    pub side: Side,
    pub unit: Unit,
    /// En el orden en que se midieron.
    pub values: Vec<f64>,
    pub median: f64,
    pub p95: f64,
}

impl Measurement {
    pub fn new(metric: &str, side: Side, unit: Unit, values: Vec<f64>) -> Self {
        let median = percentile(&values, 50.0);
        let p95 = percentile(&values, 95.0);
        Self { metric: metric.to_owned(), side, unit, values, median, p95 }
    }
}

/// Percentil por rango más cercano (sin interpolar): siempre es un valor que
/// de verdad se midió. La mediana de un número par de valores es la media de
/// los dos centrales. Sin valores, `NaN`.
pub fn percentile(values: &[f64], p: f64) -> f64 {
    let mut sorted: Vec<f64> = values.iter().copied().filter(|v| !v.is_nan()).collect();
    if sorted.is_empty() {
        return f64::NAN;
    }
    sorted.sort_by(f64::total_cmp);
    let n = sorted.len();
    if (p - 50.0).abs() < f64::EPSILON && n.is_multiple_of(2) {
        return (sorted[n / 2 - 1] + sorted[n / 2]) / 2.0;
    }
    // Rango más cercano: ceil(p/100 · n), contado desde 1.
    let rank = ((p / 100.0) * n as f64).ceil() as usize;
    sorted[rank.clamp(1, n) - 1]
}

/// Todas las medidas de una corrida de `mayo-bench measure`.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Batch {
    pub side: Side,
    /// Segundos desde 1970 (UTC) al terminar.
    pub unix_time: u64,
    /// Corridas medidas por métrica (sin contar la de calentamiento).
    pub runs: usize,
    /// Lo que se ejecutó (ruta del binario o del script).
    pub program: String,
    pub measurements: Vec<Measurement>,
    /// Las métricas que no se pudieron medir en este lado, con la razón (el
    /// panel las muestra como «—»).
    #[serde(default)]
    pub skipped: Vec<Skipped>,
}

/// Una métrica que no se pudo medir.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Skipped {
    pub metric: String,
    /// Una línea, para el panel.
    pub reason: String,
    /// El error entero (con la pantalla o la salida), para diagnosticar.
    #[serde(default, skip_serializing_if = "String::is_empty")]
    pub detail: String,
}

impl Batch {
    /// Lo escribe en `dir/batch-<lado>-<ms>.json` y devuelve la ruta.
    pub fn save(&self, dir: &Path) -> anyhow::Result<PathBuf> {
        std::fs::create_dir_all(dir).with_context(|| format!("no pude crear {}", dir.display()))?;
        let ms = SystemTime::now().duration_since(UNIX_EPOCH).map_or(0, |d| d.as_millis());
        let path = dir.join(format!("batch-{}-{ms}.json", self.side.name()));
        let text = serde_json::to_string_pretty(self)?;
        std::fs::write(&path, text)
            .with_context(|| format!("no pude escribir {}", path.display()))?;
        Ok(path)
    }

    pub fn load(path: &Path) -> anyhow::Result<Self> {
        let text = std::fs::read_to_string(path)
            .with_context(|| format!("no pude leer {}", path.display()))?;
        serde_json::from_str(&text)
            .with_context(|| format!("{} no es una tanda de mayo-bench", path.display()))
    }
}

pub fn unix_now() -> u64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map_or(0, |d| d.as_secs())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn median_of_odd_and_even() {
        assert_eq!(percentile(&[3.0, 1.0, 2.0], 50.0), 2.0);
        assert_eq!(percentile(&[4.0, 1.0, 3.0, 2.0], 50.0), 2.5);
    }

    #[test]
    fn p95_is_a_measured_value() {
        let values: Vec<f64> = (1..=10).map(f64::from).collect();
        // ceil(0.95 · 10) = 10 → el mayor.
        assert_eq!(percentile(&values, 95.0), 10.0);
        let twenty: Vec<f64> = (1..=20).map(f64::from).collect();
        assert_eq!(percentile(&twenty, 95.0), 19.0);
    }

    #[test]
    fn no_values_no_number() {
        assert!(percentile(&[], 50.0).is_nan());
    }

    #[test]
    fn batch_round_trips_through_json() {
        let dir = tempfile::tempdir().expect("temporal");
        let batch = Batch {
            side: Side::Rust,
            unix_time: 1,
            runs: 2,
            program: "mayo".into(),
            measurements: vec![Measurement::new("p_hello", Side::Rust, Unit::Ms, vec![2.0, 1.0])],
            skipped: vec![Skipped {
                metric: "rss_200".into(),
                reason: "porque sí".into(),
                detail: String::new(),
            }],
        };
        let path = batch.save(dir.path()).expect("guarda");
        assert_eq!(Batch::load(&path).expect("lee"), batch);
        assert_eq!(batch.measurements[0].median, 1.5);
    }
}
