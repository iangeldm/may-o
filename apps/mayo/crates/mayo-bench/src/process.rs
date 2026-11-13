//! Correr un proceso completo y cronometrarlo: desde lanzarlo hasta que
//! sale, con un tope de tiempo. Si se pasa del tope, se mata el árbol entero
//! y la corrida falla (nunca se cuenta como valor).

use std::io::Read;
use std::process::{Command, ExitStatus, Stdio};
use std::sync::mpsc;
use std::time::{Duration, Instant};

use anyhow::{Context as _, bail};

/// Lo que dejó una corrida.
#[derive(Debug)]
pub struct Outcome {
    pub duration: Duration,
    pub status: ExitStatus,
    pub stdout: String,
    pub stderr: String,
}

/// Lanza `command` (stdin vacío, stdout y stderr capturados), espera a que
/// salga y mide el tiempo de reloj. Falla si pasa de `limit`.
pub fn time_process(command: &mut Command, limit: Duration) -> anyhow::Result<Outcome> {
    command.stdin(Stdio::null()).stdout(Stdio::piped()).stderr(Stdio::piped());
    let started = Instant::now();
    let mut child = command.spawn().with_context(|| format!("no pude lanzar {command:?}"))?;
    let pid = child.id();
    let stdout = read_in_background(child.stdout.take());
    let stderr = read_in_background(child.stderr.take());

    // `wait` bloquea: se espera en otro hilo, que anota el instante exacto.
    let (notify, notified) = mpsc::channel();
    std::thread::spawn(move || {
        let status = child.wait();
        let _ = notify.send((status, Instant::now()));
    });
    let (status, ended) = match notified.recv_timeout(limit) {
        Ok((status, ended)) => (status.context("no pude esperar al proceso")?, ended),
        Err(_) => {
            kill_tree(pid);
            // Lo que alcanzó a escribir ayuda a saber dónde se quedó.
            let tail = |text: String| {
                let chars: Vec<char> = text.trim().chars().collect();
                chars[chars.len().saturating_sub(2_000)..].iter().collect::<String>()
            };
            bail!(
                "el proceso no terminó en {} s (se mató)\nstdout: {}\nstderr: {}",
                limit.as_secs(),
                tail(stdout.join().unwrap_or_default()),
                tail(stderr.join().unwrap_or_default())
            );
        }
    };
    Ok(Outcome {
        duration: ended - started,
        status,
        stdout: stdout.join().unwrap_or_default(),
        stderr: stderr.join().unwrap_or_default(),
    })
}

fn read_in_background<R: Read + Send + 'static>(
    source: Option<R>,
) -> std::thread::JoinHandle<String> {
    std::thread::spawn(move || {
        let mut bytes = Vec::new();
        if let Some(mut source) = source {
            let _ = source.read_to_end(&mut bytes);
        }
        String::from_utf8_lossy(&bytes).into_owned()
    })
}

/// Mata un proceso y sus hijos por su pid (el `Child` ya no es nuestro).
pub fn kill_tree(pid: u32) {
    let pid = pid.to_string();
    let _ = if cfg!(windows) {
        Command::new("taskkill").args(["/PID", &pid, "/T", "/F"]).output()
    } else {
        Command::new("kill").args(["-9", &pid]).output()
    };
}

#[cfg(test)]
mod tests {
    use super::*;

    fn sleeping_command(seconds: u32) -> Command {
        if cfg!(windows) {
            let mut c = Command::new("powershell");
            c.args(["-NoProfile", "-Command", &format!("Start-Sleep -Seconds {seconds}")]);
            c
        } else {
            let mut c = Command::new("sleep");
            c.arg(seconds.to_string());
            c
        }
    }

    #[test]
    fn times_and_captures_output() {
        let mut command = if cfg!(windows) {
            let mut c = Command::new("cmd");
            c.args(["/C", "echo hola"]);
            c
        } else {
            let mut c = Command::new("sh");
            c.args(["-c", "echo hola"]);
            c
        };
        let outcome = time_process(&mut command, Duration::from_secs(30)).expect("corre");
        assert!(outcome.status.success());
        assert!(outcome.stdout.contains("hola"));
        assert!(outcome.duration > Duration::ZERO);
    }

    #[test]
    fn going_over_the_limit_fails() {
        let started = Instant::now();
        let error = time_process(&mut sleeping_command(30), Duration::from_secs(1))
            .expect_err("se pasa del tope");
        assert!(error.to_string().contains("no terminó"), "{error}");
        assert!(started.elapsed() < Duration::from_secs(20));
    }
}
