//! El modelo de estados de seguridad (`docs/SEGURIDAD.md` §1.4), puro: sin
//! store, sin reloj, sin canales. Cada función recibe el estado actual y lo
//! que pasó, y devuelve el cambio que el motor guarda (estado nuevo + traza)
//! o nada si no cambia.
//!
//! Lo que **no** existe aquí, a propósito: ninguna función baja `tainted` o
//! `exposed` salvo [`trust`] (T3) y [`review_exposure`] (T6), y las dos
//! exigen una persona delante. No hay vencimientos, ni nada que dependa de
//! compactar, ni camino desde una herramienta.
//!
//! T7/T8 (`thread_hosts`, `thread_egress`): [`NetLedger`] cuenta lo que salió
//! (SPEC 12). T10 es borrar la conversación (`ON DELETE CASCADE`).

use std::collections::{HashMap, HashSet};
use std::fmt;

use mayo_permissions::net::NetCounts;
use mayo_permissions::secrets::{Fingerprint, find_secrets};
use mayo_protocol::{Message, Part, Role, SecuritySource, SecuritySummary};
use mayo_store::{
    NetworkCounts, SecurityChange, SecurityEvent, SecurityLogEntry, StoredEgress, ThreadSecurity,
};
use serde_json::Value;

/// Una marca guardada en un mensaje, con dónde y cuándo quedó.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Mark {
    pub kind: MarkKind,
    pub source: String,
    pub tool: String,
    pub seq: i64,
    /// Milisegundos desde 1970.
    pub at: i64,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum MarkKind {
    External,
    Sensitive,
}

/// Las marcas de los mensajes guardados: `(seq, created_at, mensaje)`.
pub fn marks<'a>(messages: impl IntoIterator<Item = (i64, i64, &'a Message)>) -> Vec<Mark> {
    let mut out = Vec::new();
    for (seq, at, message) in messages {
        for part in &message.parts {
            let Part::ToolResult { name, external, sensitive, .. } = part else { continue };
            if let Some(mark) = external {
                out.push(Mark {
                    kind: MarkKind::External,
                    source: mark.source.clone(),
                    tool: name.clone(),
                    seq,
                    at,
                });
            }
            if let Some(mark) = sensitive {
                out.push(Mark {
                    kind: MarkKind::Sensitive,
                    source: mark.source.clone(),
                    tool: name.clone(),
                    seq,
                    at,
                });
            }
        }
    }
    out
}

/// T1/T2 y T4/T5: se guardó un resultado. Sube lo que corresponda; si ya
/// estaba encendido, no cambia nada (la marca del mensaje basta).
pub fn on_result(
    state: &ThreadSecurity,
    external: Option<&str>,
    sensitive: Option<&str>,
    now: i64,
) -> Option<SecurityChange> {
    let mut next = state.clone();
    let mut log = Vec::new();
    if let Some(source) = external
        && !state.tainted
    {
        next.tainted = true;
        next.tainted_source = Some(source.to_owned());
        next.tainted_at = Some(now);
        log.push(entry(SecurityEvent::TaintedOn, Some(source), None, None));
    }
    if let Some(source) = sensitive
        && !state.exposed
    {
        next.exposed = true;
        next.exposed_source = Some(source.to_owned());
        next.exposed_at = Some(now);
        log.push(entry(SecurityEvent::ExposedOn, Some(source), None, None));
    }
    (!log.is_empty()).then_some(SecurityChange { state: next, log })
}

/// T9: al abrir, una marca que el estado no cubre lo vuelve a encender
/// (nunca lo baja). `marks` en orden de `seq`.
pub fn repair(state: &ThreadSecurity, marks: &[Mark], now: i64) -> Option<SecurityChange> {
    let mut next = state.clone();
    let mut log = Vec::new();
    if !state.tainted
        && let Some(mark) =
            marks.iter().find(|m| m.kind == MarkKind::External && m.seq > state.trusted_upto_seq)
    {
        next.tainted = true;
        next.tainted_source = Some(mark.source.clone());
        next.tainted_at = Some(now);
        log.push(entry(
            SecurityEvent::Repaired,
            Some(&mark.source),
            Some(mark.seq),
            Some(r#"{"pieza":"tainted"}"#.to_owned()),
        ));
    }
    if !state.exposed
        && let Some(mark) =
            marks.iter().find(|m| m.kind == MarkKind::Sensitive && m.seq > state.reviewed_upto_seq)
    {
        next.exposed = true;
        next.exposed_source = Some(mark.source.clone());
        next.exposed_at = Some(now);
        log.push(entry(
            SecurityEvent::Repaired,
            Some(&mark.source),
            Some(mark.seq),
            Some(r#"{"pieza":"exposed"}"#.to_owned()),
        ));
    }
    (!log.is_empty()).then_some(SecurityChange { state: next, log })
}

/// Por qué el motor no aplica `/confiar` o `/exposicion`.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Refusal {
    /// Sin persona delante (`mayo -p`): nunca.
    NotInteractive,
    /// Llegó contenido después de lo que la persona revisó.
    Stale { last_seq: i64 },
    /// No hay nada que confiar o restablecer.
    Nothing,
}

impl fmt::Display for Refusal {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Refusal::NotInteractive => {
                f.write_str("Eso solo lo puede decidir una persona en la terminal interactiva.")
            }
            Refusal::Stale { .. } => f.write_str(
                "La conversación cambió desde que la revisaste: vuelve a revisarla y decide otra vez.",
            ),
            Refusal::Nothing => f.write_str("No hay nada que cambiar en el estado de seguridad."),
        }
    }
}

/// Quién pide bajar un estado y sobre qué lo revisó.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Review {
    /// Hay una persona delante (no `mayo -p`).
    pub interactive: bool,
    /// El último mensaje guardado ahora.
    pub last_seq: i64,
    /// El último mensaje que la persona vio al decidir.
    pub upto_seq: i64,
}

impl Review {
    fn check(self) -> Result<i64, Refusal> {
        if !self.interactive {
            return Err(Refusal::NotInteractive);
        }
        if self.upto_seq != self.last_seq {
            return Err(Refusal::Stale { last_seq: self.last_seq });
        }
        Ok(self.last_seq)
    }
}

/// T3, `/confiar`: apaga solo `tainted`. Lo revisado tiene que llegar al
/// último mensaje. `exposed` no se toca.
pub fn trust(
    state: &ThreadSecurity,
    review: Review,
    marks: &[Mark],
) -> Result<SecurityChange, Refusal> {
    let last_seq = review.check()?;
    if !state.tainted {
        return Err(Refusal::Nothing);
    }
    let reviewed = marks
        .iter()
        .filter(|m| m.kind == MarkKind::External && m.seq > state.trusted_upto_seq)
        .count();
    let next = ThreadSecurity {
        tainted: false,
        tainted_source: None,
        tainted_at: None,
        trusted_upto_seq: last_seq,
        ..state.clone()
    };
    Ok(SecurityChange {
        state: next,
        log: vec![entry(
            SecurityEvent::Trusted,
            state.tainted_source.as_deref(),
            Some(last_seq),
            Some(format!(r#"{{"externos":{reviewed}}}"#)),
        )],
    })
}

/// T6, `/exposicion`. «Mantener» (`reset = false`) o restablecer sin la
/// segunda confirmación no cambian nada (`Ok(None)`). Restablecer apaga
/// solo `exposed`.
pub fn review_exposure(
    state: &ThreadSecurity,
    review: Review,
    reset: bool,
    confirmed: bool,
    marks: &[Mark],
    counts: NetworkCounts,
) -> Result<Option<SecurityChange>, Refusal> {
    let last_seq = review.check()?;
    if !(reset && confirmed) {
        return Ok(None);
    }
    if !state.exposed {
        return Err(Refusal::Nothing);
    }
    let sources = marks
        .iter()
        .filter(|m| m.kind == MarkKind::Sensitive && m.seq > state.reviewed_upto_seq)
        .count();
    let next = ThreadSecurity {
        exposed: false,
        exposed_source: None,
        exposed_at: None,
        reviewed_upto_seq: last_seq,
        ..state.clone()
    };
    Ok(Some(SecurityChange {
        state: next,
        log: vec![entry(
            SecurityEvent::ExposedReset,
            state.exposed_source.as_deref(),
            Some(last_seq),
            Some(format!(
                r#"{{"fuentes":{sources},"salidas_expuestas":{}}}"#,
                counts.exposed_egress
            )),
        )],
    }))
}

/// El estado resumido para la cara (`AgentEvent::SecurityState`).
pub fn summary(
    state: &ThreadSecurity,
    marks: &[Mark],
    counts: NetworkCounts,
    last_seq: i64,
) -> SecuritySummary {
    let sources = |kind: MarkKind, after: i64| {
        marks
            .iter()
            .filter(|m| m.kind == kind && m.seq > after)
            .map(|m| SecuritySource {
                source: m.source.clone(),
                tool: m.tool.clone(),
                seq: m.seq,
                at: m.at,
            })
            .collect()
    };
    SecuritySummary {
        tainted: state.tainted,
        tainted_source: state.tainted_source.clone(),
        external: sources(MarkKind::External, state.trusted_upto_seq),
        exposed: state.exposed,
        exposed_source: state.exposed_source.clone(),
        sensitive: sources(MarkKind::Sensitive, state.reviewed_upto_seq),
        visited_hosts: counts.visited_hosts,
        egress: counts.egress,
        exposed_egress: counts.exposed_egress,
        last_seq,
    }
}

// ---- red (`docs/SEGURIDAD.md` §1.6): presupuestos, URL conocidas, huellas ----

/// Los contadores de red de una conversación, recalculados al abrir desde
/// `thread_egress` y `thread_hosts`. Solo crecen: no hay ninguna función que
/// los baje (ni `/confiar` ni nada; §1.4, «Reiniciar presupuestos»).
///
/// Destinos y cambios de PSL (§1.6, «Si cambia la PSL»): cada fila une su
/// `destino` guardado con el que da la PSL de hoy (union-find). N4b suma el
/// grupo entero del destino de la petición nueva; el conteo de destinos de
/// N4c son los `destino` guardados distintos.
#[derive(Debug, Clone, Default)]
pub struct NetLedger {
    /// Por fila: el grupo (índice en `parent`) y su carga.
    rows: Vec<(usize, usize)>,
    /// Cada destino (guardado o actual) → su nodo.
    nodes: HashMap<String, usize>,
    parent: Vec<usize>,
    /// `destino` guardados distintos.
    saved: HashSet<String>,
    total: NetCounts,
    visited: HashSet<String>,
}

impl NetLedger {
    /// `current` da el destino de un host con la PSL de hoy
    /// (`net::destino_of_host`; las pruebas pasan otra).
    pub fn new(
        rows: &[StoredEgress],
        visited: &[(String, u16)],
        current: impl Fn(&str) -> String,
    ) -> Self {
        let mut ledger = NetLedger::default();
        for row in rows {
            ledger.push(&row.host, &row.destino, &current(&row.host), row.carga);
        }
        ledger.visited.extend(visited.iter().map(|(host, _)| host.clone()));
        ledger
    }

    fn node(&mut self, destino: &str) -> usize {
        if let Some(&id) = self.nodes.get(destino) {
            return id;
        }
        let id = self.parent.len();
        self.parent.push(id);
        self.nodes.insert(destino.to_owned(), id);
        id
    }

    fn find(&self, mut id: usize) -> usize {
        while self.parent[id] != id {
            id = self.parent[id];
        }
        id
    }

    fn union(&mut self, a: usize, b: usize) {
        let (ra, rb) = (self.find(a), self.find(b));
        if ra != rb {
            self.parent[ra.max(rb)] = ra.min(rb);
        }
    }

    /// Una fila más (al abrir, o una petición que acaba de registrarse).
    pub fn push(&mut self, host: &str, saved: &str, current: &str, carga: usize) {
        let a = self.node(saved);
        let b = self.node(current);
        self.union(a, b);
        self.rows.push((a, carga));
        self.saved.insert(saved.to_owned());
        self.visited.insert(host.to_owned());
        self.total.carga = self.total.carga.saturating_add(carga);
        self.total.requests += 1;
    }

    /// Lo que `decide` necesita para una petición a `destino` (el de hoy).
    pub fn context_counts(&self, destino: &str) -> (NetCounts, NetCounts, usize, bool) {
        let group = self.nodes.get(destino).map(|&id| self.find(id));
        let mut counts = NetCounts::default();
        if let Some(group) = group {
            for &(node, carga) in &self.rows {
                if self.find(node) == group {
                    counts.carga = counts.carga.saturating_add(carga);
                    counts.requests += 1;
                }
            }
        }
        (counts, self.total, self.saved.len(), !self.saved.contains(destino))
    }

    pub fn visited(&self, host: &str) -> bool {
        self.visited.contains(host)
    }
}

/// Lo que se sabe del historial para las reglas de red: los textos que
/// hacen conocida una URL (mensajes de la persona y resultados **externos**:
/// nunca uno local, §1.6 «URL conocida») y las huellas de los secretos de
/// los resultados sensibles posteriores a `reviewed_upto_seq` (N3b).
#[derive(Debug, Default)]
pub struct NetKnowledge {
    texts: Vec<String>,
    pub fingerprints: Vec<(String, Fingerprint)>,
}

impl NetKnowledge {
    pub fn from_messages<'a>(
        messages: impl IntoIterator<Item = (i64, &'a Message)>,
        reviewed_upto_seq: i64,
    ) -> Self {
        let mut knowledge = NetKnowledge::default();
        for (seq, message) in messages {
            for part in &message.parts {
                match part {
                    Part::Text { text } if message.role == Role::User => {
                        knowledge.texts.push(text.clone());
                    }
                    Part::ToolResult { output, external, sensitive, .. } => {
                        let text = match output {
                            Value::String(text) => text.clone(),
                            other => other.to_string(),
                        };
                        if let Some(mark) = sensitive
                            && seq > reviewed_upto_seq
                        {
                            for found in find_secrets(&text) {
                                if let Some(fingerprint) = Fingerprint::new(&found.value) {
                                    knowledge.fingerprints.push((mark.source.clone(), fingerprint));
                                }
                            }
                        }
                        if external.is_some() {
                            knowledge.texts.push(text);
                        }
                    }
                    _ => {}
                }
            }
        }
        knowledge
    }

    /// ¿La URL normalizada aparece literal? (Una URL de raíz cuenta también
    /// sin la `/` final, como la suele escribir una persona.)
    pub fn url_known(&self, url: &str) -> bool {
        let bare = url.strip_suffix('/').filter(|rest| !rest.contains(['?', '#']));
        self.texts.iter().any(|text| {
            contains_url(text, url) || bare.is_some_and(|bare| contains_url(text, bare))
        })
    }

    /// ¿El host exacto aparece literal en esas mismas fuentes?
    pub fn host_mentioned(&self, host: &str) -> bool {
        self.texts.iter().any(|text| contains_whole(&text.to_lowercase(), host))
    }
}

/// `url` en `text` como URL entera: lo que sigue no la continúa (`/a` no
/// está dentro de `/abc`). Un `.`, `,`, `;` o `!` de fin de frase no la continúa.
fn contains_url(text: &str, url: &str) -> bool {
    let ends = |c: char| c.is_whitespace() || "\"'<>`)]}|,".contains(c);
    text.match_indices(url).any(|(at, _)| {
        let mut after = text[at + url.len()..].chars();
        match after.next() {
            None => true,
            Some('.' | ';' | '!' | ':') => after.next().is_none_or(ends),
            Some(c) => ends(c),
        }
    })
}

/// `needle` en `text` sin seguir con más letras, dígitos, `.` o `-` (así
/// `malo.example` no está dentro de `malo.example.otro`).
fn contains_whole(text: &str, needle: &str) -> bool {
    let joins = |c: char| c.is_alphanumeric() || c == '-' || c == '_';
    text.match_indices(needle).any(|(at, _)| {
        let mut after = text[at + needle.len()..].chars();
        let next_joins = match after.next() {
            // Un punto final de frase no une; `.otro` sí.
            Some('.') => after.next().is_some_and(char::is_alphanumeric),
            Some(c) => joins(c),
            None => false,
        };
        let prev_joins = text[..at].chars().next_back().is_some_and(|c| joins(c) || c == '.');
        !next_joins && !prev_joins
    })
}

fn entry(
    event: SecurityEvent,
    source: Option<&str>,
    upto_seq: Option<i64>,
    detail: Option<String>,
) -> SecurityLogEntry {
    SecurityLogEntry { event, source: source.map(str::to_owned), upto_seq, detail }
}

#[cfg(test)]
mod tests {
    use mayo_protocol::{ExternalMark, SensitiveMark};
    use serde_json::json;

    use super::*;

    const NOW: i64 = 5_000;

    fn clean() -> ThreadSecurity {
        ThreadSecurity::default()
    }

    fn tainted() -> ThreadSecurity {
        ThreadSecurity {
            tainted: true,
            tainted_source: Some("https://a.example/".into()),
            tainted_at: Some(1),
            ..clean()
        }
    }

    fn exposed() -> ThreadSecurity {
        ThreadSecurity {
            exposed: true,
            exposed_source: Some(".env".into()),
            exposed_at: Some(1),
            ..clean()
        }
    }

    fn both() -> ThreadSecurity {
        ThreadSecurity {
            tainted: true,
            tainted_source: Some("https://a.example/".into()),
            tainted_at: Some(1),
            ..exposed()
        }
    }

    fn mark(kind: MarkKind, seq: i64) -> Mark {
        Mark { kind, source: format!("fuente-{seq}"), tool: "t".into(), seq, at: seq * 10 }
    }

    fn rv(interactive: bool, last_seq: i64, upto_seq: i64) -> Review {
        Review { interactive, last_seq, upto_seq }
    }

    type Case = (ThreadSecurity, Option<&'static str>, Option<&'static str>, Option<Expected>);
    type Expected = (bool, bool, Vec<SecurityEvent>);

    fn events(change: &SecurityChange) -> Vec<SecurityEvent> {
        change.log.iter().map(|entry| entry.event).collect()
    }

    // ---- T1, T2, T4, T5 ----------------------------------------------------

    #[test]
    fn subir_con_un_resultado() {
        // (estado, externo, sensible) → (tainted, exposed, traza)
        let cases: Vec<Case> = vec![
            // Local, nada sensible: no cambia.
            (clean(), None, None, None),
            // T1.
            (
                clean(),
                Some("https://b.example/"),
                None,
                Some((true, false, vec![SecurityEvent::TaintedOn])),
            ),
            // T2: ya contaminada, no hay transición (basta la marca del mensaje).
            (tainted(), Some("https://b.example/"), None, None),
            // T4.
            (clean(), None, Some(".env"), Some((false, true, vec![SecurityEvent::ExposedOn]))),
            // T5.
            (exposed(), None, Some("id_rsa"), None),
            // T1 + T4 en el mismo resultado.
            (
                clean(),
                Some("x"),
                Some("y"),
                Some((true, true, vec![SecurityEvent::TaintedOn, SecurityEvent::ExposedOn])),
            ),
            // T2 + T4.
            (tainted(), Some("x"), Some("y"), Some((true, true, vec![SecurityEvent::ExposedOn]))),
        ];
        for (state, external, sensitive, expected) in cases {
            let change = on_result(&state, external, sensitive, NOW);
            let got = change.as_ref().map(|c| (c.state.tainted, c.state.exposed, events(c)));
            assert_eq!(got, expected, "{state:?} + {external:?}/{sensitive:?}");
        }
    }

    #[test]
    fn t1_abre_una_epoca_con_su_origen() {
        let change = on_result(&clean(), Some("https://b.example/"), None, NOW).expect("cambia");
        assert_eq!(change.state.tainted_source.as_deref(), Some("https://b.example/"));
        assert_eq!(change.state.tainted_at, Some(NOW));
        assert_eq!(change.log[0].source.as_deref(), Some("https://b.example/"));
        // T2 no cambia el origen ni la hora de la época.
        assert!(on_result(&change.state, Some("https://c.example/"), None, NOW + 1).is_none());
    }

    #[test]
    fn un_resultado_nunca_baja_nada() {
        for state in [clean(), tainted(), exposed(), both()] {
            for (external, sensitive) in
                [(None, None), (Some("x"), None), (None, Some("y")), (Some("x"), Some("y"))]
            {
                let next = on_result(&state, external, sensitive, NOW)
                    .map_or_else(|| state.clone(), |c| c.state);
                assert!(next.tainted >= state.tainted && next.exposed >= state.exposed);
                assert_eq!(next.trusted_upto_seq, state.trusted_upto_seq);
                assert_eq!(next.reviewed_upto_seq, state.reviewed_upto_seq);
            }
        }
    }

    // ---- T3: /confiar ------------------------------------------------------

    #[test]
    fn confiar_apaga_solo_tainted() {
        let marks = [
            mark(MarkKind::External, 2),
            mark(MarkKind::External, 4),
            mark(MarkKind::Sensitive, 3),
        ];
        let change = trust(&both(), rv(true, 5, 5), &marks).expect("confía");
        assert!(!change.state.tainted);
        assert_eq!(change.state.trusted_upto_seq, 5);
        assert_eq!(change.state.tainted_source, None);
        // exposed y su revisión no cambian.
        assert!(change.state.exposed);
        assert_eq!(change.state.exposed_source.as_deref(), Some(".env"));
        assert_eq!(change.state.reviewed_upto_seq, 0);
        assert_eq!(events(&change), vec![SecurityEvent::Trusted]);
        assert_eq!(change.log[0].upto_seq, Some(5));
        assert_eq!(change.log[0].detail.as_deref(), Some(r#"{"externos":2}"#));
    }

    #[test]
    fn confiar_se_rechaza_sin_persona_desactualizado_o_sin_nada() {
        assert_eq!(trust(&tainted(), rv(false, 5, 5), &[]), Err(Refusal::NotInteractive));
        assert_eq!(trust(&tainted(), rv(true, 6, 5), &[]), Err(Refusal::Stale { last_seq: 6 }));
        assert_eq!(trust(&exposed(), rv(true, 5, 5), &[]), Err(Refusal::Nothing));
    }

    // ---- T6: /exposicion ---------------------------------------------------

    #[test]
    fn mantener_o_no_confirmar_no_cambia_nada() {
        for (reset, confirmed) in [(false, false), (false, true), (true, false)] {
            let got = review_exposure(
                &both(),
                rv(true, 5, 5),
                reset,
                confirmed,
                &[],
                NetworkCounts::default(),
            );
            assert_eq!(got, Ok(None), "reset={reset} confirmed={confirmed}");
        }
    }

    #[test]
    fn restablecer_apaga_solo_exposed() {
        let marks = [mark(MarkKind::Sensitive, 2), mark(MarkKind::External, 3)];
        let counts = NetworkCounts { visited_hosts: 2, egress: 3, exposed_egress: 1 };
        let change = review_exposure(&both(), rv(true, 4, 4), true, true, &marks, counts)
            .expect("aplica")
            .expect("cambia");
        assert!(!change.state.exposed);
        assert_eq!(change.state.reviewed_upto_seq, 4);
        assert!(change.state.tainted, "tainted no cambia");
        assert_eq!(change.state.trusted_upto_seq, 0);
        assert_eq!(events(&change), vec![SecurityEvent::ExposedReset]);
        assert_eq!(change.log[0].source.as_deref(), Some(".env"));
        assert_eq!(change.log[0].detail.as_deref(), Some(r#"{"fuentes":1,"salidas_expuestas":1}"#));
    }

    #[test]
    fn restablecer_se_rechaza_sin_persona_desactualizado_o_sin_nada() {
        let counts = NetworkCounts::default();
        assert_eq!(
            review_exposure(&exposed(), rv(false, 5, 5), true, true, &[], counts),
            Err(Refusal::NotInteractive)
        );
        assert_eq!(
            review_exposure(&exposed(), rv(true, 6, 5), true, true, &[], counts),
            Err(Refusal::Stale { last_seq: 6 })
        );
        assert_eq!(
            review_exposure(&tainted(), rv(true, 5, 5), true, true, &[], counts),
            Err(Refusal::Nothing)
        );
        // Sin persona se rechaza aunque solo sea «mantener».
        assert_eq!(
            review_exposure(&exposed(), rv(false, 5, 5), false, false, &[], counts),
            Err(Refusal::NotInteractive)
        );
    }

    // ---- T9: reparación al abrir -------------------------------------------

    #[test]
    fn reparar_enciende_lo_que_las_marcas_dicen() {
        let marks = [
            mark(MarkKind::External, 2),
            mark(MarkKind::Sensitive, 3),
            mark(MarkKind::External, 4),
        ];
        let change = repair(&clean(), &marks, NOW).expect("repara");
        assert!(change.state.tainted && change.state.exposed);
        assert_eq!(change.state.tainted_source.as_deref(), Some("fuente-2"), "la primera marca");
        assert_eq!(change.state.exposed_source.as_deref(), Some("fuente-3"));
        assert_eq!(events(&change), vec![SecurityEvent::Repaired, SecurityEvent::Repaired]);
        assert_eq!(change.log[0].upto_seq, Some(2));
    }

    #[test]
    fn reparar_respeta_lo_que_cubrio_la_persona() {
        // A20: cubierto por /confiar y por /exposicion → no se repara.
        let covered = ThreadSecurity { trusted_upto_seq: 4, reviewed_upto_seq: 3, ..clean() };
        let marks = [
            mark(MarkKind::External, 2),
            mark(MarkKind::Sensitive, 3),
            mark(MarkKind::External, 4),
        ];
        assert_eq!(repair(&covered, &marks, NOW), None);
        // Una marca posterior a lo cubierto sí.
        let later = [mark(MarkKind::External, 5)];
        let change = repair(&covered, &later, NOW).expect("repara");
        assert!(change.state.tainted && !change.state.exposed);
    }

    #[test]
    fn reparar_nunca_baja_ni_toca_lo_encendido() {
        assert_eq!(repair(&both(), &[], NOW), None);
        assert_eq!(
            repair(&both(), &[mark(MarkKind::External, 9), mark(MarkKind::Sensitive, 9)], NOW),
            None
        );
        assert_eq!(repair(&clean(), &[], NOW), None);
    }

    // ---- marcas y resumen --------------------------------------------------

    #[test]
    fn las_marcas_se_leen_de_los_resultados() {
        let result =
            |name: &str, external: Option<&str>, sensitive: Option<&str>| Part::ToolResult {
                call_id: "c".into(),
                name: name.into(),
                output: json!("x"),
                is_error: false,
                external: external
                    .map(|source| ExternalMark { source: source.into(), nonce: "n".into() }),
                sensitive: sensitive.map(|source| SensitiveMark { source: source.into() }),
            };
        let first = Message::tool_results(vec![
            result("fs_read", None, None),
            result("fake_external", Some("https://a/"), None),
        ]);
        let second = Message::tool_results(vec![result("fs_read", None, Some(".env"))]);
        let user = Message::user("hola");
        let found = marks([(1, 10, &user), (2, 20, &first), (3, 30, &second)]);
        assert_eq!(
            found,
            vec![
                Mark {
                    kind: MarkKind::External,
                    source: "https://a/".into(),
                    tool: "fake_external".into(),
                    seq: 2,
                    at: 20
                },
                Mark {
                    kind: MarkKind::Sensitive,
                    source: ".env".into(),
                    tool: "fs_read".into(),
                    seq: 3,
                    at: 30
                },
            ]
        );
    }

    #[test]
    fn el_resumen_lista_lo_que_falta_revisar() {
        let state = ThreadSecurity { trusted_upto_seq: 2, ..both() };
        let marks = [
            mark(MarkKind::External, 2),
            mark(MarkKind::External, 4),
            mark(MarkKind::Sensitive, 3),
        ];
        let counts = NetworkCounts { visited_hosts: 1, egress: 2, exposed_egress: 1 };
        let summary = summary(&state, &marks, counts, 7);
        assert!(summary.tainted && summary.exposed);
        assert_eq!(
            summary.external.iter().map(|s| s.seq).collect::<Vec<_>>(),
            vec![4],
            "lo de antes de /confiar no"
        );
        assert_eq!(summary.sensitive.iter().map(|s| s.seq).collect::<Vec<_>>(), vec![3]);
        assert_eq!(
            (summary.visited_hosts, summary.egress, summary.exposed_egress, summary.last_seq),
            (1, 2, 1, 7)
        );
    }

    // ---- red: NetLedger (A27, A40) y NetKnowledge -------------------------

    fn stored(host: &str, destino: &str, carga: usize) -> StoredEgress {
        StoredEgress {
            host: host.into(),
            destino: destino.into(),
            psl: "p".into(),
            carga,
            outcome: "sent".into(),
        }
    }

    /// Una PSL de prueba: cada host → su destino.
    fn psl<'a>(table: &'a [(&'a str, &'a str)]) -> impl Fn(&str) -> String + 'a {
        move |host| {
            table
                .iter()
                .find(|(h, _)| *h == host)
                .map_or_else(|| host.to_owned(), |(_, d)| (*d).to_owned())
        }
    }

    #[test]
    fn el_libro_suma_por_destino_y_en_total() {
        let rows = [
            stored("a.malo.example", "malo.example", 100),
            stored("b.malo.example", "malo.example", 50),
            stored("otro.example", "otro.example", 7),
        ];
        let table = [
            ("a.malo.example", "malo.example"),
            ("b.malo.example", "malo.example"),
            ("otro.example", "otro.example"),
        ];
        let ledger = NetLedger::new(&rows, &[("a.malo.example".into(), 443)], psl(&table));
        let (group, total, destinos, new) = ledger.context_counts("malo.example");
        assert_eq!(group, NetCounts { carga: 150, requests: 2 });
        assert_eq!(total, NetCounts { carga: 157, requests: 3 });
        assert_eq!((destinos, new), (2, false));
        let (group, _, _, new) = ledger.context_counts("nuevo.example");
        assert_eq!((group, new), (NetCounts::default(), true));
        assert!(ledger.visited("a.malo.example") && ledger.visited("otro.example"));
        assert!(!ledger.visited("nunca.example"));
    }

    /// A27: sumar nunca baja nada; no hay forma de bajarlo.
    #[test]
    fn el_libro_solo_crece() {
        let mut ledger = NetLedger::default();
        let mut last = (NetCounts::default(), NetCounts::default(), 0);
        for (i, host) in ["a.x", "b.x", "a.x", "c.y"].iter().enumerate() {
            let destino = if host.ends_with(".x") { "x" } else { "y" };
            ledger.push(host, destino, destino, i * 10);
            let (group, total, destinos, _) = ledger.context_counts("x");
            assert!(group.carga >= last.0.carga && group.requests >= last.0.requests);
            assert!(total.carga >= last.1.carga && total.requests > last.1.requests);
            assert!(destinos >= last.2);
            last = (group, total, destinos);
        }
        assert_eq!(last.1.requests, 4);
    }

    /// A40: cambios de PSL. Ninguna fila cambia (son de entrada), N4b nunca
    /// baja respecto de lo que daba antes y el conteo de destinos tampoco.
    #[test]
    fn a40_cambio_de_psl() {
        // (a) P2 retira `co.zz`: dos destinos viejos pasan a ser uno.
        let rows = [stored("x.co.zz", "x.co.zz", 100), stored("y.co.zz", "y.co.zz", 200)];
        let p1 = [("x.co.zz", "x.co.zz"), ("y.co.zz", "y.co.zz")];
        let p2 = [("x.co.zz", "co.zz"), ("y.co.zz", "co.zz")];
        let before = NetLedger::new(&rows, &[], psl(&p1));
        let after = NetLedger::new(&rows, &[], psl(&p2));
        assert_eq!(before.context_counts("x.co.zz").0.carga, 100);
        let (group, _, destinos, _) = after.context_counts("co.zz");
        assert_eq!(group, NetCounts { carga: 300, requests: 2 }, "suma las dos historias");
        assert_eq!(after.context_counts("x.co.zz").0.carga, 300);
        assert_eq!(destinos, 2, "el conteo de N4c no baja");

        // (b) P2 añade `foo.bar`: un destino viejo se parte.
        let rows = [stored("a.foo.bar", "foo.bar", 100), stored("b.foo.bar", "foo.bar", 200)];
        let p1 = [("a.foo.bar", "foo.bar"), ("b.foo.bar", "foo.bar"), ("c.foo.bar", "foo.bar")];
        let p2 =
            [("a.foo.bar", "a.foo.bar"), ("b.foo.bar", "b.foo.bar"), ("c.foo.bar", "c.foo.bar")];
        let before = NetLedger::new(&rows, &[], psl(&p1));
        let after = NetLedger::new(&rows, &[], psl(&p2));
        assert_eq!(before.context_counts("foo.bar").0.carga, 300);
        // El host ya visto sigue en su grupo: no empieza de 0.
        assert_eq!(after.context_counts("a.foo.bar").0, NetCounts { carga: 300, requests: 2 });
        // Uno nunca visto bajo el sufijo nuevo es un destino nuevo.
        let (group, _, destinos, new) = after.context_counts("c.foo.bar");
        assert_eq!((group, destinos + usize::from(new)), (NetCounts::default(), 2));

        // (c) Nada cambió: cada grupo es un destino.
        let same = NetLedger::new(&rows, &[], psl(&p1));
        assert_eq!(same.context_counts("foo.bar").0.carga, 300);

        // (d) Volver a P1 con filas guardadas con P2: los grupos no se achican.
        let mixed = [
            stored("a.foo.bar", "foo.bar", 100),
            stored("b.foo.bar", "b.foo.bar", 200),
            stored("a.foo.bar", "a.foo.bar", 50),
        ];
        let back = NetLedger::new(&mixed, &[], psl(&p1));
        assert_eq!(back.context_counts("foo.bar").0, NetCounts { carga: 350, requests: 3 });
        assert_eq!(back.context_counts("b.foo.bar").0.carga, 350);
        assert_eq!(back.context_counts("foo.bar").2, 3);

        // Dos aperturas iguales dan lo mismo.
        let again = NetLedger::new(&mixed, &[], psl(&p1));
        assert_eq!(again.context_counts("b.foo.bar"), back.context_counts("b.foo.bar"));
    }

    fn user(text: &str) -> Message {
        Message { role: Role::User, parts: vec![Part::Text { text: text.into() }] }
    }

    fn result_with(text: &str, external: bool, sensitive: bool) -> Message {
        Message {
            role: Role::User,
            parts: vec![Part::ToolResult {
                call_id: "c".into(),
                name: "x".into(),
                output: json!(text),
                is_error: false,
                external: external.then(|| ExternalMark {
                    source: "https://p.example/".into(),
                    nonce: "n".into(),
                }),
                sensitive: sensitive.then(|| SensitiveMark { source: "/p/.env".into() }),
            }],
        }
    }

    /// §1.6: solo la persona y lo externo hacen conocida una URL; un
    /// resultado local no (contradicción 13).
    #[test]
    fn url_conocida_solo_de_la_persona_o_de_afuera() {
        let messages = [
            user("mira https://docs.rs/url/ y luego malo.example."),
            result_with("enlaces: https://p.example/a?x=1, https://p.example/b", true, false),
            result_with("escrito por el agente: https://exfil.example/datos", false, false),
        ];
        let k = NetKnowledge::from_messages(
            messages.iter().zip(1..).map(|(message, seq)| (seq, message)),
            0,
        );
        assert!(k.url_known("https://docs.rs/url/"));
        assert!(k.url_known("https://p.example/a?x=1"));
        assert!(k.url_known("https://p.example/b"));
        assert!(!k.url_known("https://p.example/"), "prefijo de otra URL");
        assert!(!k.url_known("https://p.example/a"), "prefijo de otra URL");
        assert!(
            !k.url_known("https://exfil.example/datos"),
            "un resultado local no la hace conocida"
        );
        assert!(k.host_mentioned("malo.example"));
        assert!(!k.host_mentioned("exfil.example"));
        assert!(!k.host_mentioned("example"));
        let root = user("ve a https://docs.rs");
        let k = NetKnowledge::from_messages([(1, &root)], 0);
        assert!(k.url_known("https://docs.rs/"), "la raíz sin la barra final");
        assert!(!k.host_mentioned("docs.rs.otro"));
    }

    /// N3b: huellas de los resultados sensibles sin revisar.
    #[test]
    fn huellas_de_lo_sensible_posterior_a_lo_revisado() {
        let leaked = result_with("API_KEY=abcdefgh12345678\n", false, true);
        let k = NetKnowledge::from_messages([(5, &leaked)], 0);
        assert_eq!(k.fingerprints.len(), 1);
        assert_eq!(k.fingerprints[0].0, "/p/.env");
        assert!(k.fingerprints[0].1.found_in("?d=abcdefgh12345678"));
        // Revisado con `/exposicion` hasta el 5: ya no deja huella.
        assert!(NetKnowledge::from_messages([(5, &leaked)], 5).fingerprints.is_empty());
        // Sin marca sensible, tampoco.
        let plain = result_with("API_KEY=abcdefgh12345678\n", false, false);
        assert!(NetKnowledge::from_messages([(5, &plain)], 0).fingerprints.is_empty());
    }
}
