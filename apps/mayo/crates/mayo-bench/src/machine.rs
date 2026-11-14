//! Con qué se midió: procesador, memoria, sistema, commit y versiones. Va
//! en la cabecera del panel. No incluye el nombre del equipo ni de la
//! persona: `PERFORMANCE.md` se publica con el repo.

use std::path::Path;
use std::process::Command;

/// La descripción de la máquina y del software medidos.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Machine {
    pub cpu: String,
    pub memory: String,
    pub system: String,
    pub commit: String,
    pub mayo_version: String,
    pub cli_version: String,
    pub node_version: String,
}

/// La primera línea no vacía de la salida de un comando, o «desconocido».
fn first_line(program: &str, args: &[&str]) -> String {
    Command::new(program)
        .args(args)
        .output()
        .ok()
        .filter(|output| output.status.success())
        .and_then(|output| {
            String::from_utf8_lossy(&output.stdout)
                .lines()
                .map(str::trim)
                .find(|line| !line.is_empty())
                .map(str::to_owned)
        })
        .unwrap_or_else(|| "desconocido".into())
}

fn powershell(expression: &str) -> String {
    first_line("powershell", &["-NoProfile", "-NonInteractive", "-Command", expression])
}

/// `"MemTotal:  16314272 kB"` → bytes.
fn meminfo_bytes(text: &str) -> Option<u64> {
    let line = text.lines().find(|line| line.starts_with("MemTotal:"))?;
    let kib: u64 = line.split_whitespace().nth(1)?.parse().ok()?;
    Some(kib * 1024)
}

pub fn gib(bytes: u64) -> String {
    format!("{:.1} GiB", bytes as f64 / f64::from(1u32 << 30))
}

fn cpu() -> String {
    if cfg!(windows) {
        powershell("(Get-CimInstance Win32_Processor | Select-Object -First 1).Name")
    } else if cfg!(target_os = "macos") {
        first_line("sysctl", &["-n", "machdep.cpu.brand_string"])
    } else {
        std::fs::read_to_string("/proc/cpuinfo")
            .ok()
            .and_then(|text| {
                text.lines()
                    .find(|line| line.starts_with("model name"))
                    .and_then(|line| line.split_once(':'))
                    .map(|(_, name)| name.trim().to_owned())
            })
            .unwrap_or_else(|| "desconocido".into())
    }
}

fn memory() -> String {
    let bytes = if cfg!(windows) {
        powershell("(Get-CimInstance Win32_ComputerSystem).TotalPhysicalMemory").parse().ok()
    } else if cfg!(target_os = "macos") {
        first_line("sysctl", &["-n", "hw.memsize"]).parse().ok()
    } else {
        std::fs::read_to_string("/proc/meminfo").ok().as_deref().and_then(meminfo_bytes)
    };
    bytes.map_or_else(|| "desconocida".into(), gib)
}

fn system() -> String {
    let version = if cfg!(windows) {
        powershell(
            "(Get-CimInstance Win32_OperatingSystem).Caption + ' ' + (Get-CimInstance Win32_OperatingSystem).Version",
        )
    } else if cfg!(target_os = "macos") {
        format!("macOS {}", first_line("sw_vers", &["-productVersion"]))
    } else {
        std::fs::read_to_string("/etc/os-release")
            .ok()
            .and_then(|text| {
                text.lines()
                    .find_map(|line| line.strip_prefix("PRETTY_NAME="))
                    .map(|name| name.trim_matches('"').to_owned())
            })
            .unwrap_or_else(|| "Linux".into())
    };
    format!("{version} ({})", std::env::consts::ARCH)
}

/// Lo describe todo. `mayo` es el binario de Rust medido, `cli_dir` la
/// carpeta de `apps/cli` y `node` el ejecutable de Node usado.
pub fn describe(mayo: &Path, cli_dir: &Path, node: &Path) -> Machine {
    let cli_version = std::fs::read_to_string(cli_dir.join("package.json"))
        .ok()
        .and_then(|text| serde_json::from_str::<serde_json::Value>(&text).ok())
        .and_then(|manifest| manifest["version"].as_str().map(str::to_owned))
        .unwrap_or_else(|| "desconocida".into());
    let mayo_version = first_line(&mayo.to_string_lossy(), &["--version"]);
    // Con archivos versionados cambiados, el commit no describe lo medido.
    let dirty = Command::new("git")
        .args(["status", "--porcelain", "--untracked-files=no"])
        .output()
        .is_ok_and(|output| output.status.success() && !output.stdout.trim_ascii().is_empty());
    let mut commit = first_line("git", &["rev-parse", "--short", "HEAD"]);
    if dirty {
        commit.push_str(" (con cambios sin commit)");
    }
    Machine {
        cpu: cpu(),
        memory: memory(),
        system: system(),
        commit,
        mayo_version: mayo_version.trim_start_matches("mayo ").to_owned(),
        cli_version,
        node_version: first_line(&node.to_string_lossy(), &["--version"]),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_meminfo() {
        assert_eq!(meminfo_bytes("MemTotal:       2048 kB\nMemFree: 1 kB\n"), Some(2048 * 1024));
        assert_eq!(meminfo_bytes("nada"), None);
    }

    #[test]
    fn formats_gib() {
        assert_eq!(gib(16 * (1 << 30)), "16.0 GiB");
    }

    #[test]
    fn a_missing_program_is_unknown() {
        assert_eq!(first_line("programa-que-no-existe-mayo-bench", &[]), "desconocido");
    }
}
