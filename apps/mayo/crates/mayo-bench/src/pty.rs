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
pub const ROWS: u16 = 40;
pub const COLS: u16 = 120;

/// Lo que pide la terminal cuando quiere saber dónde está el cursor (ConPTY
/// lo manda al arrancar y espera respuesta).
const CURSOR_QUERY: &[u8] = b"\x1b[6n";

/// Un programa corriendo en una pseudoterminal. Se mata al soltarlo.
pub struct Terminal {
    screen: vt100::Parser,
    arrivals: Receiver<(Vec<u8>, Instant)>,
    writer: Box<dyn Write + Send>,
    child: Box<dyn Child + Send + Sync>,
    _master: Box<dyn MasterPty + Send>,
    /// Justo antes de lanzar el proceso.
    pub started: Instant,
    /// Cuándo llegó lo último que se leyó.
    last_arrival: Instant,
}

impl std::fmt::Debug for Terminal {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.debug_struct("Terminal").field("pid", &self.pid()).finish_non_exhaustive()
    }
}

impl Terminal {
    /// Lanza `program args` en una PTY de [`ROWS`]×[`COLS`], en `cwd`, con
    /// `vars` sobre el entorno de `mayo-bench` (`None` = quitarla).
    pub fn open(
        program: &Path,
        args: &[OsString],
        cwd: &Path,
        vars: &[(&str, Option<OsString>)],
    ) -> anyhow::Result<Self> {
        let pair = native_pty_system()
            .openpty(PtySize { rows: ROWS, cols: COLS, pixel_width: 0, pixel_height: 0 })
            .map_err(|error| anyhow!("no pude abrir la pseudoterminal: {error}"))?;
        let mut command = CommandBuilder::new(program);
        command.args(args);
        command.cwd(cwd);
        command.env("TERM", "xterm-256color");
        for (name, value) in vars {
            match value {
                Some(value) => command.env(name, value),
                None => command.env_remove(name),
            }
        }
        let mut reader = pair
            .master
            .try_clone_reader()
            .map_err(|error| anyhow!("no pude leer la pseudoterminal: {error}"))?;
        let writer = pair
            .master
            .take_writer()
            .map_err(|error| anyhow!("no pude escribir en la pseudoterminal: {error}"))?;

        let started = Instant::now();
        let child = pair
            .slave
            .spawn_command(command)
            .map_err(|error| anyhow!("no pude lanzar {}: {error}", program.display()))?;
        // El lado del hijo es suyo: si lo guardáramos, la lectura no vería el EOF.
        drop(pair.slave);

        let (send, arrivals) = mpsc::channel();
        std::thread::spawn(move || {
            let mut block = [0u8; 16 * 1024];
            loop {
                match reader.read(&mut block) {
                    Ok(0) | Err(_) => break,
                    Ok(read) => {
                        if send.send((block[..read].to_vec(), Instant::now())).is_err() {
                            break;
                        }
                    }
                }
            }
        });

        Ok(Self {
            screen: vt100::Parser::new(
                NonZeroU16::MIN.saturating_add(ROWS - 1),
                NonZeroU16::MIN.saturating_add(COLS - 1),
                0,
            ),
            arrivals,
            writer,
            child,
            _master: pair.master,
            started,
            last_arrival: started,
        })
    }

    pub fn pid(&self) -> Option<u32> {
        self.child.process_id()
    }

    /// El texto de la pantalla ahora mismo.
    pub fn screen(&self) -> String {
        self.screen.screen().contents()
    }

    /// Procesa un bloque recibido y contesta lo que la terminal deba contestar.
    fn process(&mut self, block: &[u8], arrival: Instant) -> anyhow::Result<()> {
        self.screen.process(block);
        self.last_arrival = arrival;
        if block.windows(CURSOR_QUERY.len()).any(|window| window == CURSOR_QUERY) {
            let (row, col) = self.screen.screen().cursor_position();
            let answer = format!("\x1b[{};{}R", row + 1, col + 1);
            self.writer.write_all(answer.as_bytes())?;
            self.writer.flush()?;
        }
        Ok(())
    }

    /// Espera hasta que `ready(pantalla)` se cumpla y devuelve el instante en
    /// que llegó el bloque que lo hizo cumplirse.
    pub fn wait_until(
        &mut self,
        what: &str,
        limit: Duration,
        ready: impl Fn(&str) -> bool,
    ) -> anyhow::Result<Instant> {
        if ready(&self.screen()) {
            return Ok(self.last_arrival);
        }
        let deadline = Instant::now() + limit;
        loop {
            let left = deadline.saturating_duration_since(Instant::now());
            match self.arrivals.recv_timeout(left) {
                Ok((block, arrival)) => {
                    self.process(&block, arrival)?;
                    if ready(&self.screen()) {
                        return Ok(arrival);
                    }
                }
                Err(RecvTimeoutError::Timeout) => bail!(
                    "no apareció {what} en {} ms; en pantalla:\n{}",
                    limit.as_millis(),
                    self.screen()
                ),
                Err(RecvTimeoutError::Disconnected) => bail!(
                    "el proceso cerró la terminal esperando {what}; en pantalla:\n{}",
                    self.screen()
                ),
            }
        }
    }

    /// Espera a que aparezca `text` en la pantalla.
    pub fn wait_for_text(&mut self, text: &str, limit: Duration) -> anyhow::Result<Instant> {
        self.wait_until(&format!("{text:?}"), limit, |screen| screen.contains(text))
    }

    /// Espera a que la terminal pase `quiet` sin recibir nada (con tope).
    pub fn wait_quiet(&mut self, quiet: Duration, limit: Duration) -> anyhow::Result<()> {
        let deadline = Instant::now() + limit;
        loop {
            if Instant::now() >= deadline {
                bail!("la pantalla no se quedó quieta en {} ms", limit.as_millis());
            }
            match self.arrivals.recv_timeout(quiet) {
                Ok((block, arrival)) => self.process(&block, arrival)?,
                Err(RecvTimeoutError::Timeout) => return Ok(()),
                Err(RecvTimeoutError::Disconnected) => bail!("el proceso cerró la terminal"),
            }
        }
    }

    /// Escribe `bytes` como si se tecleara y devuelve el instante justo
    /// después de entregarlos a la terminal.
    pub fn write(&mut self, bytes: &[u8]) -> anyhow::Result<Instant> {
        self.writer.write_all(bytes).context("no pude escribir en la terminal")?;
        self.writer.flush().context("no pude escribir en la terminal")?;
        Ok(Instant::now())
    }
}

impl Drop for Terminal {
    fn drop(&mut self) {
        let _ = self.child.kill();
        let _ = self.child.wait();
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Un programa que escribe algo, espera una línea y la repite.
    fn echo() -> (std::path::PathBuf, Vec<OsString>) {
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
    fn sees_the_screen_and_types() {
        let dir = tempfile::tempdir().expect("temporal");
        let (program, args) = echo();
        let mut terminal = Terminal::open(&program, &args, dir.path(), &[]).expect("abre");
        let ready = terminal.wait_for_text("listo-eco", Duration::from_secs(20)).expect("listo");
        assert!(ready >= terminal.started);
        let typed = terminal.write(b"abc\r").expect("teclea");
        let seen = terminal.wait_for_text("vi-abc", Duration::from_secs(20)).expect("eco");
        assert!(seen >= typed);
        assert!(terminal.pid().is_some());
    }

    #[test]
    fn the_limit_fails_with_the_screen() {
        let dir = tempfile::tempdir().expect("temporal");
        let (program, args) = echo();
        let mut terminal = Terminal::open(&program, &args, dir.path(), &[]).expect("abre");
        terminal.wait_for_text("listo-eco", Duration::from_secs(20)).expect("listo");
        let error =
            terminal.wait_for_text("nunca-sale", Duration::from_millis(300)).expect_err("no sale");
        assert!(error.to_string().contains("listo-eco"), "{error}");
    }
}
