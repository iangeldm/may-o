//! `mayo -p`: una pregunta, la respuesta por stdout y nada más. Lo que no
//! es la respuesta (herramientas, reintentos, errores) va a stderr.
//!
//! No hay nadie para aprobar permisos: lo que preguntaría se niega (y el
//! modelo se entera). Con `--mode auto` corren solos los comandos normales
//! dentro de la carpeta; borrar y lo peligroso se niegan igual.
//!
//! Con `--json`, stdout lleva los `AgentEvent` (uno por línea) y, al final,
//! la línea `exit` (`docs/FASE5.md` §1.8); stderr solo los errores de antes
//! del motor.

use std::io::{IsTerminal, Read, Write};
use std::process::ExitCode;

use mayo_protocol::{
    AgentEvent, Command, DenialCause, DenialReason, FinishReason, PermissionDenial, ToolStatus,
};

use crate::context::Context;

pub async fn run(context: &Context, prompt: String, json: bool, continue_last: bool) -> ExitCode {
    let prompt = with_stdin(prompt);
    if prompt.trim().is_empty() {
        return startup_failed("-p necesita un mensaje.", json);
    }
    let mut engine = match context.spawn_engine(continue_last, false) {
        Ok(engine) => engine,
        Err(error) => return startup_failed(&format!("{error:#}"), json),
    };
    if engine.commands.send(Command::Submit { text: prompt }).await.is_err() {
        return startup_failed("el motor no arrancó.", json);
    }

    let mut stdout = std::io::stdout().lock();
    // `None`: el canal se cerró sin `turn_finished` (el motor se perdió).
    let mut finish: Option<FinishReason> = None;
    let mut denied = Denied::default();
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
        if let AgentEvent::PermissionDenied { denial } = &event {
            denied.count(denial);
        }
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
                AgentEvent::PermissionDenied { denial } => eprintln!("{}", denial_line(denial)),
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
        if let AgentEvent::TurnFinished { reason, .. } = event {
            finish = Some(reason);
            break;
        }
    }
    if !json && !ends_with_newline {
        let _ = writeln!(stdout);
    }
    let _ = engine.commands.send(Command::Shutdown).await;
    let _ = tokio::time::timeout(std::time::Duration::from_secs(2), engine.task).await;

    let code = exit_code(finish.as_ref(), &denied);
    if json {
        // La última línea; si stdout ya no existe, no hay a quién decírselo.
        let _ = writeln!(stdout, "{}", exit_line(code, finish, denied, true));
        let _ = stdout.flush();
    } else if finish == Some(FinishReason::Truncated) {
        // Cortada (y agotadas las continuaciones): no es un éxito, es un tope.
        // Un script lo distingue por el código, sin `--json`.
        eprintln!(
            "mayo: la respuesta se cortó por el tope de tokens de salida. Sigue con              `mayo -c -p \"sigue\"`."
        );
    }
    ExitCode::from(code)
}

/// Un fallo de `-p` antes de que el motor emita nada (mensaje vacío,
/// configuración inválida, el motor o el runtime no arrancan): el detalle a
/// stderr y, con `--json`, la línea `exit` con `startup_failed` como única
/// línea de stdout. Sale 1.
pub fn startup_failed(error: &str, json: bool) -> ExitCode {
    eprintln!("mayo: {error}");
    if json {
        let mut stdout = std::io::stdout().lock();
        let _ = writeln!(stdout, "{}", exit_line(1, None, Denied::default(), false));
        let _ = stdout.flush();
    }
    ExitCode::FAILURE
}

/// La línea `exit` (§1.8, «Evento `exit`»). No es un `AgentEvent`: la
/// escribe `-p`, nunca el motor.
#[derive(Debug, serde::Serialize)]
struct ExitLine {
    #[serde(rename = "type")]
    kind: &'static str,
    code: u8,
    /// `approval_required` si `code` es 4; si no, `finish`, o
    /// `startup_failed` / `engine_lost` cuando no hubo `turn_finished`.
    reason: String,
    /// El `reason` de `turn_finished`, o `null` si no llegó.
    finish: Option<FinishReason>,
    denied: u32,
    denied_by: Denied,
}

/// `started`: el motor ya arrancó. Sin `turn_finished` (`finish = None`), es
/// `engine_lost` si arrancó y `startup_failed` si no.
fn exit_line(code: u8, finish: Option<FinishReason>, denied: Denied, started: bool) -> String {
    let reason = match (&finish, code) {
        (_, 4) => "approval_required".to_owned(),
        (Some(finish), _) => serde_json::to_value(finish)
            .ok()
            .and_then(|value| value.as_str().map(str::to_owned))
            .unwrap_or_else(|| "failed".to_owned()),
        (None, _) if started => "engine_lost".to_owned(),
        (None, _) => "startup_failed".to_owned(),
    };
    let line = ExitLine {
        kind: "exit",
        code,
        reason,
        finish,
        denied: denied.approval_required + denied.needs_config + denied.forbidden,
        denied_by: denied,
    };
    serde_json::to_string(&line)
        .unwrap_or_else(|_| format!("{{\"type\":\"exit\",\"code\":{code}}}"))
}

/// Las negaciones del turno, por `reason` (`denied_by` de la línea `exit`).
#[derive(Debug, Default, Clone, Copy, PartialEq, Eq, serde::Serialize)]
struct Denied {
    approval_required: u32,
    needs_config: u32,
    forbidden: u32,
}

impl Denied {
    fn count(&mut self, denial: &PermissionDenial) {
        match denial.reason {
            DenialReason::ApprovalRequired => self.approval_required += 1,
            DenialReason::NeedsConfig => self.needs_config += 1,
            DenialReason::Forbidden => self.forbidden += 1,
        }
    }
}

/// El código de salida de `-p` (`docs/FASE5.md` §1.8, «Contrato de los
/// códigos de salida»). Primero el del turno, como siempre; el 4 solo
/// sustituye a un 0, y solo si se negó algo que una persona habría podido
/// aprobar (`approval_required`). Hardline, N0, una regla «no» de la persona
/// o `NeedsConfig` no lo dan: con alguien delante también se habrían negado.
fn exit_code(finish: Option<&FinishReason>, denied: &Denied) -> u8 {
    let turn = match finish {
        Some(FinishReason::Completed) => 0,
        Some(
            FinishReason::Truncated
            | FinishReason::StepLimit
            | FinishReason::ToolLimit
            | FinishReason::TimeLimit,
        ) => 2,
        Some(FinishReason::Stalled) => 3,
        Some(FinishReason::Cancelled) => 130,
        // Sin `turn_finished`, el motor se perdió: es un fallo.
        Some(FinishReason::Failed) | None => 1,
    };
    if turn == 0 && denied.approval_required > 0 { 4 } else { turn }
}

/// La línea de stderr de una negación (`docs/FASE5.md` §1.8):
/// `mayo: negado <herramienta> <qué>: <motivo> [<reglas>]`. `<qué>` ya
/// viene del motor sin URL (para red, el host). Entre corchetes, las reglas
/// unidas por `+` o, si no hay, la causa; `NeedsConfig` dice qué clave editar.
fn denial_line(denial: &PermissionDenial) -> String {
    let tag = match denial.cause {
        DenialCause::NeedsConfig => {
            format!("config:{}", denial.config_key.as_deref().unwrap_or("?"))
        }
        _ if !denial.rules.is_empty() => denial.rules.join("+"),
        DenialCause::NetDeny => format!("N0:{}", denial.kind.as_deref().unwrap_or("?")),
        DenialCause::PersonRule => "persona".to_owned(),
        DenialCause::Hardline => "hardline".to_owned(),
        DenialCause::Blocked => "bloqueada".to_owned(),
        // Siempre trae reglas; por si acaso, la causa.
        DenialCause::ApprovalRequired => "approval_required".to_owned(),
    };
    let message = denial.message.split_whitespace().collect::<Vec<_>>().join(" ");
    format!("mayo: negado {} {}: {message} [{tag}]", denial.tool, denial.target)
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

#[cfg(test)]
mod tests {
    use super::*;
    use mayo_protocol::DenialReason;

    fn denial(cause: DenialCause, rules: &[&str], target: &str) -> PermissionDenial {
        PermissionDenial {
            call_id: "c".into(),
            tool: "web_fetch".into(),
            reason: cause.reason(),
            cause,
            kind: None,
            config_key: None,
            rule: rules.first().map(|rule| (*rule).to_owned()),
            rules: rules.iter().map(|rule| (*rule).to_owned()).collect(),
            target: target.into(),
            message: "No hay nadie presente
para aprobarlo."
                .into(),
        }
    }

    fn tally(approval_required: u32, needs_config: u32, forbidden: u32) -> Denied {
        Denied { approval_required, needs_config, forbidden }
    }

    /// A37 (códigos): cada fila de la tabla y la prioridad del 4.
    #[test]
    fn el_4_solo_por_aprobacion_y_solo_en_lugar_de_un_0() {
        let none = Denied::default();
        let approval = tally(1, 0, 0);
        let cases: &[(Option<FinishReason>, Denied, u8, &str)] = &[
            (Some(FinishReason::Completed), none, 0, "sin negaciones"),
            (Some(FinishReason::Completed), approval, 4, "una ApprovalRequired"),
            (Some(FinishReason::Completed), tally(0, 0, 1), 0, "solo hardline, N0 o regla «no»"),
            (Some(FinishReason::Completed), tally(0, 1, 0), 0, "solo NeedsConfig"),
            (Some(FinishReason::Completed), tally(2, 1, 3), 4, "mezcla con ApprovalRequired"),
            (Some(FinishReason::StepLimit), approval, 2, "negación + StepLimit"),
            (Some(FinishReason::ToolLimit), approval, 2, "negación + ToolLimit"),
            (Some(FinishReason::TimeLimit), approval, 2, "negación + TimeLimit"),
            (Some(FinishReason::Truncated), approval, 2, "negación + Truncated"),
            (Some(FinishReason::Stalled), approval, 3, "negación + Stalled"),
            (Some(FinishReason::Cancelled), approval, 130, "negación + Ctrl+C"),
            (Some(FinishReason::Failed), approval, 1, "negación + fallo"),
            (None, approval, 1, "motor perdido"),
        ];
        for (finish, denied, code, case) in cases {
            assert_eq!(exit_code(finish.as_ref(), denied), *code, "{case}");
        }
    }

    /// §1.8, «Evento `exit`»: forma y `reason` de cada camino.
    #[test]
    fn la_linea_exit_tiene_la_forma_de_fase5() {
        let line = exit_line(4, Some(FinishReason::Completed), tally(2, 0, 1), true);
        assert_eq!(
            line,
            concat!(
                r#"{"type":"exit","code":4,"reason":"approval_required","finish":"completed","#,
                r#""denied":3,"denied_by":{"approval_required":2,"needs_config":0,"forbidden":1}}"#
            )
        );
        let reason = |code, finish, started| -> serde_json::Value {
            let line = exit_line(code, finish, Denied::default(), started);
            serde_json::from_str::<serde_json::Value>(&line).expect("JSON")["reason"].clone()
        };
        assert_eq!(reason(0, Some(FinishReason::Completed), true), "completed");
        assert_eq!(reason(3, Some(FinishReason::Stalled), true), "stalled");
        assert_eq!(reason(130, Some(FinishReason::Cancelled), true), "cancelled");
        assert_eq!(reason(2, Some(FinishReason::StepLimit), true), "step_limit");
        assert_eq!(reason(1, Some(FinishReason::Failed), true), "failed");
        assert_eq!(reason(1, None, true), "engine_lost");
        assert_eq!(reason(1, None, false), "startup_failed");
    }

    #[test]
    fn cuenta_por_reason() {
        let mut denied = Denied::default();
        for cause in [
            DenialCause::ApprovalRequired,
            DenialCause::NeedsConfig,
            DenialCause::Hardline,
            DenialCause::NetDeny,
            DenialCause::PersonRule,
            DenialCause::Blocked,
        ] {
            denied.count(&denial(cause, &[], "x"));
        }
        assert_eq!(denied, tally(1, 1, 4));
    }

    #[test]
    fn la_linea_une_las_reglas_o_dice_la_causa() {
        let approval = denial(DenialCause::ApprovalRequired, &["N3a", "N4b"], "malo.example");
        assert_eq!(
            denial_line(&approval),
            "mayo: negado web_fetch malo.example: No hay nadie presente para aprobarlo. [N3a+N4b]"
        );
        assert_eq!(approval.reason, DenialReason::ApprovalRequired);

        let mut n0 = denial(DenialCause::NetDeny, &[], "(destino negado por N0)");
        n0.kind = Some("metadata".into());
        assert!(denial_line(&n0).ends_with("[N0:metadata]"));

        let mut config = denial(DenialCause::NeedsConfig, &["N2"], "intranet.lan");
        config.config_key = Some("network.allow_private".into());
        assert!(denial_line(&config).ends_with("[config:network.allow_private]"));

        assert!(denial_line(&denial(DenialCause::PersonRule, &[], "x")).ends_with("[persona]"));
        assert!(denial_line(&denial(DenialCause::Hardline, &[], "x")).ends_with("[hardline]"));
        assert!(denial_line(&denial(DenialCause::Blocked, &[], "x")).ends_with("[bloqueada]"));
    }

    /// El motor ya manda el host; la línea no añade nada que lleve la URL.
    #[test]
    fn la_linea_de_red_no_lleva_la_url() {
        let line = denial_line(&denial(DenialCause::ApprovalRequired, &["N3b"], "malo.example"));
        assert!(!line.contains("http") && !line.contains('?') && !line.contains('/'), "{line}");
    }
}
