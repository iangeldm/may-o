//! Conversaciones y mensajes en SQLite (`<home>/data/mayo.db`, WAL).
//!
//! El esquema avanza con migraciones numeradas (`PRAGMA user_version`): una
//! base de una versión anterior se actualiza al abrirla; una más nueva que
//! este binario se rechaza en vez de arriesgarla.

use std::path::Path;
use std::sync::{Mutex, MutexGuard};
use std::time::{SystemTime, UNIX_EPOCH};

use mayo_protocol::{Message, Role, StopReason, Usage};
use rusqlite::{Connection, OptionalExtension, params};

mod security;

#[cfg(any(test, feature = "testing"))]
pub use security::FailPoint;
pub use security::{
    EgressDecision, EgressOutcome, NetworkCounts, NewEgress, SecurityChange, SecurityEvent,
    SecurityLogEntry, SecurityLogRow, StoredEgress, ThreadSecurity,
};

/// Cada entrada lleva el esquema de la versión N a la N+1. Nunca se edita
/// una ya publicada: se agrega otra.
const MIGRATIONS: &[&str] = &[
    "
    CREATE TABLE threads (
        id          TEXT PRIMARY KEY,
        project_dir TEXT NOT NULL,
        title       TEXT,
        model       TEXT,
        created_at  INTEGER NOT NULL,
        updated_at  INTEGER NOT NULL
    ) STRICT;
    CREATE INDEX threads_by_project ON threads (project_dir, updated_at DESC);

    CREATE TABLE messages (
        thread_id  TEXT NOT NULL REFERENCES threads (id) ON DELETE CASCADE,
        seq        INTEGER NOT NULL,
        role       TEXT NOT NULL,
        parts      TEXT NOT NULL,
        usage      TEXT,
        created_at INTEGER NOT NULL,
        PRIMARY KEY (thread_id, seq)
    ) STRICT;
",
    "
    -- El resumen de lo compactado: reemplaza, solo para el modelo, a los
    -- mensajes hasta `upto_seq`. Los mensajes no se borran.
    CREATE TABLE summaries (
        thread_id  TEXT NOT NULL REFERENCES threads (id) ON DELETE CASCADE,
        upto_seq   INTEGER NOT NULL,
        summary    TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        PRIMARY KEY (thread_id, upto_seq)
    ) STRICT;
",
    "
    -- Por qué dejó de escribir el modelo en cada mensaje del asistente
    -- (end_turn | tool_use | max_tokens | refusal | otro). NULL en los
    -- mensajes del usuario y en los guardados antes de esta versión.
    ALTER TABLE messages ADD COLUMN stop_reason TEXT;
",
    "
    -- Estado de seguridad de cada conversación (docs/SEGURIDAD.md §1.4 y §1.5).
    -- Las marcas por mensaje (ExternalMark, SensitiveMark) van en
    -- messages.parts; aquí solo el estado y su traza.
    ALTER TABLE threads ADD COLUMN tainted           INTEGER NOT NULL DEFAULT 0; -- 0 | 1
    ALTER TABLE threads ADD COLUMN tainted_source    TEXT;
    ALTER TABLE threads ADD COLUMN tainted_at        INTEGER;                    -- inicio de la época
    ALTER TABLE threads ADD COLUMN trusted_upto_seq  INTEGER NOT NULL DEFAULT 0;
    ALTER TABLE threads ADD COLUMN exposed           INTEGER NOT NULL DEFAULT 0; -- 0 | 1
    ALTER TABLE threads ADD COLUMN exposed_source    TEXT;
    ALTER TABLE threads ADD COLUMN exposed_at        INTEGER;
    ALTER TABLE threads ADD COLUMN reviewed_upto_seq INTEGER NOT NULL DEFAULT 0;

    -- Destinos visitados (se llena con las herramientas de red, SPEC 12).
    CREATE TABLE thread_hosts (
        thread_id TEXT NOT NULL REFERENCES threads (id) ON DELETE CASCADE,
        host      TEXT NOT NULL,                -- normalizado (minúsculas, punycode)
        port      INTEGER NOT NULL,
        first_at  INTEGER NOT NULL,
        last_at   INTEGER NOT NULL,
        PRIMARY KEY (thread_id, host, port)
    ) STRICT;

    -- Lo que salió: cada petición con su carga y el estado en ese momento
    -- (se llena con las herramientas de red, SPEC 12).
    CREATE TABLE thread_egress (
        thread_id TEXT NOT NULL REFERENCES threads (id) ON DELETE CASCADE,
        at        INTEGER NOT NULL,
        tool      TEXT NOT NULL,
        url       TEXT NOT NULL,                -- URL normalizada, consulta o texto escrito
        host      TEXT NOT NULL,                -- normalizado
        port      INTEGER NOT NULL,
        destino   TEXT NOT NULL,                -- con la PSL de ese momento; nunca se reescribe
        psl       TEXT NOT NULL,                -- PSL_VERSION usada ('-' para IP literales)
        carga     INTEGER NOT NULL,             -- carga efectiva
        known     INTEGER NOT NULL,             -- 0 | 1: URL conocida
        tainted   INTEGER NOT NULL,             -- 0 | 1 en ese momento
        exposed   INTEGER NOT NULL,             -- 0 | 1 en ese momento
        decision  TEXT NOT NULL,                -- allow | approved
        outcome   TEXT NOT NULL                 -- pending | sent | failed | cancelled
    ) STRICT;
    CREATE INDEX thread_egress_by_destino ON thread_egress (thread_id, destino, at);

    -- Una fila por transición: encender, /confiar, revisar, reparar.
    CREATE TABLE thread_security_log (
        thread_id TEXT NOT NULL REFERENCES threads (id) ON DELETE CASCADE,
        at        INTEGER NOT NULL,
        event     TEXT NOT NULL,                -- tainted_on | exposed_on | trusted | exposed_reset | repaired
        source    TEXT,
        upto_seq  INTEGER,
        detail    TEXT                          -- JSON corto; nunca el contenido de un secreto
    ) STRICT;
",
];

#[derive(Debug, thiserror::Error)]
pub enum StoreError {
    #[error("base de datos: {0}")]
    Sqlite(#[from] rusqlite::Error),
    #[error("dato guardado que no entiendo: {0}")]
    Json(#[from] serde_json::Error),
    #[error("la base es de una versión más nueva de mayo (esquema {found}, conozco {known})")]
    TooNew { found: u32, known: u32 },
    #[error("no existe la conversación {0}")]
    NoThread(String),
    /// Un valor guardado fuera de lo posible: nunca se interpreta como limpio.
    #[error("estado de seguridad ilegible: {0}")]
    Corrupt(String),
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ThreadRow {
    pub id: String,
    pub project_dir: String,
    pub title: Option<String>,
    pub model: Option<String>,
    /// Milisegundos desde 1970.
    pub created_at: i64,
    pub updated_at: i64,
}

#[derive(Debug)]
pub struct Store {
    conn: Mutex<Connection>,
}

impl Store {
    pub fn open(path: &Path) -> Result<Self, StoreError> {
        Self::prepare(Connection::open(path)?)
    }

    pub fn in_memory() -> Result<Self, StoreError> {
        Self::prepare(Connection::open_in_memory()?)
    }

    fn prepare(mut conn: Connection) -> Result<Self, StoreError> {
        conn.pragma_update(None, "journal_mode", "WAL")?;
        conn.pragma_update(None, "synchronous", "NORMAL")?;
        conn.pragma_update(None, "foreign_keys", "ON")?;
        conn.busy_timeout(std::time::Duration::from_secs(5))?;
        migrate(&mut conn)?;
        Ok(Self { conn: Mutex::new(conn) })
    }

    fn conn(&self) -> MutexGuard<'_, Connection> {
        self.conn.lock().unwrap_or_else(std::sync::PoisonError::into_inner)
    }

    pub fn schema_version(&self) -> Result<u32, StoreError> {
        Ok(self.conn().pragma_query_value(None, "user_version", |row| row.get(0))?)
    }

    pub fn create_thread(
        &self,
        project_dir: &str,
        model: Option<&str>,
    ) -> Result<ThreadRow, StoreError> {
        let now = now_ms();
        let row = ThreadRow {
            id: uuid::Uuid::now_v7().simple().to_string(),
            project_dir: project_dir.to_owned(),
            title: None,
            model: model.map(str::to_owned),
            created_at: now,
            updated_at: now,
        };
        self.conn().execute(
            "INSERT INTO threads (id, project_dir, title, model, created_at, updated_at)
             VALUES (?1, ?2, NULL, ?3, ?4, ?4)",
            params![row.id, row.project_dir, row.model, now],
        )?;
        Ok(row)
    }

    pub fn thread(&self, id: &str) -> Result<Option<ThreadRow>, StoreError> {
        Ok(self
            .conn()
            .query_row(&format!("{SELECT_THREAD} WHERE id = ?1"), [id], thread_row)
            .optional()?)
    }

    /// La última conversación de una carpeta (`mayo -c`).
    pub fn last_thread(&self, project_dir: &str) -> Result<Option<ThreadRow>, StoreError> {
        Ok(self
            .conn()
            .query_row(
                &format!("{SELECT_THREAD} WHERE project_dir = ?1 ORDER BY updated_at DESC, id DESC LIMIT 1"),
                [project_dir],
                thread_row,
            )
            .optional()?)
    }

    /// Las más recientes primero; de una carpeta o de todas.
    pub fn list_threads(
        &self,
        project_dir: Option<&str>,
        limit: u32,
    ) -> Result<Vec<ThreadRow>, StoreError> {
        let conn = self.conn();
        let mut statement = conn.prepare(&format!(
            "{SELECT_THREAD} WHERE ?1 IS NULL OR project_dir = ?1
             ORDER BY updated_at DESC, id DESC LIMIT ?2"
        ))?;
        let rows = statement.query_map(params![project_dir, limit], thread_row)?;
        Ok(rows.collect::<Result<_, _>>()?)
    }

    pub fn set_title(&self, thread_id: &str, title: &str) -> Result<(), StoreError> {
        self.conn().execute("UPDATE threads SET title = ?2 WHERE id = ?1", [thread_id, title])?;
        Ok(())
    }

    pub fn set_model(&self, thread_id: &str, model: &str) -> Result<(), StoreError> {
        self.conn().execute("UPDATE threads SET model = ?2 WHERE id = ?1", [thread_id, model])?;
        Ok(())
    }

    /// Agrega un mensaje al final y marca la conversación como recién usada.
    pub fn append_message(
        &self,
        thread_id: &str,
        message: &Message,
        usage: Option<&Usage>,
    ) -> Result<(), StoreError> {
        self.append_reply(thread_id, message, usage, None)
    }

    /// Como `append_message`, guardando además por qué dejó de escribir el
    /// modelo (`messages.stop_reason`): tras reabrir se sabe si se cortó.
    pub fn append_reply(
        &self,
        thread_id: &str,
        message: &Message,
        usage: Option<&Usage>,
        stop: Option<&StopReason>,
    ) -> Result<(), StoreError> {
        self.append_inner(thread_id, message, usage, stop, None).map(|_| ())
    }

    /// Guarda un mensaje (los resultados de un paso) y, en la misma
    /// transacción, el cambio de estado de seguridad que causa (T1/T4):
    /// o quedan los dos o ninguno. Devuelve el `seq` del mensaje.
    pub fn append_with_security(
        &self,
        thread_id: &str,
        message: &Message,
        change: &SecurityChange,
    ) -> Result<i64, StoreError> {
        self.append_inner(thread_id, message, None, None, Some(change))
    }

    fn append_inner(
        &self,
        thread_id: &str,
        message: &Message,
        usage: Option<&Usage>,
        stop: Option<&StopReason>,
        change: Option<&SecurityChange>,
    ) -> Result<i64, StoreError> {
        let role = match message.role {
            Role::User => "user",
            Role::Assistant => "assistant",
        };
        let parts = serde_json::to_string(&message.parts)?;
        let usage = usage.map(serde_json::to_string).transpose()?;
        let stop = stop.map(stop_text);
        let now = now_ms();
        let mut conn = self.conn();
        let transaction = conn.transaction()?;
        let touched = transaction
            .execute("UPDATE threads SET updated_at = ?2 WHERE id = ?1", params![thread_id, now])?;
        if touched == 0 {
            return Err(StoreError::NoThread(thread_id.to_owned()));
        }
        let seq: i64 = transaction.query_row(
            "INSERT INTO messages (thread_id, seq, role, parts, usage, created_at, stop_reason)
             VALUES (?1, (SELECT COALESCE(MAX(seq), 0) + 1 FROM messages WHERE thread_id = ?1),
                     ?2, ?3, ?4, ?5, ?6)
             RETURNING seq",
            params![thread_id, role, parts, usage, now, stop],
            |row| row.get(0),
        )?;
        if let Some(change) = change {
            security::write_change(&transaction, thread_id, change, now)?;
        }
        transaction.commit()?;
        Ok(seq)
    }

    /// Por qué dejó de escribir el modelo en el último mensaje de la
    /// conversación. `None` si no hay mensajes, si el último es del usuario o
    /// si se guardó sin motivo (los anteriores a la versión 3).
    pub fn last_stop_reason(&self, thread_id: &str) -> Result<Option<StopReason>, StoreError> {
        let stop: Option<Option<String>> = self
            .conn()
            .query_row(
                "SELECT stop_reason FROM messages WHERE thread_id = ?1 ORDER BY seq DESC LIMIT 1",
                [thread_id],
                |row| row.get(0),
            )
            .optional()?;
        Ok(stop.flatten().map(|text| stop_from_text(&text)))
    }

    pub fn messages(&self, thread_id: &str) -> Result<Vec<Message>, StoreError> {
        let conn = self.conn();
        let mut statement =
            conn.prepare("SELECT role, parts FROM messages WHERE thread_id = ?1 ORDER BY seq")?;
        let rows = statement
            .query_map([thread_id], |row| Ok((row.get::<_, String>(0)?, row.get::<_, String>(1)?)))?
            .collect::<Result<Vec<_>, _>>()?;
        rows.into_iter()
            .map(|(role, parts)| {
                Ok(Message {
                    role: if role == "user" { Role::User } else { Role::Assistant },
                    parts: serde_json::from_str(&parts)?,
                })
            })
            .collect()
    }

    /// Los mensajes con su número de orden (`seq`, desde 1).
    pub fn numbered_messages(&self, thread_id: &str) -> Result<Vec<(i64, Message)>, StoreError> {
        let conn = self.conn();
        let mut statement = conn
            .prepare("SELECT seq, role, parts FROM messages WHERE thread_id = ?1 ORDER BY seq")?;
        let rows = statement
            .query_map([thread_id], |row| {
                Ok((row.get::<_, i64>(0)?, row.get::<_, String>(1)?, row.get::<_, String>(2)?))
            })?
            .collect::<Result<Vec<_>, _>>()?;
        rows.into_iter()
            .map(|(seq, role, parts)| {
                Ok((
                    seq,
                    Message {
                        role: if role == "user" { Role::User } else { Role::Assistant },
                        parts: serde_json::from_str(&parts)?,
                    },
                ))
            })
            .collect()
    }

    /// Los mensajes con su `seq` y cuándo se guardaron (milisegundos desde
    /// 1970): para leer las marcas de seguridad con su fecha.
    pub fn timed_messages(&self, thread_id: &str) -> Result<Vec<(i64, i64, Message)>, StoreError> {
        let conn = self.conn();
        let mut statement = conn.prepare(
            "SELECT seq, created_at, role, parts FROM messages WHERE thread_id = ?1 ORDER BY seq",
        )?;
        let rows = statement
            .query_map([thread_id], |row| {
                Ok((
                    row.get::<_, i64>(0)?,
                    row.get::<_, i64>(1)?,
                    row.get::<_, String>(2)?,
                    row.get::<_, String>(3)?,
                ))
            })?
            .collect::<Result<Vec<_>, _>>()?;
        rows.into_iter()
            .map(|(seq, at, role, parts)| {
                Ok((
                    seq,
                    at,
                    Message {
                        role: if role == "user" { Role::User } else { Role::Assistant },
                        parts: serde_json::from_str(&parts)?,
                    },
                ))
            })
            .collect()
    }

    /// El número del último mensaje (0 si no hay ninguno).
    pub fn last_seq(&self, thread_id: &str) -> Result<i64, StoreError> {
        Ok(self.conn().query_row(
            "SELECT COALESCE(MAX(seq), 0) FROM messages WHERE thread_id = ?1",
            [thread_id],
            |row| row.get(0),
        )?)
    }

    /// Guarda el resumen que reemplaza, para el modelo, a los mensajes
    /// hasta `upto_seq` (incluido).
    pub fn save_summary(
        &self,
        thread_id: &str,
        upto_seq: i64,
        summary: &str,
    ) -> Result<(), StoreError> {
        self.conn().execute(
            "INSERT OR REPLACE INTO summaries (thread_id, upto_seq, summary, created_at)
             VALUES (?1, ?2, ?3, ?4)",
            params![thread_id, upto_seq, summary, now_ms()],
        )?;
        Ok(())
    }

    /// El resumen más reciente: hasta qué mensaje cubre y su texto.
    pub fn latest_summary(&self, thread_id: &str) -> Result<Option<(i64, String)>, StoreError> {
        Ok(self
            .conn()
            .query_row(
                "SELECT upto_seq, summary FROM summaries WHERE thread_id = ?1
                 ORDER BY upto_seq DESC LIMIT 1",
                [thread_id],
                |row| Ok((row.get(0)?, row.get(1)?)),
            )
            .optional()?)
    }

    /// Lo gastado en toda la conversación.
    pub fn total_usage(&self, thread_id: &str) -> Result<Usage, StoreError> {
        let conn = self.conn();
        let mut statement =
            conn.prepare("SELECT usage FROM messages WHERE thread_id = ?1 AND usage IS NOT NULL")?;
        let rows = statement
            .query_map([thread_id], |row| row.get::<_, String>(0))?
            .collect::<Result<Vec<_>, _>>()?;
        let mut total = Usage::default();
        for usage in rows {
            total.add(&serde_json::from_str(&usage)?);
        }
        Ok(total)
    }

    pub fn delete_thread(&self, thread_id: &str) -> Result<(), StoreError> {
        self.conn().execute("DELETE FROM threads WHERE id = ?1", [thread_id])?;
        Ok(())
    }
}

const SELECT_THREAD: &str =
    "SELECT id, project_dir, title, model, created_at, updated_at FROM threads";

fn thread_row(row: &rusqlite::Row<'_>) -> rusqlite::Result<ThreadRow> {
    Ok(ThreadRow {
        id: row.get(0)?,
        project_dir: row.get(1)?,
        title: row.get(2)?,
        model: row.get(3)?,
        created_at: row.get(4)?,
        updated_at: row.get(5)?,
    })
}

/// El motivo como texto plano, legible con `sqlite3` (`max_tokens`, no JSON).
fn stop_text(stop: &StopReason) -> String {
    match stop {
        StopReason::End => "end_turn".to_owned(),
        StopReason::ToolUse => "tool_use".to_owned(),
        StopReason::MaxTokens => "max_tokens".to_owned(),
        StopReason::Refusal => "refusal".to_owned(),
        StopReason::Other(other) => other.clone(),
    }
}

fn stop_from_text(text: &str) -> StopReason {
    match text {
        "end_turn" => StopReason::End,
        "tool_use" => StopReason::ToolUse,
        "max_tokens" => StopReason::MaxTokens,
        "refusal" => StopReason::Refusal,
        other => StopReason::Other(other.to_owned()),
    }
}

fn migrate(conn: &mut Connection) -> Result<(), StoreError> {
    let known = u32::try_from(MIGRATIONS.len()).unwrap_or(u32::MAX);
    let found: u32 = conn.pragma_query_value(None, "user_version", |row| row.get(0))?;
    if found > known {
        return Err(StoreError::TooNew { found, known });
    }
    for (version, sql) in (1u32..).zip(MIGRATIONS).skip(found as usize) {
        // Cada migración entera o nada.
        let transaction = conn.transaction()?;
        transaction.execute_batch(sql)?;
        transaction.pragma_update(None, "user_version", version)?;
        transaction.commit()?;
    }
    Ok(())
}

fn now_ms() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .ok()
        .and_then(|elapsed| i64::try_from(elapsed.as_millis()).ok())
        .unwrap_or(0)
}

#[cfg(test)]
mod tests {
    use mayo_protocol::Part;

    use super::*;

    #[test]
    fn guarda_y_lee_una_conversacion() {
        let store = Store::in_memory().expect("abre");
        assert_eq!(store.schema_version().expect("versión"), 4);

        let thread = store.create_thread("/p", Some("anthropic:x")).expect("crea");
        store.append_message(&thread.id, &Message::user("hola"), None).expect("guarda");
        let answer = Message::assistant(vec![
            Part::Reasoning { text: "mm".into(), signature: Some("f".into()) },
            Part::Text { text: "¡hola!".into() },
        ]);
        let usage = Usage { input_tokens: 10, output_tokens: 4, ..Usage::default() };
        store.append_message(&thread.id, &answer, Some(&usage)).expect("guarda");
        store.append_message(&thread.id, &Message::user("otra"), None).expect("guarda");
        store.append_message(&thread.id, &answer, Some(&usage)).expect("guarda");

        let messages = store.messages(&thread.id).expect("lee");
        assert_eq!(messages.len(), 4);
        assert_eq!(messages[0], Message::user("hola"));
        assert_eq!(messages[1], answer);
        let total = store.total_usage(&thread.id).expect("suma");
        assert_eq!((total.input_tokens, total.output_tokens), (20, 8));
    }

    #[test]
    fn la_ultima_de_cada_carpeta() {
        let store = Store::in_memory().expect("abre");
        let first = store.create_thread("/a", None).expect("crea");
        let second = store.create_thread("/a", None).expect("crea");
        let other = store.create_thread("/b", None).expect("crea");
        // Usar la primera la vuelve la más reciente.
        std::thread::sleep(std::time::Duration::from_millis(5));
        store.append_message(&first.id, &Message::user("x"), None).expect("guarda");
        store.set_title(&first.id, "Título").expect("titula");

        let last = store.last_thread("/a").expect("lee").expect("hay");
        assert_eq!(last.id, first.id);
        assert_eq!(last.title.as_deref(), Some("Título"));
        assert_eq!(store.last_thread("/c").expect("lee"), None);

        let ids = |rows: Vec<ThreadRow>| rows.into_iter().map(|row| row.id).collect::<Vec<_>>();
        assert_eq!(
            ids(store.list_threads(Some("/a"), 10).expect("lista")),
            vec![first.id.clone(), second.id.clone()]
        );
        assert_eq!(store.list_threads(None, 10).expect("lista").len(), 3);
        assert_eq!(store.list_threads(None, 1).expect("lista").len(), 1);

        store.delete_thread(&first.id).expect("borra");
        assert!(store.messages(&first.id).expect("lee").is_empty());
        assert_eq!(store.thread(&other.id).expect("lee").map(|row| row.id), Some(other.id));
    }

    #[test]
    fn los_resumenes_se_guardan_sin_borrar_mensajes() {
        let store = Store::in_memory().expect("abre");
        let thread = store.create_thread("/p", None).expect("crea");
        assert_eq!(store.last_seq(&thread.id).expect("lee"), 0);
        for text in ["uno", "dos", "tres"] {
            store.append_message(&thread.id, &Message::user(text), None).expect("guarda");
        }
        assert_eq!(store.last_seq(&thread.id).expect("lee"), 3);
        assert_eq!(store.latest_summary(&thread.id).expect("lee"), None);

        store.save_summary(&thread.id, 1, "primero").expect("guarda");
        store.save_summary(&thread.id, 2, "segundo").expect("guarda");
        store.save_summary(&thread.id, 2, "segundo, corregido").expect("reemplaza");
        assert_eq!(
            store.latest_summary(&thread.id).expect("lee"),
            Some((2, "segundo, corregido".to_owned()))
        );
        // Los mensajes originales siguen todos, numerados.
        let numbered = store.numbered_messages(&thread.id).expect("lee");
        assert_eq!(numbered.iter().map(|(seq, _)| *seq).collect::<Vec<_>>(), vec![1, 2, 3]);
        assert_eq!(numbered[2].1, Message::user("tres"));

        store.delete_thread(&thread.id).expect("borra");
        assert_eq!(store.latest_summary(&thread.id).expect("lee"), None);
    }

    #[test]
    fn una_base_de_la_version_anterior_se_migra_al_abrirla() {
        let dir = tempfile::tempdir().expect("carpeta temporal");
        let path = dir.path().join("mayo.db");
        {
            // El esquema 1, tal como lo dejó la versión anterior.
            let conn = Connection::open(&path).expect("abre");
            conn.execute_batch(MIGRATIONS[0]).expect("esquema 1");
            conn.pragma_update(None, "user_version", 1).expect("versión");
            conn.execute(
                "INSERT INTO threads (id, project_dir, created_at, updated_at) VALUES ('t', '/p', 1, 1)",
                [],
            )
            .expect("fila");
            conn.execute(
                "INSERT INTO messages (thread_id, seq, role, parts, created_at)
                 VALUES ('t', 1, 'user', '[{\"type\":\"text\",\"text\":\"hola\"}]', 1)",
                [],
            )
            .expect("fila");
        }
        let store = Store::open(&path).expect("migra");
        assert_eq!(store.schema_version().expect("versión"), 4);
        assert_eq!(store.messages("t").expect("lee"), vec![Message::user("hola")]);
        store.save_summary("t", 1, "resumen").expect("la tabla nueva existe");
    }

    /// T8 (`docs/TRUNCADO.md` §3): una base del esquema 2 se migra a la 3 sin
    /// perder mensajes ni resúmenes; los viejos quedan sin motivo (NULL).
    #[test]
    fn la_migracion_de_stop_reason_conserva_los_mensajes() {
        let dir = tempfile::tempdir().expect("carpeta temporal");
        let path = dir.path().join("mayo.db");
        let answer = Message::assistant(vec![Part::Text { text: "a medias".into() }]);
        {
            // El esquema 2, tal como lo dejó la versión anterior.
            let conn = Connection::open(&path).expect("abre");
            conn.execute_batch(MIGRATIONS[0]).expect("esquema 1");
            conn.execute_batch(MIGRATIONS[1]).expect("esquema 2");
            conn.pragma_update(None, "user_version", 2).expect("versión");
            conn.execute(
                "INSERT INTO threads (id, project_dir, created_at, updated_at) VALUES ('t', '/p', 1, 1)",
                [],
            )
            .expect("fila");
            conn.execute(
                "INSERT INTO messages (thread_id, seq, role, parts, created_at)
                 VALUES ('t', 1, 'user', '[{\"type\":\"text\",\"text\":\"hola\"}]', 1)",
                [],
            )
            .expect("fila");
            conn.execute(
                "INSERT INTO messages (thread_id, seq, role, parts, created_at) VALUES ('t', 2, 'assistant', ?1, 1)",
                [serde_json::to_string(&answer.parts).expect("json")],
            )
            .expect("fila");
            conn.execute(
                "INSERT INTO summaries (thread_id, upto_seq, summary, created_at) VALUES ('t', 1, 'r', 1)",
                [],
            )
            .expect("fila");
        }
        let store = Store::open(&path).expect("migra");
        assert_eq!(store.schema_version().expect("versión"), 4);
        assert_eq!(store.messages("t").expect("lee"), vec![Message::user("hola"), answer.clone()]);
        assert_eq!(store.latest_summary("t").expect("lee"), Some((1, "r".to_owned())));
        assert_eq!(store.last_stop_reason("t").expect("lee"), None, "los viejos no tienen motivo");

        store
            .append_reply("t", &answer, None, Some(&StopReason::MaxTokens))
            .expect("guarda con motivo");
        assert_eq!(store.last_stop_reason("t").expect("lee"), Some(StopReason::MaxTokens));
        assert_eq!(store.messages("t").expect("lee").len(), 3);
    }

    #[test]
    fn el_motivo_de_fin_se_guarda_por_mensaje() {
        let store = Store::in_memory().expect("abre");
        let thread = store.create_thread("/p", None).expect("crea");
        assert_eq!(store.last_stop_reason(&thread.id).expect("lee"), None, "sin mensajes");

        let answer = Message::assistant(vec![Part::Text { text: "x".into() }]);
        for stop in [
            StopReason::End,
            StopReason::ToolUse,
            StopReason::MaxTokens,
            StopReason::Refusal,
            StopReason::Other("content_filter".into()),
        ] {
            store.append_reply(&thread.id, &answer, None, Some(&stop)).expect("guarda");
            assert_eq!(store.last_stop_reason(&thread.id).expect("lee"), Some(stop));
        }
        // Texto plano, legible fuera de mayo.
        let raw: String = store
            .conn()
            .query_row("SELECT stop_reason FROM messages WHERE seq = 3", [], |row| row.get(0))
            .expect("lee");
        assert_eq!(raw, "max_tokens");

        // Un mensaje del usuario detrás: el último ya no tiene motivo.
        store.append_message(&thread.id, &Message::user("sigue"), None).expect("guarda");
        assert_eq!(store.last_stop_reason(&thread.id).expect("lee"), None);
    }

    #[test]
    fn un_mensaje_sin_conversacion_falla() {
        let store = Store::in_memory().expect("abre");
        let error = store.append_message("nada", &Message::user("x"), None).expect_err("falla");
        assert!(matches!(error, StoreError::NoThread(_)));
    }

    #[test]
    fn reabrir_conserva_los_datos_y_rechaza_un_esquema_mas_nuevo() {
        let dir = tempfile::tempdir().expect("carpeta temporal");
        let path = dir.path().join("mayo.db");
        let id = {
            let store = Store::open(&path).expect("abre");
            let thread = store.create_thread("/p", None).expect("crea");
            store.append_message(&thread.id, &Message::user("hola"), None).expect("guarda");
            thread.id
        };
        {
            let store = Store::open(&path).expect("reabre");
            assert_eq!(store.messages(&id).expect("lee").len(), 1);
            store.conn().pragma_update(None, "user_version", 99).expect("fuerza versión");
        }
        assert!(matches!(Store::open(&path), Err(StoreError::TooNew { found: 99, .. })));
    }
}
