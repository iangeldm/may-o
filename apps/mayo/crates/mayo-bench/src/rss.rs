//! La memoria residente de un proceso por su pid, sin `unsafe`: lo que el
//! sistema ya cuenta (`/proc` en Linux, `ps` en macOS, `Get-Process` en
//! Windows, donde se lee el *working set*, el equivalente del RSS).

use anyhow::{Context as _, bail};

/// Bytes residentes del proceso `pid` ahora mismo.
pub fn rss(pid: u32) -> anyhow::Result<u64> {
    if cfg!(target_os = "linux") {
        let estado = std::fs::read_to_string(format!("/proc/{pid}/status"))
            .with_context(|| format!("no pude leer /proc/{pid}/status"))?;
        let linea = estado
            .lines()
            .find(|linea| linea.starts_with("VmRSS:"))
            .context("/proc/<pid>/status sin VmRSS")?;
        Ok(kib(linea.trim_start_matches("VmRSS:"))? * 1024)
    } else if cfg!(windows) {
        let salida = std::process::Command::new("powershell")
            .args(["-NoProfile", "-NonInteractive", "-Command"])
            .arg(format!("(Get-Process -Id {pid}).WorkingSet64"))
            .output()
            .context("no pude lanzar powershell")?;
        let texto = String::from_utf8_lossy(&salida.stdout);
        texto
            .trim()
            .parse()
            .with_context(|| format!("Get-Process no dio un número para el pid {pid}: {texto:?}"))
    } else {
        let salida = std::process::Command::new("ps")
            .args(["-o", "rss=", "-p", &pid.to_string()])
            .output()
            .context("no pude lanzar ps")?;
        Ok(kib(&String::from_utf8_lossy(&salida.stdout))? * 1024)
    }
}

/// `"  12345 kB"` → 12345.
fn kib(texto: &str) -> anyhow::Result<u64> {
    let numero = texto.split_whitespace().next().unwrap_or_default();
    match numero.parse() {
        Ok(valor) => Ok(valor),
        Err(_) => bail!("no es un número de KiB: {texto:?}"),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn lee_kib() {
        assert_eq!(kib("   12345 kB").expect("número"), 12345);
        assert!(kib("nada").is_err());
    }

    #[test]
    fn mide_este_mismo_proceso() {
        let bytes = rss(std::process::id()).expect("rss");
        // Un proceso de tests ocupa más de 1 MiB y menos de 4 GiB.
        assert!(bytes > 1 << 20 && bytes < 4 << 30, "{bytes}");
    }
}
