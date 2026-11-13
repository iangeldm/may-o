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
pub struct Corrida {
    pub duracion: Duration,
    pub estado: ExitStatus,
    pub stdout: String,
    pub stderr: String,
}

/// Lanza `comando` (stdin vacío, stdout y stderr capturados), espera a que
/// salga y mide el tiempo de reloj. Falla si pasa de `tope`.
pub fn cronometrar(comando: &mut Command, tope: Duration) -> anyhow::Result<Corrida> {
    comando.stdin(Stdio::null()).stdout(Stdio::piped()).stderr(Stdio::piped());
    let inicio = Instant::now();
    let mut hijo = comando.spawn().with_context(|| format!("no pude lanzar {comando:?}"))?;
    let pid = hijo.id();
    let stdout = leer_aparte(hijo.stdout.take());
    let stderr = leer_aparte(hijo.stderr.take());

    // `wait` bloquea: se espera en otro hilo, que anota el instante exacto.
    let (avisar, aviso) = mpsc::channel();
    std::thread::spawn(move || {
        let estado = hijo.wait();
        let _ = avisar.send((estado, Instant::now()));
    });
    let (estado, fin) = match aviso.recv_timeout(tope) {
        Ok((estado, fin)) => (estado.context("no pude esperar al proceso")?, fin),
        Err(_) => {
            matar_arbol(pid);
            bail!("el proceso no terminó en {} s (se mató)", tope.as_secs());
        }
    };
    Ok(Corrida {
        duracion: fin - inicio,
        estado,
        stdout: stdout.join().unwrap_or_default(),
        stderr: stderr.join().unwrap_or_default(),
    })
}

fn leer_aparte<R: Read + Send + 'static>(fuente: Option<R>) -> std::thread::JoinHandle<String> {
    std::thread::spawn(move || {
        let mut texto = Vec::new();
        if let Some(mut fuente) = fuente {
            let _ = fuente.read_to_end(&mut texto);
        }
        String::from_utf8_lossy(&texto).into_owned()
    })
}

/// Mata un proceso y sus hijos por su pid (el `Child` ya no es nuestro).
pub fn matar_arbol(pid: u32) {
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

    fn comando_que_dura(segundos: u32) -> Command {
        if cfg!(windows) {
            let mut c = Command::new("powershell");
            c.args(["-NoProfile", "-Command", &format!("Start-Sleep -Seconds {segundos}")]);
            c
        } else {
            let mut c = Command::new("sleep");
            c.arg(segundos.to_string());
            c
        }
    }

    #[test]
    fn mide_y_captura_la_salida() {
        let mut comando = if cfg!(windows) {
            let mut c = Command::new("cmd");
            c.args(["/C", "echo hola"]);
            c
        } else {
            let mut c = Command::new("sh");
            c.args(["-c", "echo hola"]);
            c
        };
        let corrida = cronometrar(&mut comando, Duration::from_secs(30)).expect("corre");
        assert!(corrida.estado.success());
        assert!(corrida.stdout.contains("hola"));
        assert!(corrida.duracion > Duration::ZERO);
    }

    #[test]
    fn pasarse_del_tope_falla() {
        let inicio = Instant::now();
        let error = cronometrar(&mut comando_que_dura(30), Duration::from_secs(1))
            .expect_err("se pasa del tope");
        assert!(error.to_string().contains("no terminó"), "{error}");
        assert!(inicio.elapsed() < Duration::from_secs(20));
    }
}
