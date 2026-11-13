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
use serde_json::Value;

use crate::entorno::Entorno;
use crate::medida::{Lado, Medida, Tanda, Unidad, ahora_unix};
use crate::modelo::{self, Guion, Modelo};
use crate::proceso::cronometrar;
use crate::pty::Terminal;
use crate::repo::{self, Repo};
use crate::rss::rss;

/// Lo que dice el modelo simulado en `p_hola`: se busca en la salida para
/// saber que la respuesta llegó de verdad.
const RESPUESTA_HOLA: &str = "Hola, soy el modelo simulado de mayo-bench.";

/// Tope por corrida de proceso: nada de lo medido debería acercarse.
const TOPE: Duration = Duration::from_secs(60);
/// Tope para que la TUI se vea lista o muestre una tecla o una respuesta.
const TOPE_PANTALLA: Duration = Duration::from_secs(30);
/// Cuánto tiene que pasar sin dibujar nada para dar la TUI por quieta.
const QUIETO: Duration = Duration::from_millis(750);

/// Mensajes enviados en `rss_200` (cada uno con su respuesta: 200 en total).
const MENSAJES_RSS: usize = 100;

/// Con qué empieza lo tecleado en `tecla_cuadro`: no aparece en ninguna otra
/// parte de la pantalla, así que encontrarlo es encontrar el compositor.
const PREFIJO_TECLAS: &str = "zq";
/// Letras tecleadas antes de vaciar el compositor (para que no salte de línea).
const TECLAS_POR_LINEA: usize = 20;

/// Las métricas de proceso.
#[derive(Debug, Clone, Copy, PartialEq, Eq, clap::ValueEnum)]
pub enum Metrica {
    /// Desde lanzar el proceso hasta que la TUI muestra el compositor listo.
    #[value(name = "arranque_tui")]
    ArranqueTui,
    /// Desde escribir una tecla en la PTY hasta que su carácter se ve.
    #[value(name = "tecla_cuadro")]
    TeclaCuadro,
    /// `mayo -p "hola"` contra el modelo simulado, hasta el exit.
    #[value(name = "p_hola")]
    PHola,
    /// Memoria residente con la TUI lista y quieta.
    #[value(name = "rss_reposo")]
    RssReposo,
    /// Memoria residente tras 100 mensajes y sus 100 respuestas.
    #[value(name = "rss_200")]
    Rss200,
    /// Lo que ocupa instalado (Rust: el binario de release).
    #[value(name = "tamano_instalado")]
    TamanoInstalado,
    /// Un `-p` que pide `fs_grep` sobre el repo sintético, menos `p_hola`.
    #[value(name = "fs_grep_repo")]
    FsGrepRepo,
    /// Un `-p` que pide `fs_find` sobre el repo sintético, menos `p_hola`.
    #[value(name = "fs_find_repo")]
    FsFindRepo,
}

impl Metrica {
    pub const TODAS: &[Metrica] = &[
        Metrica::ArranqueTui,
        Metrica::TeclaCuadro,
        Metrica::PHola,
        Metrica::RssReposo,
        Metrica::Rss200,
        Metrica::TamanoInstalado,
        Metrica::FsGrepRepo,
        Metrica::FsFindRepo,
    ];

    pub fn nombre(self) -> &'static str {
        match self {
            Metrica::ArranqueTui => "arranque_tui",
            Metrica::TeclaCuadro => "tecla_cuadro",
            Metrica::PHola => "p_hola",
            Metrica::RssReposo => "rss_reposo",
            Metrica::Rss200 => "rss_200",
            Metrica::TamanoInstalado => "tamano_instalado",
            Metrica::FsGrepRepo => "fs_grep_repo",
            Metrica::FsFindRepo => "fs_find_repo",
        }
    }
}

/// Lo que la TUI de un lado muestra en cada estado: lo único que el
/// ejecutor PTY sabe de ella.
#[derive(Debug, Clone, Copy)]
pub struct Marcas {
    /// El compositor vacío y listo para escribir.
    pub compositor: &'static str,
    /// La TUI quieta, sin turno en curso.
    pub reposo: &'static str,
}

/// Las de `crates/mayo-tui/src/view.rs`.
pub const MARCAS_RUST: Marcas = Marcas { compositor: "Escribe un mensaje…", reposo: "● listo" };

/// Qué `mayo` se mide y cómo se lanza.
#[derive(Debug, Clone)]
pub struct Objetivo {
    pub lado: Lado,
    /// Rust: el binario.
    pub programa: PathBuf,
    /// Argumentos que van antes de los de cada medición.
    pub previos: Vec<OsString>,
    pub marcas: Marcas,
}

impl Objetivo {
    pub fn rust(binario: PathBuf) -> anyhow::Result<Self> {
        ensure!(
            binario.is_file(),
            "no encuentro el binario de mayo en {} (compílalo con `cargo build --release -p \
             mayo` o pasa --mayo <ruta>)",
            binario.display()
        );
        Ok(Self { lado: Lado::Rust, programa: binario, previos: Vec::new(), marcas: MARCAS_RUST })
    }

    fn argumentos(&self, args: &[&str]) -> Vec<OsString> {
        self.previos.iter().cloned().chain(args.iter().map(OsString::from)).collect()
    }

    /// Un `Command` que lanza este `mayo` con `args`, aislado en `entorno`.
    fn comando(&self, entorno: &Entorno, args: &[&str]) -> Command {
        let mut comando = Command::new(&self.programa);
        comando.args(self.argumentos(args));
        entorno.aplicar(&mut comando);
        comando
    }

    /// Abre la TUI de este `mayo` en una PTY, aislada en `entorno`.
    fn tui(&self, entorno: &Entorno) -> anyhow::Result<Terminal> {
        Terminal::abrir(
            &self.programa,
            &self.argumentos(&[]),
            &entorno.proyecto,
            &entorno.variables(),
        )
    }
}

/// Mide `metricas` en `objetivo`, `corridas` veces cada una.
pub fn medir(objetivo: &Objetivo, metricas: &[Metrica], corridas: usize) -> anyhow::Result<Tanda> {
    ensure!(corridas > 0, "hace falta al menos una corrida");
    let mut medidas = Vec::new();
    // El repo sintético se genera una vez y lo comparten las dos de `fs_*`.
    let mut repo: Option<RepoMedido> = None;
    for metrica in metricas {
        let medida = match metrica {
            Metrica::ArranqueTui => arranque_tui(objetivo, corridas),
            Metrica::TeclaCuadro => tecla_cuadro(objetivo, corridas),
            Metrica::PHola => p_hola(objetivo, corridas),
            Metrica::RssReposo => rss_reposo(objetivo, corridas),
            Metrica::Rss200 => rss_200(objetivo, corridas),
            Metrica::TamanoInstalado => tamano_instalado(objetivo, corridas),
            Metrica::FsGrepRepo | Metrica::FsFindRepo => {
                let listo = match repo.take() {
                    Some(listo) => listo,
                    None => RepoMedido::nuevo()?,
                };
                let medida = fs_repo(objetivo, &listo, *metrica, corridas);
                repo = Some(listo);
                medida
            }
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

fn ms(duracion: Duration) -> f64 {
    duracion.as_secs_f64() * 1000.0
}

/// Repite `una` `corridas` veces tras una de calentamiento que no cuenta.
fn con_calentamiento(
    corridas: usize,
    mut una: impl FnMut() -> anyhow::Result<f64>,
) -> anyhow::Result<Vec<f64>> {
    una().context("corrida de calentamiento")?;
    (1..=corridas).map(|numero| una().with_context(|| format!("corrida {numero}"))).collect()
}

// ---- -p ---------------------------------------------------------------------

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
    Ok(ms(corrida.duracion))
}

fn p_hola(objetivo: &Objetivo, corridas: usize) -> anyhow::Result<Medida> {
    let modelo = Modelo::iniciar(0, modelo::siempre(RESPUESTA_HOLA))?;
    // Una carpeta de datos para todas las corridas, como la de una persona:
    // la de calentamiento crea la base y sus migraciones.
    let entorno = Entorno::nuevo(&modelo.base_url())?;
    let valores = con_calentamiento(corridas, || una_p_hola(objetivo, &entorno, &modelo))?;
    Ok(Medida::new(Metrica::PHola.nombre(), objetivo.lado, Unidad::Ms, valores))
}

// ---- TUI --------------------------------------------------------------------

/// Abre la TUI y espera el compositor listo.
fn tui_lista(objetivo: &Objetivo, entorno: &Entorno) -> anyhow::Result<(Terminal, Duration)> {
    let mut terminal = objetivo.tui(entorno)?;
    let listo = terminal.esperar_texto(objetivo.marcas.compositor, TOPE_PANTALLA)?;
    let arranque = listo - terminal.inicio;
    Ok((terminal, arranque))
}

fn arranque_tui(objetivo: &Objetivo, corridas: usize) -> anyhow::Result<Medida> {
    let modelo = Modelo::iniciar(0, modelo::siempre(RESPUESTA_HOLA))?;
    let entorno = Entorno::nuevo(&modelo.base_url())?;
    let valores = con_calentamiento(corridas, || Ok(ms(tui_lista(objetivo, &entorno)?.1)))?;
    Ok(Medida::new(Metrica::ArranqueTui.nombre(), objetivo.lado, Unidad::Ms, valores))
}

/// Teclea una letra y espera a ver `esperado` (lo que debe quedar escrito).
fn una_tecla(terminal: &mut Terminal, letra: char, esperado: &str) -> anyhow::Result<f64> {
    let mut bytes = [0u8; 4];
    let tecleado = terminal.escribir(letra.encode_utf8(&mut bytes).as_bytes())?;
    let visto = terminal.esperar_texto(esperado, TOPE_PANTALLA)?;
    Ok(ms(visto.saturating_duration_since(tecleado)))
}

/// Vacía el compositor (Ctrl+U) y vuelve a escribir el prefijo, sin medir.
fn reiniciar_compositor(terminal: &mut Terminal, marcas: Marcas) -> anyhow::Result<()> {
    terminal.escribir(b"\x15")?;
    terminal.esperar_texto(marcas.compositor, TOPE_PANTALLA)?;
    terminal.escribir(PREFIJO_TECLAS.as_bytes())?;
    terminal.esperar_texto(PREFIJO_TECLAS, TOPE_PANTALLA)?;
    Ok(())
}

fn tecla_cuadro(objetivo: &Objetivo, corridas: usize) -> anyhow::Result<Medida> {
    let modelo = Modelo::iniciar(0, modelo::siempre(RESPUESTA_HOLA))?;
    let entorno = Entorno::nuevo(&modelo.base_url())?;
    let (mut terminal, _) = tui_lista(objetivo, &entorno)?;
    terminal.esperar_calma(QUIETO, TOPE_PANTALLA)?;
    reiniciar_compositor(&mut terminal, objetivo.marcas)?;
    // Una tecla de calentamiento que no cuenta.
    let mut escrito = String::from(PREFIJO_TECLAS);
    escrito.push('a');
    una_tecla(&mut terminal, 'a', &escrito).context("tecla de calentamiento")?;

    let mut valores = Vec::with_capacity(corridas);
    for numero in 0..corridas {
        if escrito.len() - PREFIJO_TECLAS.len() >= TECLAS_POR_LINEA {
            reiniciar_compositor(&mut terminal, objetivo.marcas)?;
            escrito = String::from(PREFIJO_TECLAS);
        }
        let letra = char::from(b'b' + (numero % 25) as u8);
        escrito.push(letra);
        valores.push(
            una_tecla(&mut terminal, letra, &escrito)
                .with_context(|| format!("tecla {}", numero + 1))?,
        );
    }
    Ok(Medida::new(Metrica::TeclaCuadro.nombre(), objetivo.lado, Unidad::Ms, valores))
}

/// RSS del proceso de la TUI, tras dejarla quieta.
fn rss_quieta(terminal: &mut Terminal) -> anyhow::Result<f64> {
    terminal.esperar_calma(QUIETO, TOPE_PANTALLA)?;
    let pid = terminal.pid().context("la pseudoterminal no dio el pid del proceso")?;
    Ok(rss(pid)? as f64)
}

fn rss_reposo(objetivo: &Objetivo, corridas: usize) -> anyhow::Result<Medida> {
    let modelo = Modelo::iniciar(0, modelo::siempre(RESPUESTA_HOLA))?;
    let entorno = Entorno::nuevo(&modelo.base_url())?;
    let valores = con_calentamiento(corridas, || {
        let (mut terminal, _) = tui_lista(objetivo, &entorno)?;
        rss_quieta(&mut terminal)
    })?;
    Ok(Medida::new(Metrica::RssReposo.nombre(), objetivo.lado, Unidad::Bytes, valores))
}

/// El texto que pide la persona en el mensaje `n` de `rss_200`…
fn mensaje(n: usize) -> String {
    format!("mensaje {n} del banco")
}

/// …y el que contesta el modelo simulado.
fn respuesta(n: usize) -> String {
    format!("respuesta {n} del banco lista")
}

/// Contesta `respuesta(n)` al último `mensaje(n)` que vea en la petición.
fn guion_eco() -> Guion {
    Arc::new(|peticion: &Value| {
        let ultimo = peticion["messages"]
            .as_array()
            .into_iter()
            .flatten()
            .rev()
            .find(|mensaje| mensaje["role"] == "user")
            .and_then(|mensaje| mensaje["content"].as_str().map(str::to_owned))
            .unwrap_or_default();
        let n = ultimo
            .strip_prefix("mensaje ")
            .and_then(|resto| resto.split_whitespace().next())
            .and_then(|numero| numero.parse().ok())
            .unwrap_or(0);
        modelo::texto(&[&respuesta(n)])
    })
}

/// Una sesión de 100 mensajes con sus respuestas; la RSS al final.
fn una_rss_200(objetivo: &Objetivo, entorno: &Entorno, modelo: &Modelo) -> anyhow::Result<f64> {
    let (mut terminal, _) = tui_lista(objetivo, entorno)?;
    let antes = modelo.peticiones();
    for n in 1..=MENSAJES_RSS {
        terminal.escribir(format!("{}\r", mensaje(n)).as_bytes())?;
        let esperado = respuesta(n);
        let reposo = objetivo.marcas.reposo;
        terminal
            .esperar(&format!("{esperado:?} y la TUI en reposo"), TOPE_PANTALLA, |pantalla| {
                pantalla.contains(&esperado) && pantalla.contains(reposo)
            })
            .with_context(|| format!("mensaje {n}"))?;
    }
    ensure!(
        modelo.peticiones() - antes >= MENSAJES_RSS,
        "el modelo simulado recibió {} peticiones, no {MENSAJES_RSS}",
        modelo.peticiones() - antes
    );
    rss_quieta(&mut terminal)
}

fn rss_200(objetivo: &Objetivo, corridas: usize) -> anyhow::Result<Medida> {
    let modelo = Modelo::iniciar(0, guion_eco())?;
    let mut valores = Vec::with_capacity(corridas);
    for numero in 1..=corridas {
        // Una carpeta nueva por corrida: cada sesión empieza vacía.
        let entorno = Entorno::nuevo(&modelo.base_url())?;
        valores.push(
            una_rss_200(objetivo, &entorno, &modelo)
                .with_context(|| format!("corrida {numero}"))?,
        );
    }
    Ok(Medida::new(Metrica::Rss200.nombre(), objetivo.lado, Unidad::Bytes, valores))
}

// ---- herramientas sobre el repo sintético ------------------------------------

/// Lo que pide la persona en `fs_grep_repo` y `fs_find_repo`.
const PIDE_GREP: &str = "busca la aguja en el repo";
const PIDE_FIND: &str = "busca los archivos aguja del repo";

/// Lo que contesta el modelo tras ver el resultado: cuántas encontró.
fn encontradas(cuantas: usize) -> String {
    format!("Encontré {cuantas} agujas en total.")
}

/// El modelo de las métricas `fs_*`: a «hola» contesta como en `p_hola`; a
/// [`PIDE_GREP`]/[`PIDE_FIND`] pide la herramienta y, con su resultado
/// delante, dice cuántas líneas con aguja vio. Así la corrida solo vale si
/// la herramienta recorrió el repo entero y respetó el `.gitignore`.
fn guion_fs() -> Guion {
    Arc::new(|peticion: &Value| {
        let pidio = modelo::contenidos(peticion, "user").pop().unwrap_or_default();
        if modelo::ultimo_rol(peticion) == "tool" {
            let resultado = modelo::contenidos(peticion, "tool").pop().unwrap_or_default();
            let cuantas = if pidio.contains(PIDE_GREP) {
                resultado.lines().filter(|linea| linea.contains(repo::AGUJA)).count()
            } else {
                resultado.lines().filter(|linea| linea.trim_end().ends_with("_aguja.rs")).count()
            };
            return modelo::texto(&[&encontradas(cuantas)]);
        }
        if pidio.contains(PIDE_GREP) {
            modelo::llamada("g1", "fs_grep", &serde_json::json!({ "pattern": repo::AGUJA }))
        } else if pidio.contains(PIDE_FIND) {
            modelo::llamada("f1", "fs_find", &serde_json::json!({ "pattern": repo::GLOB_AGUJA }))
        } else {
            modelo::texto(&[RESPUESTA_HOLA])
        }
    })
}

/// El repo sintético ya generado, con su modelo y su carpeta de datos.
struct RepoMedido {
    modelo: Modelo,
    entorno: Entorno,
    repo: Repo,
}

impl RepoMedido {
    fn nuevo() -> anyhow::Result<Self> {
        let modelo = Modelo::iniciar(0, guion_fs())?;
        let entorno = Entorno::nuevo(&modelo.base_url())?;
        let repo = repo::generar(&entorno.proyecto, repo::SEMILLA, repo::ARCHIVOS)
            .context("no pude generar el repo sintético")?;
        Ok(Self { modelo, entorno, repo })
    }
}

/// Una corrida de `-p <pide>`: el tiempo hasta el exit, validando que el
/// modelo vio `esperadas` agujas.
fn una_fs(
    objetivo: &Objetivo,
    listo: &RepoMedido,
    pide: &str,
    esperadas: usize,
) -> anyhow::Result<f64> {
    let corrida = cronometrar(&mut objetivo.comando(&listo.entorno, &["-p", pide]), TOPE)?;
    if !corrida.estado.success() {
        bail!("salió con {}: {}", corrida.estado, corrida.stderr.trim());
    }
    ensure!(
        corrida.stdout.contains(&encontradas(esperadas)),
        "la herramienta no vio las {esperadas} agujas del repo: {:?}",
        corrida.stdout
    );
    Ok(ms(corrida.duracion))
}

/// Cada valor es una pareja medida seguida: `-p` con la herramienta menos
/// `-p "hola"`, en la misma carpeta y el mismo repo. Lo que queda es el
/// coste de la herramienta (y de su resultado en el turno), no el arranque.
fn fs_repo(
    objetivo: &Objetivo,
    listo: &RepoMedido,
    metrica: Metrica,
    corridas: usize,
) -> anyhow::Result<Medida> {
    let (pide, esperadas) = match metrica {
        Metrica::FsGrepRepo => (PIDE_GREP, listo.repo.agujas_visibles),
        _ => (PIDE_FIND, listo.repo.nombres_visibles),
    };
    let valores = con_calentamiento(corridas, || {
        let hola = una_p_hola(objetivo, &listo.entorno, &listo.modelo)?;
        let herramienta = una_fs(objetivo, listo, pide, esperadas)?;
        Ok(herramienta - hola)
    })?;
    Ok(Medida::new(metrica.nombre(), objetivo.lado, Unidad::Ms, valores))
}

// ---- tamaño -----------------------------------------------------------------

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

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn el_eco_contesta_al_ultimo_mensaje() {
        let guion = guion_eco();
        let peticion = json!({ "messages": [
            { "role": "user", "content": mensaje(1) },
            { "role": "assistant", "content": respuesta(1) },
            { "role": "user", "content": mensaje(2) },
        ] });
        assert!(guion(&peticion).contains(&respuesta(2)));
    }

    #[test]
    fn ninguna_respuesta_contiene_a_otra() {
        // Si «respuesta 1» estuviera dentro de «respuesta 10», la espera
        // del mensaje 1 se daría por cumplida con el 10.
        for a in 1..=MENSAJES_RSS {
            for b in 1..=MENSAJES_RSS {
                if a != b {
                    assert!(!respuesta(b).contains(&respuesta(a)), "{a} en {b}");
                }
            }
        }
    }
}
