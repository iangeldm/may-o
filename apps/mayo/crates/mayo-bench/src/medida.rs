//! Lo que sale de medir: una [`Medida`] por métrica y lado, y una [`Tanda`]
//! (todas las medidas de una corrida de `mayo-bench medir`) por archivo JSON.

use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};

use anyhow::Context as _;
use serde::{Deserialize, Serialize};

/// Qué `mayo` se midió.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, clap::ValueEnum)]
#[serde(rename_all = "lowercase")]
pub enum Lado {
    /// El binario de Rust (`apps/mayo`).
    Rust,
    /// El CLI de TypeScript (`apps/cli`).
    Ts,
}

/// En qué se cuentan los valores.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Unidad {
    /// Milisegundos de reloj.
    Ms,
    /// Bytes (tamaño en disco, memoria residente).
    Bytes,
    /// Instrucciones ejecutadas (valgrind, solo Linux).
    Instrucciones,
}

/// Los valores de una métrica en un lado, con su mediana y su p95.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Medida {
    pub metrica: String,
    pub lado: Lado,
    pub unidad: Unidad,
    /// En el orden en que se midieron.
    pub valores: Vec<f64>,
    pub mediana: f64,
    pub p95: f64,
}

impl Medida {
    pub fn new(metrica: &str, lado: Lado, unidad: Unidad, valores: Vec<f64>) -> Self {
        let mediana = percentil(&valores, 50.0);
        let p95 = percentil(&valores, 95.0);
        Self { metrica: metrica.to_owned(), lado, unidad, valores, mediana, p95 }
    }
}

/// Percentil por rango más cercano (sin interpolar): siempre es un valor que
/// de verdad se midió. La mediana de un número par de valores es la media de
/// los dos centrales. Sin valores, `NaN`.
pub fn percentil(valores: &[f64], p: f64) -> f64 {
    let mut orden: Vec<f64> = valores.iter().copied().filter(|v| !v.is_nan()).collect();
    if orden.is_empty() {
        return f64::NAN;
    }
    orden.sort_by(f64::total_cmp);
    let n = orden.len();
    if (p - 50.0).abs() < f64::EPSILON && n.is_multiple_of(2) {
        return (orden[n / 2 - 1] + orden[n / 2]) / 2.0;
    }
    // Rango más cercano: ceil(p/100 · n), contado desde 1.
    let rango = ((p / 100.0) * n as f64).ceil() as usize;
    orden[rango.clamp(1, n) - 1]
}

/// Todas las medidas de una corrida de `mayo-bench medir`.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Tanda {
    pub lado: Lado,
    /// Segundos desde 1970 (UTC) al terminar.
    pub fecha_unix: u64,
    /// Corridas medidas por métrica (sin contar la de calentamiento).
    pub corridas: usize,
    /// Lo que se ejecutó (ruta del binario o del script).
    pub programa: String,
    pub medidas: Vec<Medida>,
}

impl Tanda {
    /// La escribe en `carpeta/tanda-<lado>-<ms>.json` y devuelve la ruta.
    pub fn guardar(&self, carpeta: &Path) -> anyhow::Result<PathBuf> {
        std::fs::create_dir_all(carpeta)
            .with_context(|| format!("no pude crear {}", carpeta.display()))?;
        let ms = SystemTime::now().duration_since(UNIX_EPOCH).map_or(0, |d| d.as_millis());
        let lado = match self.lado {
            Lado::Rust => "rust",
            Lado::Ts => "ts",
        };
        let ruta = carpeta.join(format!("tanda-{lado}-{ms}.json"));
        let texto = serde_json::to_string_pretty(self)?;
        std::fs::write(&ruta, texto)
            .with_context(|| format!("no pude escribir {}", ruta.display()))?;
        Ok(ruta)
    }

    pub fn leer(ruta: &Path) -> anyhow::Result<Self> {
        let texto = std::fs::read_to_string(ruta)
            .with_context(|| format!("no pude leer {}", ruta.display()))?;
        serde_json::from_str(&texto).with_context(|| format!("{} no es una tanda", ruta.display()))
    }
}

pub fn ahora_unix() -> u64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map_or(0, |d| d.as_secs())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn mediana_de_impares_y_pares() {
        assert_eq!(percentil(&[3.0, 1.0, 2.0], 50.0), 2.0);
        assert_eq!(percentil(&[4.0, 1.0, 3.0, 2.0], 50.0), 2.5);
    }

    #[test]
    fn p95_es_un_valor_medido() {
        let valores: Vec<f64> = (1..=10).map(f64::from).collect();
        // ceil(0.95 · 10) = 10 → el mayor.
        assert_eq!(percentil(&valores, 95.0), 10.0);
        let veinte: Vec<f64> = (1..=20).map(f64::from).collect();
        assert_eq!(percentil(&veinte, 95.0), 19.0);
    }

    #[test]
    fn sin_valores_no_hay_cifra() {
        assert!(percentil(&[], 50.0).is_nan());
    }

    #[test]
    fn la_tanda_va_y_vuelve_por_json() {
        let dir = tempfile::tempdir().expect("temporal");
        let tanda = Tanda {
            lado: Lado::Rust,
            fecha_unix: 1,
            corridas: 2,
            programa: "mayo".into(),
            medidas: vec![Medida::new("p_hola", Lado::Rust, Unidad::Ms, vec![2.0, 1.0])],
        };
        let ruta = tanda.guardar(dir.path()).expect("guarda");
        assert_eq!(Tanda::leer(&ruta).expect("lee"), tanda);
        assert_eq!(tanda.medidas[0].mediana, 1.5);
    }
}
