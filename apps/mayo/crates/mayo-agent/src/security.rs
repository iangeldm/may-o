//! El modelo de estados de seguridad (`docs/FASE5.md` §1.4), puro: sin
//! store, sin reloj, sin canales. Cada función recibe el estado actual y lo
//! que pasó, y devuelve el cambio que el motor guarda (estado nuevo + traza)
//! o nada si no cambia.
//!
//! Lo que **no** existe aquí, a propósito: ninguna función baja `tainted` o
//! `exposed` salvo [`trust`] (T3) y [`review_exposure`] (T6), y las dos
//! exigen una persona delante. No hay vencimientos, ni nada que dependa de
//! compactar, ni camino desde una herramienta.
//!
//! T7/T8 (`thread_hosts`, `thread_egress`) llegan con las herramientas de
//! red (SPEC 12). T10 es borrar la conversación (`ON DELETE CASCADE`).

use std::fmt;

use mayo_protocol::{Message, Part, SecuritySource, SecuritySummary};
use mayo_store::{NetworkCounts, SecurityChange, SecurityEvent, SecurityLogEntry, ThreadSecurity};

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
}
