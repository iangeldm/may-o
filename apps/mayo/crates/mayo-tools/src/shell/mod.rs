//! La consola: correr un comando y esperar su resultado (`sh_run`), o
//! dejarlo en segundo plano (`sh_start`), leer lo que va escribiendo
//! (`sh_output`) y detenerlo (`sh_kill`).
//!
//! En Windows la consola es PowerShell (o `cmd` si se pide); en Linux y
//! macOS, bash. El riesgo de cada comando lo decide `mayo-permissions`.

mod background;
mod process;
mod run;

pub use background::{KillProcess, ProcessManager, ProcessOutput, StartProcess};
pub use process::{Shell, child_env};
pub use run::RunCommand;

use crate::Registry;

pub(crate) fn register(registry: &mut Registry) {
    registry.register(RunCommand);
    registry.register(StartProcess);
    registry.register(ProcessOutput);
    registry.register(KillProcess);
}

/// El texto de la propiedad `shell` de los esquemas.
pub(crate) const SHELL_HELP: &str = "Consola que interpreta el comando: `powershell` (por \
    defecto) o `cmd` en Windows; `bash` en Linux y macOS. Omítela salvo que necesites `cmd`.";

pub(crate) fn shell_names() -> Vec<&'static str> {
    if cfg!(windows) { vec!["powershell", "cmd"] } else { vec!["bash"] }
}
