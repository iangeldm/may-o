use std::sync::Arc;
use std::time::Duration;

use serde::Deserialize;
use serde_json::{Value, json};

use super::process::{
    Capture, Shell, child_env, drain, kill_tree, parent_env, prepare, pump_both, spawn,
};
use super::{SHELL_HELP, shell_names};
use crate::fs::object;
use crate::spill::SpillMarks;
use crate::text::{MAX_OUTPUT_CHARS, count};
use crate::{Plan, Provenance, ToolContext, ToolError, ToolIo, ToolOutput, TypedTool};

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
        let env = child_env(&parent_env(), &context.pass_env);
        let mut child = spawn(prepared.shell, &input.command, &prepared.cwd.path, &env)?;
        let capture = Arc::new(Capture::default());
        let pumps = pump_both(&mut child, &capture, io.output.as_ref(), &context.secrets);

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
        let hidden = capture.hidden();
        let lines = text.lines().count();
        let mut out = String::new();
        if dropped > 0 {
            out.push_str(&format!("… [{dropped} bytes del principio descartados] …\n"));
        }
        // Lo que va al spill ya está oculto; si se ocultó algo, el archivo
        // guarda la marca de sensible.
        let sensitive = hidden.hits > 0 || prepared.reads_secrets;
        let provenance = match &prepared.network {
            Some(source) => Provenance::External { source: source.clone() },
            None => Provenance::Local,
        };
        let marks = SpillMarks { sensitive, provenance };
        out.push_str(&context.spill.fit_marked(text.trim_end(), MAX_OUTPUT_CHARS, &marks));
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
        // Se ocultó un secreto: el programa pudo imprimir además una
        // transformación que no se reconoce (`docs/SEGURIDAD.md` §1.7).
        let summary = match hidden.note() {
            Some(note) => format!("{summary} · {note}"),
            None => summary,
        };
        let output = ToolOutput { is_error, ..ToolOutput::json(Value::String(out), summary) };
        let output = match prepared.network {
            Some(source) => output.external(source),
            None => output,
        };
        Ok(if sensitive { output.sensitive() } else { output })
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

    /// §1.1: la salida de un comando de red es externa (lo corre de verdad).
    #[tokio::test]
    async fn la_salida_de_un_comando_de_red_es_externa() {
        let sandbox = Sandbox::new();
        let command = if cfg!(windows) { "curl.exe --version" } else { "curl --version" };
        let output = sandbox.run(&RunCommand, json!({ "command": command })).await.expect("corre");
        assert!(!output.is_error, "{:?}", output.content);
        match &output.provenance {
            Provenance::External { source } => {
                assert!(source.starts_with("comando de red: curl"), "{source}")
            }
            Provenance::Local => panic!("curl debería ser externo"),
        }
        let local =
            sandbox.run(&RunCommand, json!({ "command": "echo curl" })).await.expect("corre");
        assert_eq!(local.provenance, Provenance::Local);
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

    /// Las consolas de este sistema.
    fn shells() -> &'static [&'static str] {
        if cfg!(windows) { &["powershell", "cmd"] } else { &["bash"] }
    }

    /// Un comando que imprime una variable entre corchetes.
    fn print_var(shell: &str, name: &str) -> String {
        match shell {
            "powershell" => format!("Write-Output \"[$env:{name}]\""),
            "cmd" => format!("echo [%{name}%]"),
            _ => format!("echo \"[${name}]\""),
        }
    }

    /// A24: un hijo de `sh_run` no ve las variables de `mayo` fuera de la
    /// base y `pass_env` (`CARGO_PKG_NAME` la pone `cargo test` en este
    /// proceso); `PATH` sí, y `cargo` y `git` funcionan.
    #[tokio::test]
    async fn a24_el_hijo_no_hereda_el_entorno() {
        let package = std::env::var("CARGO_PKG_NAME").expect("cargo test la define");
        let sandbox = Sandbox::new();
        for shell in shells() {
            let text = sandbox
                .text(
                    &RunCommand,
                    json!({ "command": print_var(shell, "CARGO_PKG_NAME"), "shell": shell }),
                )
                .await;
            assert!(!text.contains(&package), "{shell}: {text}");
            let path = sandbox
                .text(&RunCommand, json!({ "command": print_var(shell, "PATH"), "shell": shell }))
                .await;
            assert!(path.len() > 4, "{shell}: sin PATH: {path}");
            let separator = if *shell == "cmd" { " & " } else { "; " };
            let tools = sandbox
                .run(
                    &RunCommand,
                    json!({ "command": format!("cargo --version{separator}git --version"), "shell": shell }),
                )
                .await
                .expect("corre");
            let text = tools.content.as_str().unwrap_or_default();
            assert!(!tools.is_error, "{shell}: {text}");
            assert!(text.contains("cargo ") && text.contains("git version"), "{shell}: {text}");
        }

        // Con `pass_env` sí (en Windows, sin distinguir mayúsculas).
        let asked = if cfg!(windows) { "cargo_pkg_name" } else { "CARGO_PKG_NAME" };
        let sandbox = Sandbox::new().with_secrets(&[], &[asked]);
        for shell in shells() {
            let text = sandbox
                .text(
                    &RunCommand,
                    json!({ "command": print_var(shell, "CARGO_PKG_NAME"), "shell": shell }),
                )
                .await;
            assert!(text.contains(&format!("[{package}]")), "{shell}: {text}");
        }
    }

    const SECRET: &str = "sk-test-AbCdEf0123456789xyz";
    const MARK: &str = "[secreto oculto: OPENAI_API_KEY]";

    fn with_key() -> Sandbox {
        Sandbox::new().with_secrets(&[("OPENAI_API_KEY", SECRET)], &[])
    }

    fn assert_hidden(label: &str, output: &ToolOutput, marks: usize) {
        let text = output.content.as_str().unwrap_or_default();
        assert_eq!(text.matches(MARK).count(), marks, "{label}: {text}");
        assert!(!text.contains("AbCdEf"), "{label}: se filtró: {text}");
        assert!(output.sensitive, "{label}: debe encender exposed");
        assert!(output.summary.contains("oculto: OPENAI_API_KEY"), "{label}: {}", output.summary);
    }

    /// A30: un valor del `SecretSet` impreso por el hijo llega oculto, también
    /// en la salida en vivo.
    #[tokio::test]
    async fn a30_un_secreto_impreso_llega_oculto() {
        let sandbox = with_key();
        for shell in shells() {
            let (sender, mut receiver) = mpsc::channel(64);
            let io = ToolIo { output: Some(sender), ..ToolIo::default() };
            let input = json!({ "command": format!("echo {SECRET}"), "shell": shell });
            let output = Tool::run(&RunCommand, input, &sandbox.context, io).await.expect("corre");
            assert_hidden(shell, &output, 1);
            let mut live = String::new();
            while let Ok(chunk) = receiver.try_recv() {
                live.push_str(&chunk);
            }
            assert!(live.contains(MARK) && !live.contains("AbCdEf"), "{shell} en vivo: {live}");
        }
        // Sin secretos que ocultar, nada cambia.
        let plain =
            Sandbox::new().text(&RunCommand, json!({ "command": format!("echo {SECRET}") })).await;
        assert_eq!(plain, SECRET);
    }

    /// A30: partido entre dos escrituras y entre stdout y stderr.
    #[tokio::test]
    async fn a30_partido_entre_escrituras_y_tuberias() {
        let sandbox = with_key();
        let (a, b) = SECRET.split_at(14);
        for shell in shells() {
            let split = match *shell {
                "powershell" => format!(
                    "[Console]::Out.Write('{a}'); [Console]::Out.Flush(); Start-Sleep -Milliseconds 400; [Console]::Out.Write('{b}')"
                ),
                "cmd" => format!(
                    "<nul set /p =\"{a}\" & ping -n 2 127.0.0.1 >nul & <nul set /p =\"{b}\""
                ),
                _ => format!("printf '{a}'; sleep 0.4; printf '{b}'"),
            };
            let output = sandbox
                .run(&RunCommand, json!({ "command": split, "shell": shell }))
                .await
                .expect("corre");
            assert_hidden(&format!("{shell} partido"), &output, 1);

            let mixed = match *shell {
                "powershell" => format!(
                    "[Console]::Out.Write('{a}'); [Console]::Out.Flush(); [Console]::Error.WriteLine('{SECRET}'); [Console]::Error.Flush(); Start-Sleep -Milliseconds 300; [Console]::Out.WriteLine('{b}')"
                ),
                "cmd" => format!("<nul set /p =\"{a}\" & echo {SECRET} 1>&2 & echo {b}"),
                _ => format!("printf '{a}'; echo '{SECRET}' >&2; sleep 0.3; echo '{b}'"),
            };
            let output = sandbox
                .run(&RunCommand, json!({ "command": mixed, "shell": shell }))
                .await
                .expect("corre");
            assert_hidden(&format!("{shell} intercalado"), &output, 2);
        }
    }

    /// A30: formas codificadas que imprime el propio hijo.
    #[tokio::test]
    async fn a30_formas_codificadas_por_el_hijo() {
        let sandbox = with_key();
        let commands: Vec<(&str, String)> = if cfg!(windows) {
            vec![
                (
                    "base64",
                    format!(
                        "[Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes('{SECRET}'))"
                    ),
                ),
                (
                    "hex",
                    format!(
                        "([Text.Encoding]::UTF8.GetBytes('{SECRET}') | ForEach-Object {{ $_.ToString('x2') }}) -join ''"
                    ),
                ),
                (
                    "url",
                    format!(
                        "([Text.Encoding]::UTF8.GetBytes('{SECRET}') | ForEach-Object {{ '%' + $_.ToString('X2') }}) -join ''"
                    ),
                ),
                (
                    "utf-16le",
                    format!(
                        "$b = [Text.Encoding]::Unicode.GetBytes('{SECRET}'); $o = [Console]::OpenStandardOutput(); $o.Write($b, 0, $b.Length); $o.Flush()"
                    ),
                ),
            ]
        } else {
            vec![
                ("base64", format!("printf '%s' '{SECRET}' | base64")),
                ("hex", format!("printf '%s' '{SECRET}' | od -An -tx1 | tr -d ' \\n'")),
                ("utf-16le", format!("printf '%s' '{SECRET}' | iconv -f UTF-8 -t UTF-16LE")),
            ]
        };
        for (label, command) in commands {
            let output =
                sandbox.run(&RunCommand, json!({ "command": command })).await.expect("corre");
            let text = output.content.as_str().unwrap_or_default();
            assert!(text.contains(MARK), "{label}: {text:?}");
            assert!(output.sensitive, "{label}");
        }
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
