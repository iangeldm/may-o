//! El estado de seguridad de cada conversación (`docs/FASE5.md` §1.4).
//!
//! El store no decide nada: guarda el estado que le da el motor y su fila de
//! traza en la misma transacción (ninguna transición sin traza), y lo lee
//! sin suponer nunca que una conversación está limpia.

use rusqlite::{OptionalExtension, Transaction, params};

use crate::{Store, StoreError, now_ms};

/// Las columnas de seguridad de `threads`.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct ThreadSecurity {
    /// El modelo vio contenido externo.
    pub tainted: bool,
    /// El origen del primer contenido externo de la época.
    pub tainted_source: Option<String>,
    /// Cuándo empezó la época (milisegundos desde 1970).
    pub tainted_at: Option<i64>,
    /// Hasta qué mensaje cubrió el último `/confiar`.
    pub trusted_upto_seq: i64,
    /// El modelo vio algo potencialmente sensible.
    pub exposed: bool,
    /// La primera ruta o comando sensible de la época.
    pub exposed_source: Option<String>,
    pub exposed_at: Option<i64>,
    /// Hasta qué mensaje cubrió la última revisión de `/exposicion`.
    pub reviewed_upto_seq: i64,
}

/// Qué transición deja la fila de traza.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum SecurityEvent {
    /// T1: `tainted` 0 → 1.
    TaintedOn,
    /// T4: `exposed` 0 → 1.
    ExposedOn,
    /// T3: `/confiar`.
    Trusted,
    /// T6: `/exposicion` → restablecer.
    ExposedReset,
    /// T9: reparación al abrir.
    Repaired,
}

impl SecurityEvent {
    pub fn as_str(self) -> &'static str {
        match self {
            SecurityEvent::TaintedOn => "tainted_on",
            SecurityEvent::ExposedOn => "exposed_on",
            SecurityEvent::Trusted => "trusted",
            SecurityEvent::ExposedReset => "exposed_reset",
            SecurityEvent::Repaired => "repaired",
        }
    }

    fn parse(text: &str) -> Result<Self, StoreError> {
        Ok(match text {
            "tainted_on" => SecurityEvent::TaintedOn,
            "exposed_on" => SecurityEvent::ExposedOn,
            "trusted" => SecurityEvent::Trusted,
            "exposed_reset" => SecurityEvent::ExposedReset,
            "repaired" => SecurityEvent::Repaired,
            other => return Err(StoreError::Corrupt(format!("evento desconocido: {other}"))),
        })
    }
}

/// Una fila de traza por escribir (la hora la pone el store al guardarla).
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct SecurityLogEntry {
    pub event: SecurityEvent,
    pub source: Option<String>,
    pub upto_seq: Option<i64>,
    /// JSON corto; nunca el contenido de un secreto.
    pub detail: Option<String>,
}

/// Una fila de traza guardada.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct SecurityLogRow {
    pub at: i64,
    pub event: SecurityEvent,
    pub source: Option<String>,
    pub upto_seq: Option<i64>,
    pub detail: Option<String>,
}

/// Un cambio de estado: el estado nuevo completo y su traza. Lo calcula el
/// motor; el store solo lo escribe entero o nada.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct SecurityChange {
    pub state: ThreadSecurity,
    pub log: Vec<SecurityLogEntry>,
}

/// Lo que salió de una conversación, contado (`thread_hosts`, `thread_egress`).
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub struct NetworkCounts {
    pub visited_hosts: u32,
    pub egress: u32,
    /// Peticiones que salieron con `exposed` encendido.
    pub exposed_egress: u32,
}

/// Dónde falla a propósito un `Store` de prueba («Si falla una escritura»).
#[cfg(any(test, feature = "testing"))]
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum FailPoint {
    /// Guardar un mensaje.
    MessageInsert,
    /// Guardar una fila de `thread_security_log`.
    SecurityLogInsert,
}

impl Store {
    /// El estado de seguridad de una conversación. Si no existe o algo no se
    /// entiende, es un error: nunca se asume limpia.
    pub fn security(&self, thread_id: &str) -> Result<ThreadSecurity, StoreError> {
        let row = self
            .conn()
            .query_row(
                "SELECT tainted, tainted_source, tainted_at, trusted_upto_seq,
                        exposed, exposed_source, exposed_at, reviewed_upto_seq
                 FROM threads WHERE id = ?1",
                [thread_id],
                |row| {
                    Ok((
                        row.get::<_, i64>(0)?,
                        row.get::<_, Option<String>>(1)?,
                        row.get::<_, Option<i64>>(2)?,
                        row.get::<_, i64>(3)?,
                        row.get::<_, i64>(4)?,
                        row.get::<_, Option<String>>(5)?,
                        row.get::<_, Option<i64>>(6)?,
                        row.get::<_, i64>(7)?,
                    ))
                },
            )
            .optional()?;
        let Some((
            tainted,
            tainted_source,
            tainted_at,
            trusted,
            exposed,
            exposed_source,
            exposed_at,
            reviewed,
        )) = row
        else {
            return Err(StoreError::NoThread(thread_id.to_owned()));
        };
        Ok(ThreadSecurity {
            tainted: flag(tainted, "tainted")?,
            tainted_source,
            tainted_at,
            trusted_upto_seq: trusted,
            exposed: flag(exposed, "exposed")?,
            exposed_source,
            exposed_at,
            reviewed_upto_seq: reviewed,
        })
    }

    /// Escribe un cambio de estado sin mensaje (T3, T6, T9) con su traza, en
    /// una transacción. Si falla, nada cambió.
    pub fn apply_security(
        &self,
        thread_id: &str,
        change: &SecurityChange,
    ) -> Result<(), StoreError> {
        let mut conn = self.conn();
        let transaction = conn.transaction()?;
        write_change(&transaction, thread_id, change, now_ms())?;
        transaction.commit()?;
        Ok(())
    }

    /// La traza de seguridad de una conversación, en orden.
    pub fn security_log(&self, thread_id: &str) -> Result<Vec<SecurityLogRow>, StoreError> {
        let conn = self.conn();
        let mut statement = conn.prepare(
            "SELECT at, event, source, upto_seq, detail FROM thread_security_log
             WHERE thread_id = ?1 ORDER BY rowid",
        )?;
        let rows = statement
            .query_map([thread_id], |row| {
                Ok((
                    row.get::<_, i64>(0)?,
                    row.get::<_, String>(1)?,
                    row.get::<_, Option<String>>(2)?,
                    row.get::<_, Option<i64>>(3)?,
                    row.get::<_, Option<String>>(4)?,
                ))
            })?
            .collect::<Result<Vec<_>, _>>()?;
        rows.into_iter()
            .map(|(at, event, source, upto_seq, detail)| {
                Ok(SecurityLogRow {
                    at,
                    event: SecurityEvent::parse(&event)?,
                    source,
                    upto_seq,
                    detail,
                })
            })
            .collect()
    }

    /// Cuánto salió de una conversación (para `SecurityState`).
    pub fn network_counts(&self, thread_id: &str) -> Result<NetworkCounts, StoreError> {
        let conn = self.conn();
        let visited: i64 = conn.query_row(
            "SELECT COUNT(*) FROM thread_hosts WHERE thread_id = ?1",
            [thread_id],
            |row| row.get(0),
        )?;
        let (egress, exposed): (i64, i64) = conn.query_row(
            "SELECT COUNT(*), COALESCE(SUM(exposed), 0) FROM thread_egress WHERE thread_id = ?1",
            [thread_id],
            |row| Ok((row.get(0)?, row.get(1)?)),
        )?;
        let count = |n: i64| u32::try_from(n).unwrap_or(u32::MAX);
        Ok(NetworkCounts {
            visited_hosts: count(visited),
            egress: count(egress),
            exposed_egress: count(exposed),
        })
    }

    /// Solo pruebas: desde ahora, esa escritura falla en esta conexión (un
    /// disparador temporal: no queda en la base).
    #[cfg(any(test, feature = "testing"))]
    pub fn fail_at(&self, point: FailPoint) -> Result<(), StoreError> {
        let (name, table) = match point {
            FailPoint::MessageInsert => ("fallo_messages", "messages"),
            FailPoint::SecurityLogInsert => ("fallo_security_log", "thread_security_log"),
        };
        self.conn().execute_batch(&format!(
            "CREATE TEMP TRIGGER IF NOT EXISTS {name} BEFORE INSERT ON main.{table}
             BEGIN SELECT RAISE(ABORT, 'fallo de prueba'); END;"
        ))?;
        Ok(())
    }
}

/// Las columnas y la traza, dentro de la transacción de quien llama.
pub(crate) fn write_change(
    transaction: &Transaction<'_>,
    thread_id: &str,
    change: &SecurityChange,
    now: i64,
) -> Result<(), StoreError> {
    let state = &change.state;
    let touched = transaction.execute(
        "UPDATE threads SET tainted = ?2, tainted_source = ?3, tainted_at = ?4,
                trusted_upto_seq = ?5, exposed = ?6, exposed_source = ?7, exposed_at = ?8,
                reviewed_upto_seq = ?9
         WHERE id = ?1",
        params![
            thread_id,
            i64::from(state.tainted),
            state.tainted_source,
            state.tainted_at,
            state.trusted_upto_seq,
            i64::from(state.exposed),
            state.exposed_source,
            state.exposed_at,
            state.reviewed_upto_seq,
        ],
    )?;
    if touched == 0 {
        return Err(StoreError::NoThread(thread_id.to_owned()));
    }
    for entry in &change.log {
        transaction.execute(
            "INSERT INTO thread_security_log (thread_id, at, event, source, upto_seq, detail)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
            params![
                thread_id,
                now,
                entry.event.as_str(),
                entry.source,
                entry.upto_seq,
                entry.detail
            ],
        )?;
    }
    Ok(())
}

fn flag(value: i64, column: &str) -> Result<bool, StoreError> {
    match value {
        0 => Ok(false),
        1 => Ok(true),
        other => Err(StoreError::Corrupt(format!("{column} = {other}"))),
    }
}

#[cfg(test)]
mod tests {
    use mayo_protocol::{Message, Part};
    use rusqlite::Connection;

    use super::*;
    use crate::MIGRATIONS;

    fn tainted(source: &str) -> SecurityChange {
        SecurityChange {
            state: ThreadSecurity {
                tainted: true,
                tainted_source: Some(source.to_owned()),
                tainted_at: Some(1_000),
                ..ThreadSecurity::default()
            },
            log: vec![SecurityLogEntry {
                event: SecurityEvent::TaintedOn,
                source: Some(source.to_owned()),
                upto_seq: None,
                detail: None,
            }],
        }
    }

    fn result() -> Message {
        Message::tool_results(vec![Part::ToolResult {
            call_id: "c".into(),
            name: "fake_external".into(),
            output: serde_json::json!("hola"),
            is_error: false,
            external: None,
            sensitive: None,
        }])
    }

    #[test]
    fn una_conversacion_nueva_empieza_limpia() {
        let store = Store::in_memory().expect("abre");
        let thread = store.create_thread("/p", None).expect("crea");
        assert_eq!(store.security(&thread.id).expect("lee"), ThreadSecurity::default());
        assert!(store.security_log(&thread.id).expect("lee").is_empty());
        assert_eq!(store.network_counts(&thread.id).expect("cuenta"), NetworkCounts::default());
    }

    #[test]
    fn el_resultado_y_su_transicion_se_guardan_juntos() {
        let store = Store::in_memory().expect("abre");
        let thread = store.create_thread("/p", None).expect("crea");
        store.append_message(&thread.id, &Message::user("lee"), None).expect("guarda");

        let change = tainted("https://ejemplo.com/a");
        let seq = store.append_with_security(&thread.id, &result(), &change).expect("guarda");
        assert_eq!(seq, 2);
        assert_eq!(store.messages(&thread.id).expect("lee").len(), 2);
        assert_eq!(store.security(&thread.id).expect("lee"), change.state);
        let log = store.security_log(&thread.id).expect("lee");
        assert_eq!(log.len(), 1);
        assert_eq!(log[0].event, SecurityEvent::TaintedOn);
        assert_eq!(log[0].source.as_deref(), Some("https://ejemplo.com/a"));

        // T3 sin mensaje: su propia transacción con su traza.
        let trusted = SecurityChange {
            state: ThreadSecurity { trusted_upto_seq: seq, ..ThreadSecurity::default() },
            log: vec![SecurityLogEntry {
                event: SecurityEvent::Trusted,
                source: None,
                upto_seq: Some(seq),
                detail: Some(r#"{"external":1}"#.into()),
            }],
        };
        store.apply_security(&thread.id, &trusted).expect("aplica");
        assert_eq!(store.security(&thread.id).expect("lee"), trusted.state);
        let events: Vec<_> =
            store.security_log(&thread.id).expect("lee").into_iter().map(|row| row.event).collect();
        assert_eq!(events, vec![SecurityEvent::TaintedOn, SecurityEvent::Trusted]);
    }

    #[test]
    fn el_estado_sobrevive_a_reabrir() {
        let dir = tempfile::tempdir().expect("carpeta temporal");
        let path = dir.path().join("mayo.db");
        let id = {
            let store = Store::open(&path).expect("abre");
            let thread = store.create_thread("/p", None).expect("crea");
            store.append_with_security(&thread.id, &result(), &tainted("x")).expect("guarda");
            thread.id
        };
        let store = Store::open(&path).expect("reabre");
        assert_eq!(store.security(&id).expect("lee"), tainted("x").state);
        assert_eq!(store.security_log(&id).expect("lee").len(), 1);
    }

    /// §8.1.7: una base del esquema 3 se migra sin perder mensajes, con
    /// todo el estado en 0 y vacío.
    #[test]
    fn la_migracion_de_seguridad_conserva_los_mensajes() {
        let dir = tempfile::tempdir().expect("carpeta temporal");
        let path = dir.path().join("mayo.db");
        {
            let conn = Connection::open(&path).expect("abre");
            for sql in &MIGRATIONS[..3] {
                conn.execute_batch(sql).expect("esquema anterior");
            }
            conn.pragma_update(None, "user_version", 3).expect("versión");
            conn.execute(
                "INSERT INTO threads (id, project_dir, created_at, updated_at) VALUES ('t', '/p', 1, 1)",
                [],
            )
            .expect("fila");
            conn.execute(
                "INSERT INTO messages (thread_id, seq, role, parts, created_at) VALUES ('t', 1, 'user', ?1, 1)",
                [serde_json::to_string(&Message::user("hola").parts).expect("json")],
            )
            .expect("fila");
        }
        let store = Store::open(&path).expect("migra");
        assert_eq!(store.schema_version().expect("versión"), 4);
        assert_eq!(store.messages("t").expect("lee"), vec![Message::user("hola")]);
        assert_eq!(store.security("t").expect("lee"), ThreadSecurity::default());
        assert!(store.security_log("t").expect("lee").is_empty());
        assert_eq!(store.network_counts("t").expect("cuenta"), NetworkCounts::default());
    }

    // ---- «Si falla una escritura» (§1.4) --------------------------------

    #[test]
    fn leer_el_estado_nunca_supone_una_conversacion_limpia() {
        let store = Store::in_memory().expect("abre");
        assert!(matches!(store.security("nada"), Err(StoreError::NoThread(_))));

        let thread = store.create_thread("/p", None).expect("crea");
        store
            .conn()
            .execute("UPDATE threads SET tainted = 2 WHERE id = ?1", [&thread.id])
            .expect("corrompe");
        assert!(matches!(store.security(&thread.id), Err(StoreError::Corrupt(_))));
    }

    #[test]
    fn si_falla_la_traza_no_se_guarda_ni_el_resultado_ni_el_estado() {
        let store = Store::in_memory().expect("abre");
        let thread = store.create_thread("/p", None).expect("crea");
        store.fail_at(FailPoint::SecurityLogInsert).expect("prepara el fallo");

        store.append_with_security(&thread.id, &result(), &tainted("x")).expect_err("falla");
        assert!(store.messages(&thread.id).expect("lee").is_empty(), "rollback del resultado");
        assert_eq!(store.security(&thread.id).expect("lee"), ThreadSecurity::default());
    }

    #[test]
    fn si_falla_el_resultado_no_cambia_el_estado() {
        let store = Store::in_memory().expect("abre");
        let thread = store.create_thread("/p", None).expect("crea");
        store.fail_at(FailPoint::MessageInsert).expect("prepara el fallo");

        store.append_with_security(&thread.id, &result(), &tainted("x")).expect_err("falla");
        assert_eq!(store.security(&thread.id).expect("lee"), ThreadSecurity::default());
        assert!(store.security_log(&thread.id).expect("lee").is_empty());
    }

    #[test]
    fn si_falla_bajar_el_estado_nada_cambia() {
        let store = Store::in_memory().expect("abre");
        let thread = store.create_thread("/p", None).expect("crea");
        store.append_with_security(&thread.id, &result(), &tainted("x")).expect("guarda");
        store.fail_at(FailPoint::SecurityLogInsert).expect("prepara el fallo");

        let trusted = SecurityChange {
            state: ThreadSecurity { trusted_upto_seq: 1, ..ThreadSecurity::default() },
            log: vec![SecurityLogEntry {
                event: SecurityEvent::Trusted,
                source: None,
                upto_seq: Some(1),
                detail: None,
            }],
        };
        store.apply_security(&thread.id, &trusted).expect_err("falla");
        assert_eq!(store.security(&thread.id).expect("lee"), tainted("x").state);
    }

    #[test]
    fn una_base_de_solo_lectura_se_lee_pero_nada_avanza() {
        let store = Store::in_memory().expect("abre");
        let thread = store.create_thread("/p", None).expect("crea");
        store.conn().pragma_update(None, "query_only", true).expect("solo lectura");

        assert_eq!(store.security(&thread.id).expect("lee"), ThreadSecurity::default());
        store.append_with_security(&thread.id, &result(), &tainted("x")).expect_err("no escribe");
        store.apply_security(&thread.id, &tainted("x")).expect_err("no escribe");
    }

    #[test]
    fn un_cambio_sobre_una_conversacion_que_no_existe_falla() {
        let store = Store::in_memory().expect("abre");
        assert!(matches!(
            store.apply_security("nada", &tainted("x")),
            Err(StoreError::NoThread(_))
        ));
    }

    /// T10: borrar la conversación se lleva su estado y sus tablas.
    #[test]
    fn borrar_la_conversacion_borra_su_traza() {
        let store = Store::in_memory().expect("abre");
        let thread = store.create_thread("/p", None).expect("crea");
        store.append_with_security(&thread.id, &result(), &tainted("x")).expect("guarda");
        {
            let conn = store.conn();
            conn.execute(
                "INSERT INTO thread_hosts VALUES (?1, 'ejemplo.com', 443, 1, 1)",
                [&thread.id],
            )
            .expect("fila");
            conn.execute(
                "INSERT INTO thread_egress VALUES (?1, 1, 'web_fetch', 'https://ejemplo.com/',
                 'ejemplo.com', 443, 'ejemplo.com', '-', 0, 0, 1, 1, 'allow', 'sent')",
                [&thread.id],
            )
            .expect("fila");
        }
        let counts = store.network_counts(&thread.id).expect("cuenta");
        assert_eq!(counts, NetworkCounts { visited_hosts: 1, egress: 1, exposed_egress: 1 });

        store.delete_thread(&thread.id).expect("borra");
        assert!(store.security_log(&thread.id).expect("lee").is_empty());
        assert_eq!(store.network_counts(&thread.id).expect("cuenta"), NetworkCounts::default());
    }
}
