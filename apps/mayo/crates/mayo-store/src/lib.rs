//! Conversaciones y mensajes en SQLite (`<home>/data/mayo.db`, WAL).
//!
//! El esquema avanza con migraciones numeradas (`PRAGMA user_version`): una
//! base de una versión anterior se actualiza al abrirla; una más nueva que
//! este binario se rechaza en vez de arriesgarla.

use std::path::Path;
use std::sync::{Mutex, MutexGuard};
use std::time::{SystemTime, UNIX_EPOCH};

use mayo_protocol::{Message, Role, Usage};
use rusqlite::{Connection, OptionalExtension, params};

/// Cada entrada lleva el esquema de la versión N a la N+1. Nunca se edita
/// una ya publicada: se agrega otra.
const MIGRATIONS: &[&str] = &["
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
"];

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
        let role = match message.role {
            Role::User => "user",
            Role::Assistant => "assistant",
        };
        let parts = serde_json::to_string(&message.parts)?;
        let usage = usage.map(serde_json::to_string).transpose()?;
        let now = now_ms();
        let mut conn = self.conn();
        let transaction = conn.transaction()?;
        let touched = transaction
            .execute("UPDATE threads SET updated_at = ?2 WHERE id = ?1", params![thread_id, now])?;
        if touched == 0 {
            return Err(StoreError::NoThread(thread_id.to_owned()));
        }
        transaction.execute(
            "INSERT INTO messages (thread_id, seq, role, parts, usage, created_at)
             VALUES (?1, (SELECT COALESCE(MAX(seq), 0) + 1 FROM messages WHERE thread_id = ?1),
                     ?2, ?3, ?4, ?5)",
            params![thread_id, role, parts, usage, now],
        )?;
        transaction.commit()?;
        Ok(())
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
        assert_eq!(store.schema_version().expect("versión"), 1);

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
