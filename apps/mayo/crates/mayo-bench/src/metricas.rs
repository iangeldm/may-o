//! Las métricas de proceso: cada una lanza el `mayo` de un lado contra el
//! modelo simulado y devuelve sus valores. Una corrida que falla (código de
//! salida, respuesta que no llega, tope de tiempo) hace fallar la métrica:
//! nunca se mezcla un valor roto con los buenos.

use std::path::{Path, PathBuf};
use std::process::Command;
use std::time::Duration;

use anyhow::{Context as _, bail, ensure};

use crate::entorno::Entorno;
use crate::medida::{Lado, Medida, Tanda, Unidad, ahora_unix};
use crate::modelo::{self, Modelo};
use crate::proceso::cronometrar;

/// Lo que dice el modelo simulado en `p_hola`: se busca en la salida para
/// saber que la respuesta llegó de verdad.
const RESPUESTA_HOLA: &str = "Hola, soy el modelo simulado de mayo-bench.";

/// Tope por corrida: nada de lo medido debería acercarse.
const TOPE: Duration = Duration::from_secs(60);

/// Las métricas de proceso.
#[derive(Debug, Clone, Copy, PartialEq, Eq, clap::ValueEnum)]
pub enum Metrica {
    /// `mayo -p "hola"` contra el modelo simulado, hasta el exit.
    #[value(name = "p_hola")]
    PHola,
    /// Lo que ocupa instalado (Rust: el binario de release).
    #[value(name = "tamano_instalado")]
    TamanoInstalado,
}

impl Metrica {
    pub const TODAS: &[Metrica] = &[Metrica::PHola, Metrica::TamanoInstalado];

    pub fn nombre(self) -> &'static str {
        match self {
            Metrica::PHola => "p_hola",
            Metrica::TamanoInstalado => "tamano_instalado",
        }
    }
}

/// Qué `mayo` se mide y cómo se lanza.
#[derive(Debug, Clone)]
pub struct Objetivo {
    pub lado: Lado,
    /// Rust: el binario.
    pub programa: PathBuf,
}

impl Objetivo {
    pub fn rust(binario: PathBuf) -> anyhow::Result<Self> {
        ensure!(
            binario.is_file(),
            "no encuentro el binario de mayo en {} (compílalo con `cargo build --release -p \
             mayo` o pasa --mayo <ruta>)",
            binario.display()
        );
        Ok(Self { lado: Lado::Rust, programa: binario })
    }

    /// Un `Command` que lanza este `mayo` con `args`, aislado en `entorno`.
    fn comando(&self, entorno: &Entorno, args: &[&str]) -> Command {
        let mut comando = Command::new(&self.programa);
        comando.args(args);
        entorno.aplicar(&mut comando);
        comando
    }
}

/// Mide `metricas` en `objetivo`, `corridas` veces cada una.
pub fn medir(objetivo: &Objetivo, metricas: &[Metrica], corridas: usize) -> anyhow::Result<Tanda> {
    ensure!(corridas > 0, "hace falta al menos una corrida");
    let mut medidas = Vec::new();
    for metrica in metricas {
        let medida = match metrica {
            Metrica::PHola => p_hola(objetivo, corridas),
            Metrica::TamanoInstalado => tamano_instalado(objetivo, corridas),
        }
        .with_context(|| format!("falló {}", metrica.nombre()))?;
        medidas.push(medida);
    }
    Ok(Tanda {
        lado: objetivo.lado,
        fecha_unix: ahora_unix(),
        corridas,
        programa: objetivo.programa.display().to_string(),
        medidas,
    })
}

/// Una corrida de `-p "hola"`: el tiempo hasta el exit, en ms.
fn una_p_hola(objetivo: &Objetivo, entorno: &Entorno, modelo: &Modelo) -> anyhow::Result<f64> {
    let antes = modelo.peticiones();
    let corrida = cronometrar(&mut objetivo.comando(entorno, &["-p", "hola"]), TOPE)?;
    if !corrida.estado.success() {
        bail!("salió con {}: {}", corrida.estado, corrida.stderr.trim());
    }
    ensure!(
        corrida.stdout.contains(RESPUESTA_HOLA),
        "la respuesta del modelo no llegó a la salida: {:?}",
        corrida.stdout
    );
    ensure!(modelo.peticiones() > antes, "el modelo simulado no recibió la petición");
    Ok(corrida.duracion.as_secs_f64() * 1000.0)
}

fn p_hola(objetivo: &Objetivo, corridas: usize) -> anyhow::Result<Medida> {
    let modelo = Modelo::iniciar(0, modelo::siempre(RESPUESTA_HOLA))?;
    // Una carpeta de datos para todas las corridas, como la de una persona:
    // la primera (de calentamiento, no cuenta) crea la base y sus migraciones.
    let entorno = Entorno::nuevo(&modelo.base_url())?;
    una_p_hola(objetivo, &entorno, &modelo).context("corrida de calentamiento")?;
    let mut valores = Vec::with_capacity(corridas);
    for numero in 1..=corridas {
        valores.push(
            una_p_hola(objetivo, &entorno, &modelo).with_context(|| format!("corrida {numero}"))?,
        );
    }
    Ok(Medida::new(Metrica::PHola.nombre(), objetivo.lado, Unidad::Ms, valores))
}

/// Rust: el tamaño del binario de release. (El de TS llega con su lado.)
fn tamano_instalado(objetivo: &Objetivo, corridas: usize) -> anyhow::Result<Medida> {
    let mut valores = Vec::with_capacity(corridas);
    for _ in 0..corridas {
        valores.push(tamano_archivo(&objetivo.programa)? as f64);
    }
    Ok(Medida::new(Metrica::TamanoInstalado.nombre(), objetivo.lado, Unidad::Bytes, valores))
}

fn tamano_archivo(ruta: &Path) -> anyhow::Result<u64> {
    Ok(std::fs::metadata(ruta).with_context(|| format!("no pude leer {}", ruta.display()))?.len())
}
