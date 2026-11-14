//! La memoria residente de un proceso por su pid, sin `unsafe`: lo que el
//! sistema ya cuenta (`/proc` en Linux, `ps` en macOS, `Get-Process` en
//! Windows, donde se lee el *working set*, el equivalente del RSS).

use anyhow::{Context as _, bail};

/// Bytes residentes del proceso `pid` ahora mismo.
pub fn rss(pid: u32) -> anyhow::Result<u64> {
    if cfg!(target_os = "linux") {
        let status = std::fs::read_to_string(format!("/proc/{pid}/status"))
            .with_context(|| format!("no pude leer /proc/{pid}/status"))?;
        let line = status
            .lines()
            .find(|line| line.starts_with("VmRSS:"))
            .context("/proc/<pid>/status sin VmRSS")?;
        Ok(kib(line.trim_start_matches("VmRSS:"))? * 1024)
    } else if cfg!(windows) {
        let output = std::process::Command::new("powershell")
            .args(["-NoProfile", "-NonInteractive", "-Command"])
            .arg(format!("(Get-Process -Id {pid}).WorkingSet64"))
            .output()
            .context("no pude lanzar powershell")?;
        let text = String::from_utf8_lossy(&output.stdout);
        text.trim()
            .parse()
            .with_context(|| format!("Get-Process no dio un número para el pid {pid}: {text:?}"))
    } else {
        let output = std::process::Command::new("ps")
            .args(["-o", "rss=", "-p", &pid.to_string()])
            .output()
            .context("no pude lanzar ps")?;
        Ok(kib(&String::from_utf8_lossy(&output.stdout))? * 1024)
    }
}

/// `"  12345 kB"` → 12345.
fn kib(text: &str) -> anyhow::Result<u64> {
    let number = text.split_whitespace().next().unwrap_or_default();
    match number.parse() {
        Ok(value) => Ok(value),
        Err(_) => bail!("no es un número de KiB: {text:?}"),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_kib() {
        assert_eq!(kib("   12345 kB").expect("número"), 12345);
        assert!(kib("nada").is_err());
    }

    #[test]
    fn measures_this_process() {
        let bytes = rss(std::process::id()).expect("rss");
        // Un proceso de tests ocupa más de 1 MiB y menos de 4 GiB.
        assert!(bytes > 1 << 20 && bytes < 4 << 30, "{bytes}");
    }
}
