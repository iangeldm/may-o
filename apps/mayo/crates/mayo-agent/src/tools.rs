//! Piezas puras del paso de herramientas: qué pidió el modelo, cuándo está
//! dando vueltas, qué cambió en el turno y cómo se le contesta.

use std::collections::{BTreeSet, HashSet, VecDeque};

use mayo_protocol::{ExternalMark, Message, Part, SensitiveMark, ToolStatus};
use serde_json::Value;

/// Una llamada que el modelo pidió.
#[derive(Debug, Clone, PartialEq)]
pub(crate) struct Call {
    pub id: String,
    pub name: String,
    pub input: Value,
}

pub(crate) fn calls_of(message: &Message) -> Vec<Call> {
    message
        .tool_calls()
        .map(|(id, name, input)| Call {
            id: id.to_owned(),
            name: name.to_owned(),
            input: input.clone(),
        })
        .collect()
}

/// Las llamadas del final de la conversación que se quedaron sin resultado
/// (el proceso murió a mitad de un paso). Un proveedor rechaza una
/// conversación así: hay que contestarlas antes de seguir.
pub(crate) fn unanswered_calls(history: &[Message]) -> Vec<Call> {
    let Some(at) = history.iter().rposition(Message::has_tool_calls) else { return Vec::new() };
    let answered: HashSet<&str> = history[at + 1..]
        .iter()
        .flat_map(|message| &message.parts)
        .filter_map(|part| match part {
            Part::ToolResult { call_id, .. } => Some(call_id.as_str()),
            _ => None,
        })
        .collect();
    calls_of(&history[at]).into_iter().filter(|call| !answered.contains(call.id.as_str())).collect()
}

/// Cómo acabó una llamada: lo que va al modelo y lo que ve la persona.
#[derive(Debug, Clone, PartialEq)]
pub(crate) struct Outcome {
    pub content: Value,
    pub status: ToolStatus,
    pub summary: String,
    /// El contenido vino de afuera (con su `nonce` ya creado).
    pub external: Option<ExternalMark>,
    /// El contenido puede ser sensible.
    pub sensitive: Option<SensitiveMark>,
}

impl Outcome {
    pub fn error(message: impl Into<String>) -> Self {
        let message = message.into();
        let summary = message.lines().next().unwrap_or_default().to_owned();
        Self {
            content: Value::String(message),
            status: ToolStatus::Error,
            summary,
            external: None,
            sensitive: None,
        }
    }

    pub fn denied(message: impl Into<String>) -> Self {
        Self { status: ToolStatus::Denied, ..Self::error(message) }
    }

    pub fn cancelled() -> Self {
        Self {
            content: Value::String(
                "Cancelado: la persona detuvo el turno antes de que esto terminara.".into(),
            ),
            status: ToolStatus::Cancelled,
            summary: "cancelado".into(),
            external: None,
            sensitive: None,
        }
    }

    /// El turno se acabó (tope de tiempo o de llamadas) antes de correrla.
    pub fn skipped(why: &str) -> Self {
        Self {
            content: Value::String(format!("No se ejecutó: {why}.")),
            status: ToolStatus::Cancelled,
            summary: "sin ejecutar".into(),
            external: None,
            sensitive: None,
        }
    }

    /// `mayo` se cerró a mitad de la acción: no se sabe cómo quedó.
    pub fn interrupted() -> Self {
        Self {
            content: Value::String(
                "Interrumpido: mayo se cerró antes de terminar esta acción y no se sabe si \
                 llegó a completarse. Comprueba cómo quedó antes de repetirla."
                    .into(),
            ),
            status: ToolStatus::Cancelled,
            summary: "interrumpido".into(),
            external: None,
            sensitive: None,
        }
    }

    pub fn into_part(self, call: &Call) -> Part {
        Part::ToolResult {
            call_id: call.id.clone(),
            name: call.name.clone(),
            output: self.content,
            is_error: self.status != ToolStatus::Ok,
            external: self.external,
            sensitive: self.sensitive,
        }
    }
}

/// Los ids de las llamadas tienen que ser únicos en la conversación: los
/// resultados se emparejan por id. Algunos proveedores no dan id o lo
/// repiten en cada respuesta (`call_1`); esos se cambian por uno propio.
#[derive(Debug, Default)]
pub(crate) struct CallIds {
    seen: HashSet<String>,
}

impl CallIds {
    pub fn from_history(history: &[Message]) -> Self {
        let mut ids = Self::default();
        for message in history {
            for (id, _, _) in message.tool_calls() {
                ids.seen.insert(id.to_owned());
            }
        }
        ids
    }

    /// Deja únicos los ids de `message`. `fresh` da un id nuevo.
    pub fn normalize(&mut self, message: &mut Message, mut fresh: impl FnMut() -> String) {
        for part in &mut message.parts {
            if let Part::ToolCall { id, .. } = part {
                if id.is_empty() || self.seen.contains(id.as_str()) {
                    *id = fresh();
                }
                self.seen.insert(id.clone());
            }
        }
    }
}

// ---- guardas ----------------------------------------------------------------

/// Cuántas veces seguidas se admite la misma llamada con el mismo resultado.
pub(crate) const MAX_REPEATS: u32 = 3;
/// Esperar a un proceso (`sh_output`) es repetir a propósito: se admite más.
const MAX_POLLS: u32 = 20;
/// Cuántas vueltas de un mismo ciclo (A, B, A, B…) se admiten.
const MAX_CYCLES: usize = 3;
/// Llamadas bloqueadas seguidas tras las que el turno se detiene: el modelo
/// no está haciendo caso al aviso.
const MAX_BLOCKED: u32 = 3;
/// Herramientas fallidas seguidas tras las que el turno se detiene.
const MAX_FAILURES: u32 = 12;
/// Rechazos seguidos de la persona tras los que el turno se detiene.
const MAX_DENIALS: u32 = 3;
/// Cuántas llamadas se recuerdan para buscar ciclos.
const MEMORY: usize = 24;

fn hash_text(text: &str) -> u64 {
    let mut hash: u64 = 0xcbf2_9ce4_8422_2325;
    for byte in text.as_bytes() {
        hash ^= u64::from(*byte);
        hash = hash.wrapping_mul(0x0000_0100_0000_01b3);
    }
    hash
}

fn signature(call: &Call) -> u64 {
    hash_text(&format!("{}\u{0}{}", call.name, call.input))
}

/// Detecta al modelo dando vueltas sin avanzar.
///
/// - La misma llamada, con la misma entrada **y el mismo resultado**, varias
///   veces seguidas. (Si el resultado cambia, no es un atasco: releer un
///   archivo que cambió o esperar a un proceso es trabajo de verdad.)
/// - Un ciclo corto que se repite: A, B, A, B, A, B.
/// - Muchas herramientas fallando una tras otra, o la persona negando una
///   acción tras otra: seguir insistiendo no lleva a nada.
#[derive(Debug, Default)]
pub(crate) struct LoopGuard {
    /// (llamada, resultado) de lo último que corrió.
    recent: VecDeque<(u64, u64)>,
    /// Veces seguidas que la última llamada dio el mismo resultado.
    streak: u32,
    blocked: u32,
    failures: u32,
    denials: u32,
}

impl LoopGuard {
    /// ¿Esta llamada es más de lo mismo? Devuelve el aviso para el modelo.
    /// No anota nada: se puede preguntar antes de decidir si corre.
    pub fn check(&self, call: &Call) -> Option<&'static str> {
        let signature = signature(call);
        let limit = if call.name == "sh_output" { MAX_POLLS } else { MAX_REPEATS };
        if self.recent.back().is_some_and(|(last, _)| *last == signature) && self.streak >= limit {
            return Some(
                "Ya hiciste esta misma llamada varias veces seguidas con la misma entrada y el \
                 mismo resultado. No la repitas: cambia de enfoque o dile a la persona qué te \
                 bloquea.",
            );
        }
        if self.is_cycling(signature) {
            return Some(
                "Llevas varias vueltas alternando las mismas llamadas con los mismos resultados. \
                 No avanzas: para, replantea el problema o dile a la persona qué te bloquea.",
            );
        }
        None
    }

    /// ¿`next` continuaría un ciclo de 2 o 3 llamadas que ya dio
    /// `MAX_CYCLES` vueltas idénticas (entradas y resultados)?
    fn is_cycling(&self, next: u64) -> bool {
        let recent: Vec<(u64, u64)> = self.recent.iter().copied().collect();
        (2..=3).any(|period| {
            let needed = period * MAX_CYCLES;
            if recent.len() < needed {
                return false;
            }
            let tail = &recent[recent.len() - needed..];
            // Todas las vueltas iguales a la primera…
            let periodic = (period..needed).all(|index| tail[index] == tail[index - period]);
            // …con más de una llamada distinta (lo otro es una repetición simple)…
            let varied = tail[..period].iter().any(|entry| entry.0 != tail[0].0);
            // …y lo que viene vuelve a empezarla.
            periodic && varied && tail[0].0 == next
        })
    }

    /// Anota cómo acabó una llamada que corrió.
    pub fn record(&mut self, call: &Call, outcome: &Outcome) {
        let entry = (signature(call), hash_text(&outcome.content.to_string()));
        self.streak = if self.recent.back() == Some(&entry) { self.streak + 1 } else { 1 };
        self.recent.push_back(entry);
        if self.recent.len() > MEMORY {
            self.recent.pop_front();
        }
        self.blocked = 0;
        match outcome.status {
            ToolStatus::Error => self.failures += 1,
            ToolStatus::Ok => {
                self.failures = 0;
                self.denials = 0;
            }
            ToolStatus::Denied | ToolStatus::Cancelled => {}
        }
    }

    /// Anota una llamada que no corrió porque `check` la paró.
    pub fn record_blocked(&mut self) {
        self.blocked += 1;
    }

    /// Anota que la persona dijo que no.
    pub fn record_denial(&mut self) {
        self.denials += 1;
    }

    /// Si el turno ya no va a ninguna parte, por qué (para la persona).
    pub fn stalled(&self) -> Option<String> {
        if self.denials >= MAX_DENIALS {
            return Some(format!(
                "Negaste {MAX_DENIALS} acciones seguidas, así que paré. Dime cómo prefieres que \
                 siga."
            ));
        }
        if self.blocked >= MAX_BLOCKED {
            return Some(
                "El modelo insistía en repetir las mismas llamadas sin avanzar y paré el turno. \
                 Dale otra pista o cambia de enfoque."
                    .to_owned(),
            );
        }
        if self.failures >= MAX_FAILURES {
            return Some(format!(
                "{MAX_FAILURES} herramientas fallaron una tras otra y paré el turno. Revisa los \
                 errores de arriba antes de seguir."
            ));
        }
        None
    }
}

// ---- lo que cambió en el turno ------------------------------------------------

/// Extensiones de archivos que no se «comprueban» ejecutando nada.
const PROSE: &[&str] = &["md", "mdx", "txt", "rst", "adoc"];

/// Qué cambió el agente en este turno y si ejecutó algo después. Sirve para
/// no dar por terminada una tarea de código que nadie comprobó.
#[derive(Debug, Default)]
pub(crate) struct TurnLog {
    changed: BTreeSet<String>,
    /// ¿Corrió algún comando después del último cambio?
    ran_after: bool,
    pub tool_calls: u32,
}

impl TurnLog {
    pub fn record(&mut self, call: &Call, outcome: &Outcome) {
        if outcome.status != ToolStatus::Ok {
            return;
        }
        match call.name.as_str() {
            "fs_write" | "fs_edit" | "fs_delete" => {
                if let Some(path) = call.input.get("path").and_then(Value::as_str) {
                    self.changed.insert(path.replace('\\', "/"));
                    self.ran_after = false;
                }
            }
            "sh_run" | "sh_start" | "sh_output" => self.ran_after = true,
            _ => {}
        }
    }

    /// Los archivos (que no son prosa) cambiados sin haber ejecutado nada después.
    pub fn unverified(&self) -> Vec<&str> {
        if self.ran_after {
            return Vec::new();
        }
        self.changed
            .iter()
            .map(String::as_str)
            .filter(|path| {
                let name = path.rsplit('/').next().unwrap_or(path);
                match name.rsplit_once('.') {
                    Some((_, extension)) => !PROSE.contains(&extension.to_lowercase().as_str()),
                    None => true,
                }
            })
            .collect()
    }
}

/// La nota que pide comprobar antes de terminar.
/// Respuestas seguidas con una llamada cortada por el tope de salida antes
/// de parar el turno (`docs/TRUNCADO.md` §2).
pub(crate) const MAX_CUT_CALLS: u32 = 2;

/// El error al parar por llamadas cortadas: qué subir o cómo partir.
pub(crate) fn cut_calls_error(max_output_tokens: Option<u32>) -> String {
    let now = max_output_tokens
        .map_or_else(|| "hoy, el del proveedor".to_owned(), |tokens| format!("hoy, {tokens}"));
    format!(
        "La respuesta se cortó {MAX_CUT_CALLS} veces seguidas por el tope de tokens de salida a \
         mitad de una llamada a herramienta, y paré. Sube `max_output_tokens` en config.toml \
         ({now}) o pide el trabajo por partes (archivos más pequeños, cambios con fs_edit)."
    )
}

pub(crate) fn verification_notice(files: &[&str]) -> Message {
    let shown: Vec<&str> = files.iter().copied().take(8).collect();
    let more = files.len().saturating_sub(shown.len());
    Message::notice(format!(
        "[Comprobación antes de terminar] En este turno cambiaste {}{} y no ejecutaste nada \
         después del último cambio. Si hay una forma de comprobarlo (compilar, correr los tests, \
         ejecutarlo), hazlo ahora y corrige lo que falle. Si no la hay o no procede, termina \
         diciendo explícitamente que no se comprobó: no afirmes que funciona sin haberlo visto.",
        shown.join(", "),
        if more > 0 { format!(" y {more} más") } else { String::new() }
    ))
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;

    fn call(name: &str, input: Value) -> Call {
        Call { id: "x".into(), name: name.into(), input }
    }

    fn ok(text: &str) -> Outcome {
        Outcome {
            content: json!(text),
            status: ToolStatus::Ok,
            summary: String::new(),
            external: None,
            sensitive: None,
        }
    }

    #[test]
    fn los_ids_repetidos_o_vacios_se_cambian() {
        let tool_call = |id: &str| Part::ToolCall {
            id: id.into(),
            name: "fs_read".into(),
            input: json!({}),
            signature: None,
        };
        let history = vec![Message::assistant(vec![tool_call("call_1")])];
        let mut ids = CallIds::from_history(&history);
        let mut message =
            Message::assistant(vec![tool_call("call_1"), tool_call(""), tool_call("propio")]);
        let mut next = 0;
        ids.normalize(&mut message, || {
            next += 1;
            format!("nuevo_{next}")
        });
        let got: Vec<&str> = message.tool_calls().map(|(id, _, _)| id).collect();
        assert_eq!(got, vec!["nuevo_1", "nuevo_2", "propio"]);
    }

    #[test]
    fn la_misma_llamada_con_el_mismo_resultado_es_un_atasco() {
        let mut guard = LoopGuard::default();
        let read = call("fs_read", json!({ "path": "a" }));
        for _ in 0..3 {
            assert_eq!(guard.check(&read), None);
            guard.record(&read, &ok("igual"));
        }
        assert!(guard.check(&read).is_some_and(|text| text.contains("misma llamada")));
        // Otra entrada reinicia la cuenta.
        let other = call("fs_read", json!({ "path": "b" }));
        assert_eq!(guard.check(&other), None);
        guard.record(&other, &ok("otro"));
        assert_eq!(guard.check(&read), None);
    }

    #[test]
    fn si_el_resultado_cambia_no_es_un_atasco() {
        let mut guard = LoopGuard::default();
        let read = call("fs_read", json!({ "path": "log.txt" }));
        for round in 0..10 {
            assert_eq!(guard.check(&read), None, "vuelta {round}");
            guard.record(&read, &ok(&format!("línea {round}")));
        }
        // Esperar a un proceso admite muchas más vueltas iguales.
        let poll = call("sh_output", json!({ "process": 1 }));
        for round in 0..MAX_POLLS {
            assert_eq!(guard.check(&poll), None, "vuelta {round}");
            guard.record(&poll, &ok("(sin salida nueva)"));
        }
        assert!(guard.check(&poll).is_some());
    }

    #[test]
    fn un_ciclo_que_se_repite_es_un_atasco() {
        let mut guard = LoopGuard::default();
        let a = call("fs_read", json!({ "path": "a" }));
        let b = call("sh_run", json!({ "command": "cargo test" }));
        for round in 0..3 {
            assert_eq!(guard.check(&a), None, "vuelta {round}");
            guard.record(&a, &ok("contenido"));
            assert_eq!(guard.check(&b), None, "vuelta {round}");
            guard.record(&b, &ok("falla igual"));
        }
        assert!(guard.check(&a).is_some_and(|text| text.contains("alternando")));
        // Romper el ciclo con algo distinto lo desbloquea.
        let c = call("fs_grep", json!({ "pattern": "x" }));
        assert_eq!(guard.check(&c), None);
        guard.record(&c, &ok("nada"));
        assert_eq!(guard.check(&a), None);

        // El mismo ciclo pero con resultados que cambian es avanzar.
        let mut guard = LoopGuard::default();
        for round in 0..6 {
            assert_eq!(guard.check(&a), None);
            guard.record(&a, &ok(&format!("versión {round}")));
            assert_eq!(guard.check(&b), None);
            guard.record(&b, &ok(&format!("{round} fallos")));
        }
    }

    #[test]
    fn el_turno_se_detiene_si_no_va_a_ninguna_parte() {
        let read = call("fs_read", json!({ "path": "a" }));
        let mut guard = LoopGuard::default();
        assert_eq!(guard.stalled(), None);
        for _ in 0..MAX_DENIALS {
            guard.record_denial();
        }
        assert!(guard.stalled().is_some_and(|text| text.contains("Negaste 3")));
        guard.record(&read, &ok("x"));
        assert_eq!(guard.stalled(), None, "algo que sale bien reinicia la cuenta");

        for _ in 0..MAX_BLOCKED {
            guard.record_blocked();
        }
        assert!(guard.stalled().is_some_and(|text| text.contains("repetir")));

        let mut guard = LoopGuard::default();
        for round in 0..MAX_FAILURES {
            assert_eq!(guard.stalled(), None);
            guard.record(&read, &Outcome::error(format!("fallo {round}")));
        }
        assert!(guard.stalled().is_some_and(|text| text.contains("fallaron")));
    }

    #[test]
    fn sabe_que_cambio_y_si_se_comprobo() {
        let mut log = TurnLog::default();
        assert!(log.unverified().is_empty());
        log.record(&call("fs_edit", json!({ "path": "src\\lib.rs" })), &ok("editado"));
        log.record(&call("fs_write", json!({ "path": "README.md" })), &ok("creado"));
        log.record(&call("fs_write", json!({ "path": "Makefile" })), &Outcome::error("falló"));
        assert_eq!(log.unverified(), vec!["src/lib.rs"], "la prosa y lo fallido no cuentan");

        log.record(&call("sh_run", json!({ "command": "cargo test" })), &ok("ok"));
        assert!(log.unverified().is_empty());
        // Un cambio posterior vuelve a pedir comprobación.
        log.record(&call("fs_write", json!({ "path": "Makefile" })), &ok("creado"));
        assert_eq!(log.unverified(), vec!["Makefile", "src/lib.rs"]);

        let notice = verification_notice(&log.unverified());
        assert!(notice.is_notice());
        assert!(notice.notice_text().contains("Makefile, src/lib.rs"));
    }

    #[test]
    fn encuentra_las_llamadas_que_quedaron_sin_respuesta() {
        let tool_call = |id: &str| Part::ToolCall {
            id: id.into(),
            name: "sh_run".into(),
            input: json!({}),
            signature: None,
        };
        let answer = |id: &str| Part::ToolResult {
            call_id: id.into(),
            name: "sh_run".into(),
            output: json!("ok"),
            is_error: false,
            external: None,
            sensitive: None,
        };
        let mut history = vec![
            Message::user("hazlo"),
            Message::assistant(vec![tool_call("a")]),
            Message::tool_results(vec![answer("a")]),
        ];
        assert!(unanswered_calls(&history).is_empty());
        history.push(Message::assistant(vec![tool_call("b"), tool_call("c")]));
        let ids: Vec<String> = unanswered_calls(&history).into_iter().map(|call| call.id).collect();
        assert_eq!(ids, vec!["b", "c"]);
        history.push(Message::tool_results(vec![answer("b")]));
        let ids: Vec<String> = unanswered_calls(&history).into_iter().map(|call| call.id).collect();
        assert_eq!(ids, vec!["c"]);
    }

    #[test]
    fn los_resultados_llevan_el_id_y_marcan_el_error() {
        let read = call("fs_read", json!({}));
        let part = Outcome::error("No existe.\nMás detalle").into_part(&read);
        assert_eq!(
            part,
            Part::ToolResult {
                call_id: "x".into(),
                name: "fs_read".into(),
                output: json!("No existe.\nMás detalle"),
                is_error: true,
                external: None,
                sensitive: None,
            }
        );
        assert_eq!(Outcome::error("No existe.\nMás").summary, "No existe.");
        assert_eq!(Outcome::denied("no").status, ToolStatus::Denied);
        assert_eq!(Outcome::interrupted().status, ToolStatus::Cancelled);
    }
}
