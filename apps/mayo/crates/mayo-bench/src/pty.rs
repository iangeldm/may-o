//! El ejecutor PTY: abre un programa en una pseudoterminal (ConPTY en
//! Windows, openpty en Unix), interpreta lo que dibuja con un emulador de
//! terminal (`vt100`) y espera a que aparezca un texto en la pantalla.
//!
//! Solo mira la pantalla, como la persona: no toca el código de `mayo` ni
//! el del CLI de TypeScript, así que mide igual a los dos. Cada espera tiene
//! su tope; al pasarlo, falla con lo que había en pantalla.

use std::ffi::OsString;
use std::io::{Read, Write};
use std::num::NonZeroU16;
use std::path::Path;
use std::sync::mpsc::{self, Receiver, RecvTimeoutError};
use std::time::{Duration, Instant};

use anyhow::{Context as _, anyhow, bail};
use portable_pty::{Child, CommandBuilder, MasterPty, PtySize, native_pty_system};

/// Tamaño de la terminal en todas las mediciones.
pub const FILAS: u16 = 40;
pub const COLUMNAS: u16 = 120;

/// Lo que pide la terminal cuando quiere saber dónde está el cursor (ConPTY
/// lo manda al arrancar y espera respuesta).
const PREGUNTA_CURSOR: &[u8] = b"\x1b[6n";

/// Un programa corriendo en una pseudoterminal. Se mata al soltarlo.
pub struct Terminal {
    pantalla: vt100::Parser,
    llegadas: Receiver<(Vec<u8>, Instant)>,
    escritor: Box<dyn Write + Send>,
    hijo: Box<dyn Child + Send + Sync>,
    _maestro: Box<dyn MasterPty + Send>,
    /// Justo antes de lanzar el proceso.
    pub inicio: Instant,
    /// Cuándo llegó lo último que se leyó.
    ultima_llegada: Instant,
}

impl std::fmt::Debug for Terminal {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.debug_struct("Terminal").field("pid", &self.pid()).finish_non_exhaustive()
    }
}

impl Terminal {
    /// Lanza `programa args` en una PTY de [`FILAS`]×[`COLUMNAS`], en `cwd`,
    /// con `variables` sobre el entorno de `mayo-bench` (`None` = quitarla).
    pub fn abrir(
        programa: &Path,
        args: &[OsString],
        cwd: &Path,
        variables: &[(&str, Option<OsString>)],
    ) -> anyhow::Result<Self> {
        let par = native_pty_system()
            .openpty(PtySize { rows: FILAS, cols: COLUMNAS, pixel_width: 0, pixel_height: 0 })
            .map_err(|error| anyhow!("no pude abrir la pseudoterminal: {error}"))?;
        let mut comando = CommandBuilder::new(programa);
        comando.args(args);
        comando.cwd(cwd);
        comando.env("TERM", "xterm-256color");
        for (nombre, valor) in variables {
            match valor {
                Some(valor) => comando.env(nombre, valor),
                None => comando.env_remove(nombre),
            }
        }
        let mut lector = par
            .master
            .try_clone_reader()
            .map_err(|error| anyhow!("no pude leer la pseudoterminal: {error}"))?;
        let escritor = par
            .master
            .take_writer()
            .map_err(|error| anyhow!("no pude escribir en la pseudoterminal: {error}"))?;

        let inicio = Instant::now();
        let hijo = par
            .slave
            .spawn_command(comando)
            .map_err(|error| anyhow!("no pude lanzar {}: {error}", programa.display()))?;
        // El lado del hijo es suyo: si lo guardáramos, la lectura no vería el EOF.
        drop(par.slave);

        let (enviar, llegadas) = mpsc::channel();
        std::thread::spawn(move || {
            let mut bloque = [0u8; 16 * 1024];
            loop {
                match lector.read(&mut bloque) {
                    Ok(0) | Err(_) => break,
                    Ok(leidos) => {
                        if enviar.send((bloque[..leidos].to_vec(), Instant::now())).is_err() {
                            break;
                        }
                    }
                }
            }
        });

        Ok(Self {
            pantalla: vt100::Parser::new(
                NonZeroU16::MIN.saturating_add(FILAS - 1),
                NonZeroU16::MIN.saturating_add(COLUMNAS - 1),
                0,
            ),
            llegadas,
            escritor,
            hijo,
            _maestro: par.master,
            inicio,
            ultima_llegada: inicio,
        })
    }

    pub fn pid(&self) -> Option<u32> {
        self.hijo.process_id()
    }

    /// El texto de la pantalla ahora mismo.
    pub fn pantalla(&self) -> String {
        self.pantalla.screen().contents()
    }

    /// Procesa un bloque recibido y contesta lo que la terminal deba contestar.
    fn procesar(&mut self, bloque: &[u8], llegada: Instant) -> anyhow::Result<()> {
        self.pantalla.process(bloque);
        self.ultima_llegada = llegada;
        if bloque.windows(PREGUNTA_CURSOR.len()).any(|ventana| ventana == PREGUNTA_CURSOR) {
            let (fila, columna) = self.pantalla.screen().cursor_position();
            let respuesta = format!("\x1b[{};{}R", fila + 1, columna + 1);
            self.escritor.write_all(respuesta.as_bytes())?;
            self.escritor.flush()?;
        }
        Ok(())
    }

    /// Espera hasta que `listo(pantalla)` se cumpla y devuelve el instante en
    /// que llegó el bloque que lo hizo cumplirse.
    pub fn esperar(
        &mut self,
        que: &str,
        tope: Duration,
        listo: impl Fn(&str) -> bool,
    ) -> anyhow::Result<Instant> {
        if listo(&self.pantalla()) {
            return Ok(self.ultima_llegada);
        }
        let limite = Instant::now() + tope;
        loop {
            let resta = limite.saturating_duration_since(Instant::now());
            match self.llegadas.recv_timeout(resta) {
                Ok((bloque, llegada)) => {
                    self.procesar(&bloque, llegada)?;
                    // Lo que ya esté en cola se procesa antes de mirar: el
                    // instante es el del bloque que completó la pantalla.
                    if listo(&self.pantalla()) {
                        return Ok(llegada);
                    }
                }
                Err(RecvTimeoutError::Timeout) => bail!(
                    "no apareció {que} en {} ms; en pantalla:\n{}",
                    tope.as_millis(),
                    self.pantalla()
                ),
                Err(RecvTimeoutError::Disconnected) => bail!(
                    "el proceso cerró la terminal esperando {que}; en pantalla:\n{}",
                    self.pantalla()
                ),
            }
        }
    }

    /// Espera a que aparezca `texto` en la pantalla.
    pub fn esperar_texto(&mut self, texto: &str, tope: Duration) -> anyhow::Result<Instant> {
        self.esperar(&format!("{texto:?}"), tope, |pantalla| pantalla.contains(texto))
    }

    /// Espera a que la terminal pase `quieto` sin recibir nada (con tope).
    pub fn esperar_calma(&mut self, quieto: Duration, tope: Duration) -> anyhow::Result<()> {
        let limite = Instant::now() + tope;
        loop {
            if Instant::now() >= limite {
                bail!("la pantalla no se quedó quieta en {} ms", tope.as_millis());
            }
            match self.llegadas.recv_timeout(quieto) {
                Ok((bloque, llegada)) => self.procesar(&bloque, llegada)?,
                Err(RecvTimeoutError::Timeout) => return Ok(()),
                Err(RecvTimeoutError::Disconnected) => bail!("el proceso cerró la terminal"),
            }
        }
    }

    /// Escribe `bytes` como si se tecleara y devuelve el instante justo
    /// después de entregarlos a la terminal.
    pub fn escribir(&mut self, bytes: &[u8]) -> anyhow::Result<Instant> {
        self.escritor.write_all(bytes).context("no pude escribir en la terminal")?;
        self.escritor.flush().context("no pude escribir en la terminal")?;
        Ok(Instant::now())
    }
}

impl Drop for Terminal {
    fn drop(&mut self) {
        let _ = self.hijo.kill();
        let _ = self.hijo.wait();
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Un programa que escribe algo, espera una línea y la repite.
    fn eco() -> (std::path::PathBuf, Vec<OsString>) {
        if cfg!(windows) {
            (
                "powershell".into(),
                [
                    "-NoProfile",
                    "-Command",
                    "Write-Host 'listo-eco'; $l = Read-Host; Write-Host \"vi-$l\"",
                ]
                .map(OsString::from)
                .to_vec(),
            )
        } else {
            ("sh".into(), ["-c", "echo listo-eco; read l; echo vi-$l"].map(OsString::from).to_vec())
        }
    }

    #[test]
    fn ve_la_pantalla_y_teclea() {
        let dir = tempfile::tempdir().expect("temporal");
        let (programa, args) = eco();
        let mut terminal = Terminal::abrir(&programa, &args, dir.path(), &[]).expect("abre");
        let listo = terminal.esperar_texto("listo-eco", Duration::from_secs(20)).expect("listo");
        assert!(listo >= terminal.inicio);
        let tecleado = terminal.escribir(b"abc\r").expect("teclea");
        let visto = terminal.esperar_texto("vi-abc", Duration::from_secs(20)).expect("eco");
        assert!(visto >= tecleado);
        assert!(terminal.pid().is_some());
    }

    #[test]
    fn el_tope_falla_con_la_pantalla() {
        let dir = tempfile::tempdir().expect("temporal");
        let (programa, args) = eco();
        let mut terminal = Terminal::abrir(&programa, &args, dir.path(), &[]).expect("abre");
        terminal.esperar_texto("listo-eco", Duration::from_secs(20)).expect("listo");
        let error = terminal
            .esperar_texto("nunca-sale", Duration::from_millis(300))
            .expect_err("no aparece");
        assert!(error.to_string().contains("listo-eco"), "{error}");
    }
}
