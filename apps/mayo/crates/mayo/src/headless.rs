//! `mayo -p`: una pregunta, la respuesta por stdout y nada más. Lo que no
//! es la respuesta (herramientas, reintentos, errores) va a stderr.
//!
//! No hay nadie para aprobar permisos: lo que preguntaría se niega (y el
//! modelo se entera). Con `--mode auto` corren solos los comandos normales
//! dentro de la carpeta; borrar y lo peligroso se niegan igual.

use std::io::{IsTerminal, Read, Write};
use std::process::ExitCode;

use mayo_protocol::{AgentEvent, Command, FinishReason, ToolStatus};

use crate::context::Context;

pub async fn run(context: &Context, prompt: String, json: bool, continue_last: bool) -> ExitCode {
    let prompt = with_stdin(prompt);
    if prompt.trim().is_empty() {
        eprintln!("mayo: -p necesita un mensaje.");
        return ExitCode::FAILURE;
    }
    let mut engine = match context.spawn_engine(continue_last, false) {
        Ok(engine) => engine,
        Err(error) => {
            eprintln!("mayo: {error:#}");
            return ExitCode::FAILURE;
        }
    };
    if engine.commands.send(Command::Submit { text: prompt }).await.is_err() {
        eprintln!("mayo: el motor no arrancó.");
        return ExitCode::FAILURE;
    }

    let mut stdout = std::io::stdout().lock();
    let mut reason = FinishReason::Failed;
    let mut ends_with_newline = true;
    loop {
        let event = tokio::select! {
            event = engine.events.recv() => event,
            _ = tokio::signal::ctrl_c() => {
                let _ = engine.commands.send(Command::Cancel).await;
                continue;
            }
        };
        let Some(event) = event else { break };
        if json {
            if let Ok(line) = serde_json::to_string(&event) {
                let _ = writeln!(stdout, "{line}");
            }
        } else {
            match &event {
                AgentEvent::TextDelta { text } => {
                    let _ = stdout.write_all(text.as_bytes());
                    let _ = stdout.flush();
                    ends_with_newline = text.ends_with('\n');
                }
                AgentEvent::Retry { attempt, wait_ms, detail } => {
                    eprintln!(
                        "mayo: intento {attempt} falló ({detail}); reintento en {wait_ms} ms"
                    );
                }
                AgentEvent::Error { message } => eprintln!("mayo: {message}"),
                AgentEvent::Notice { text } => eprintln!("mayo: {text}"),
                AgentEvent::Compacted {
                    before_tokens,
                    after_tokens,
                    pruned_results,
                    summarized_messages,
                } => eprintln!(
                    "mayo: contexto compactado: {before_tokens} → {after_tokens} tokens \
                     ({summarized_messages} mensajes resumidos, {pruned_results} resultados \
                     recortados)"
                ),
                AgentEvent::Resumable { detail } => {
                    eprintln!("mayo: {detail} Sigue con `mayo -c -p \"sigue\"`.");
                }
                AgentEvent::ToolCall { summary, .. } => eprintln!("mayo: ⏺ {summary}"),
                AgentEvent::ToolFinished { status, summary, .. } => {
                    let mark = match status {
                        ToolStatus::Ok => "✓",
                        ToolStatus::Error => "✗",
                        ToolStatus::Denied => "⊘ sin permiso:",
                        ToolStatus::Cancelled => "⊘",
                    };
                    eprintln!("mayo:   {mark} {summary}");
                }
                _ => {}
            }
        }
        if let AgentEvent::TurnFinished { reason: finished, .. } = event {
            reason = finished;
            break;
        }
    }
    if !json && !ends_with_newline {
        let _ = writeln!(stdout);
    }
    let _ = engine.commands.send(Command::Shutdown).await;
    let _ = tokio::time::timeout(std::time::Duration::from_secs(2), engine.task).await;

    match reason {
        FinishReason::Completed => ExitCode::SUCCESS,
        // Cortada (y agotadas las continuaciones): no es un éxito, es un tope.
        // Un script lo distingue por el código, sin `--json`.
        FinishReason::Truncated => {
            eprintln!(
                "mayo: la respuesta se cortó por el tope de tokens de salida. Sigue con \
                 `mayo -c -p \"sigue\"`."
            );
            ExitCode::from(2)
        }
        FinishReason::StepLimit | FinishReason::ToolLimit | FinishReason::TimeLimit => {
            ExitCode::from(2)
        }
        FinishReason::Stalled => ExitCode::from(3),
        FinishReason::Cancelled => ExitCode::from(130),
        FinishReason::Failed => ExitCode::FAILURE,
    }
}

/// Cuánto se espera el primer byte de una tubería en stdin.
const STDIN_WAIT: std::time::Duration = std::time::Duration::from_secs(3);

/// `git diff | mayo -p "revisa esto"`: lo que llega por stdin va tras el mensaje.
///
/// Una tubería abierta que nunca manda nada (un proceso padre que no cierra
/// stdin) no cuelga a `mayo`: si en `STDIN_WAIT` no llegó ni un byte, se
/// sigue sin ella. Si ya empezó a llegar, se lee hasta el final.
fn with_stdin(prompt: String) -> String {
    if std::io::stdin().is_terminal() {
        return prompt;
    }
    let (sender, receiver) = std::sync::mpsc::channel::<Vec<u8>>();
    std::thread::spawn(move || {
        let mut stdin = std::io::stdin().lock();
        let mut buffer = [0u8; 8192];
        loop {
            match stdin.read(&mut buffer) {
                Ok(0) | Err(_) => return,
                Ok(read) => {
                    if sender.send(buffer[..read].to_vec()).is_err() {
                        return;
                    }
                }
            }
        }
    });
    let mut piped = match receiver.recv_timeout(STDIN_WAIT) {
        Ok(first) => first,
        // Cerrada sin datos: no había nada que leer.
        Err(std::sync::mpsc::RecvTimeoutError::Disconnected) => return prompt,
        Err(std::sync::mpsc::RecvTimeoutError::Timeout) => {
            eprintln!("mayo: stdin está abierta pero no llega nada; sigo sin ella.");
            return prompt;
        }
    };
    while let Ok(chunk) = receiver.recv() {
        piped.extend_from_slice(&chunk);
    }
    let piped = String::from_utf8_lossy(&piped);
    if piped.trim().is_empty() {
        return prompt;
    }
    format!("{prompt}\n\n{piped}")
}
