use std::sync::Arc;
use std::time::Duration;

use serde::Deserialize;
use serde_json::{Value, json};

use super::process::{Capture, Shell, drain, kill_tree, prepare, pump_both, spawn};
use super::{SHELL_HELP, shell_names};
use crate::fs::object;
use crate::text::{MAX_OUTPUT_CHARS, count, truncate_middle};
use crate::{Plan, ToolContext, ToolError, ToolIo, ToolOutput, TypedTool};

const DEFAULT_TIMEOUT_MS: u64 = 120_000;
const MAX_TIMEOUT_MS: u64 = 600_000;

#[derive(Debug, Clone, Copy)]
pub struct RunCommand;

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct RunInput {
    command: String,
    cwd: Option<String>,
    timeout_ms: Option<u64>,
    shell: Option<Shell>,
}

impl TypedTool for RunCommand {
    const NAME: &'static str = "sh_run";
    const DESCRIPTION: &'static str = "Ejecuta un comando en la consola y espera a que termine. \
        Devuelve lo que escribió (stdout y stderr juntos) y su código de salida. No hay entrada: \
        un comando que pregunte algo fallará. Tiene un tiempo límite (2 minutos por defecto); \
        para servidores u otros procesos que no terminan usa sh_start. Para leer, buscar o \
        editar archivos usa las herramientas fs_*, no comandos.";
    type Input = RunInput;

    fn schema() -> Value {
        object(
            json!({
                "command": { "type": "string", "description": "El comando, tal como lo escribirías en la consola." },
                "cwd": { "type": "string", "description": "Carpeta donde correrlo. Sin ella, la carpeta de trabajo." },
                "timeout_ms": { "type": "integer", "minimum": 1000, "maximum": MAX_TIMEOUT_MS, "description": "Tiempo límite en milisegundos (120000 por defecto, 600000 como máximo)." },
                "shell": { "type": "string", "enum": shell_names(), "description": SHELL_HELP },
            }),
            &["command"],
        )
    }

    fn plan(&self, input: &RunInput, context: &ToolContext) -> Result<Plan, ToolError> {
        Ok(prepare(&input.command, input.cwd.as_deref(), input.shell, false, context)?.plan)
    }

    async fn run(
        &self,
        input: RunInput,
        context: &ToolContext,
        io: ToolIo,
    ) -> Result<ToolOutput, ToolError> {
        let prepared = prepare(&input.command, input.cwd.as_deref(), input.shell, false, context)?;
        let timeout = Duration::from_millis(
            input.timeout_ms.unwrap_or(DEFAULT_TIMEOUT_MS).clamp(1000, MAX_TIMEOUT_MS),
        );
        let mut child = spawn(prepared.shell, &input.command, &prepared.cwd.path)?;
        let capture = Arc::new(Capture::default());
        let pumps = pump_both(&mut child, &capture, io.output.as_ref());

        enum End {
            Exit(Option<i32>),
            Timeout,
            Cancelled,
        }
        let end = tokio::select! {
            status = child.wait() => match status {
                Ok(status) => End::Exit(status.code()),
                Err(error) => {
                    return Err(ToolError::failed(format!("Perdí el proceso: {error}.")));
                }
            },
            () = tokio::time::sleep(timeout) => End::Timeout,
            () = io.cancel.cancelled() => End::Cancelled,
        };
        if !matches!(end, End::Exit(_)) {
            kill_tree(&mut child).await;
        }
        drain(pumps).await;
        if matches!(end, End::Cancelled) {
            return Err(ToolError::Cancelled);
        }

        let (text, dropped) = capture.snapshot();
        let lines = text.lines().count();
        let mut out = String::new();
        if dropped > 0 {
            out.push_str(&format!("… [{dropped} bytes del principio descartados] …\n"));
        }
        out.push_str(truncate_middle(text.trim_end(), MAX_OUTPUT_CHARS).as_str());
        let (note, summary, is_error) = match end {
            End::Exit(Some(0)) => {
                let summary = if lines == 0 {
                    "sin salida".to_owned()
                } else {
                    count(lines, "línea", "líneas")
                };
                (String::new(), summary, false)
            }
            End::Exit(Some(code)) => {
                (format!("[código de salida: {code}]"), format!("código {code}"), true)
            }
            End::Exit(None) => {
                ("[el proceso terminó por una señal]".to_owned(), "terminado".to_owned(), true)
            }
            End::Timeout => (
                format!(
                    "[tiempo agotado tras {} s: el proceso se detuvo. Si necesita más, sube \
                     timeout_ms o usa sh_start]",
                    timeout.as_secs()
                ),
                "tiempo agotado".to_owned(),
                true,
            ),
            End::Cancelled => unreachable!("ya se devolvió"),
        };
        if out.is_empty() && note.is_empty() {
            out.push_str("(sin salida)");
        }
        if !note.is_empty() {
            if !out.is_empty() {
                out.push('\n');
            }
            out.push_str(&note);
        }
        Ok(ToolOutput { content: Value::String(out), summary, is_error })
    }
}

#[cfg(test)]
mod tests {
    use mayo_permissions::command::CommandRisk;
    use mayo_permissions::gate::Action;
    use serde_json::json;
    use tokio::sync::mpsc;

    use super::*;
    use crate::Tool;
    use crate::fs::testing::Sandbox;

    fn risk(plan: &Plan) -> CommandRisk {
        match &plan.action {
            Some(Action::Command { risk, .. }) => *risk,
            other => panic!("no es un comando: {other:?}"),
        }
    }

    #[tokio::test]
    async fn corre_y_devuelve_salida_y_codigo() {
        let sandbox = Sandbox::new();
        let output = sandbox.run(&RunCommand, json!({ "command": "echo hola" })).await;
        let output = output.expect("corre");
        assert_eq!(output.content, json!("hola"));
        assert_eq!(output.summary, "1 línea");
        assert!(!output.is_error);

        let failed = sandbox.run(&RunCommand, json!({ "command": "exit 3" })).await.expect("corre");
        assert!(failed.is_error);
        assert_eq!(failed.summary, "código 3");
        assert_eq!(failed.content, json!("[código de salida: 3]"));
    }

    #[tokio::test]
    async fn junta_stderr_y_respeta_la_carpeta() {
        let sandbox = Sandbox::new();
        sandbox.write("sub/aqui.txt", "x");
        let command = if cfg!(windows) {
            "[Console]::Error.WriteLine('por stderr'); Get-ChildItem -Name"
        } else {
            "echo 'por stderr' >&2; ls"
        };
        let output = sandbox.text(&RunCommand, json!({ "command": command, "cwd": "sub" })).await;
        assert!(output.contains("por stderr"), "{output}");
        assert!(output.contains("aqui.txt"), "{output}");
        assert!(!output.contains('\r'), "sin finales de línea de Windows: {output:?}");

        let missing = sandbox.run(&RunCommand, json!({ "command": "echo x", "cwd": "nada" })).await;
        assert!(missing.expect_err("falla").to_string().contains("no existe"));
    }

    #[tokio::test]
    async fn la_salida_llega_en_vivo_y_en_utf8() {
        let sandbox = Sandbox::new();
        let (sender, mut receiver) = mpsc::channel(16);
        let io = ToolIo { output: Some(sender), ..ToolIo::default() };
        let output =
            Tool::run(&RunCommand, json!({ "command": "echo 'añó €'" }), &sandbox.context, io)
                .await
                .expect("corre");
        assert_eq!(output.content, json!("añó €"));
        let mut live = String::new();
        while let Ok(chunk) = receiver.try_recv() {
            live.push_str(&chunk);
        }
        assert_eq!(live.trim_end(), "añó €");
    }

    #[tokio::test]
    async fn el_tiempo_limite_mata_el_proceso() {
        let sandbox = Sandbox::new();
        let command =
            if cfg!(windows) { "echo antes; Start-Sleep 30" } else { "echo antes; sleep 30" };
        let started = std::time::Instant::now();
        let output = sandbox
            .run(&RunCommand, json!({ "command": command, "timeout_ms": 5000 }))
            .await
            .expect("corre");
        assert!(started.elapsed() < Duration::from_secs(15));
        assert!(output.is_error);
        assert_eq!(output.summary, "tiempo agotado");
        let text = output.content.as_str().expect("texto");
        assert!(text.starts_with("antes"), "{text}");
        assert!(text.contains("tiempo agotado"), "{text}");
    }

    #[tokio::test]
    async fn cancelar_suelta_enseguida() {
        let sandbox = Sandbox::new();
        let command = if cfg!(windows) { "Start-Sleep 30" } else { "sleep 30" };
        let io = ToolIo::default();
        let cancel = io.cancel.clone();
        tokio::spawn(async move {
            tokio::time::sleep(Duration::from_millis(700)).await;
            cancel.cancel();
        });
        let started = std::time::Instant::now();
        let result = Tool::run(&RunCommand, json!({ "command": command }), &sandbox.context, io);
        assert_eq!(result.await, Err(ToolError::Cancelled));
        assert!(started.elapsed() < Duration::from_secs(15));
    }

    #[cfg(windows)]
    #[tokio::test]
    async fn cmd_corre_y_nunca_cuenta_como_solo_lectura() {
        let sandbox = Sandbox::new();
        let input = json!({ "command": "echo %OS% & echo \"a b\"", "shell": "cmd" });
        let plan = Tool::plan(&RunCommand, &input, &sandbox.context).expect("plan");
        assert_eq!(risk(&plan), CommandRisk::Normal);
        assert!(plan.subject.starts_with("cmd /c "));
        assert!(plan.remember.is_empty());
        let output = sandbox.text(&RunCommand, input).await;
        assert!(output.contains("Windows_NT"), "{output}");
        assert!(output.contains("\"a b\""), "{output}");

        let dangerous = json!({ "command": "echo a & del /q x.txt", "shell": "cmd" });
        let plan = Tool::plan(&RunCommand, &dangerous, &sandbox.context).expect("plan");
        assert_eq!(risk(&plan), CommandRisk::Dangerous);
    }

    #[test]
    fn el_plan_clasifica_el_riesgo_y_que_recordar() {
        let sandbox = Sandbox::new();
        let plan = |command: &str| {
            Tool::plan(&RunCommand, &json!({ "command": command }), &sandbox.context).expect("plan")
        };
        let status = plan("git status --short");
        assert_eq!(risk(&status), CommandRisk::ReadOnly);
        assert_eq!(status.summary, "$ git status --short");
        assert_eq!(status.remember, vec!["git status *", "git status"]);

        let install = plan("npm install");
        assert_eq!(risk(&install), CommandRisk::Normal);
        assert!(install.can_remember());

        let delete = plan(if cfg!(windows) { "Remove-Item x -Recurse" } else { "rm -rf x" });
        assert_eq!(risk(&delete), CommandRisk::Dangerous);
        assert!(!delete.can_remember(), "lo peligroso pregunta cada vez");

        assert!(plan("git add . ; git commit -m x").remember.is_empty());

        for invalid in [
            json!({ "command": "  " }),
            json!({ "command": "ls", "shell": "fish" }),
            json!({ "command": "ls", "shell": if cfg!(windows) { "bash" } else { "cmd" } }),
            json!({ "comando": "ls" }),
        ] {
            assert!(
                matches!(
                    Tool::plan(&RunCommand, &invalid, &sandbox.context),
                    Err(ToolError::InvalidInput(_))
                ),
                "{invalid}"
            );
        }
    }
}
