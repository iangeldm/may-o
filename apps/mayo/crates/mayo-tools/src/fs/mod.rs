//! Archivos: leer, escribir, editar, listar, buscar y consultar.
//!
//! Los nombres (`fs_read`, `fs_edit`…) son los que usan los grupos de las
//! reglas de permisos (`read`, `edit`, `write`).

mod atomic;
mod read;
mod search;
mod track;
mod write;

use mayo_permissions::gate::Action;
use mayo_permissions::path::ResolvedPath;
use serde_json::{Value, json};

pub use read::{FileInfo, ListDirectory, ReadFile};
pub use search::{FindFiles, GrepFiles};
pub use track::{FileTracker, Freshness, Stamp};
pub use write::{DeleteFile, EditFile, WriteFile};

use crate::{Plan, Registry, ToolContext, ToolError};

pub(crate) fn register(registry: &mut Registry) {
    registry.register(ReadFile);
    registry.register(WriteFile);
    registry.register(EditFile);
    registry.register(DeleteFile);
    registry.register(ListDirectory);
    registry.register(FindFiles);
    registry.register(GrepFiles);
    registry.register(FileInfo);
}

/// El esquema de una entrada: un objeto cerrado.
pub(crate) fn object(properties: Value, required: &[&str]) -> Value {
    json!({
        "type": "object",
        "properties": properties,
        "required": required,
        "additionalProperties": false,
    })
}

/// Lo más grande que se lee entero a memoria.
pub(crate) const MAX_FILE_BYTES: u64 = 20 * 1024 * 1024;

pub(crate) fn require(text: &str, name: &str) -> Result<(), ToolError> {
    if text.trim().is_empty() {
        return Err(ToolError::InvalidInput(format!("`{name}` no puede estar vacío")));
    }
    // Un byte nulo corta la ruta en las llamadas del sistema: lo que se
    // comprobó no sería lo que se abre.
    if text.contains('\0') {
        return Err(ToolError::InvalidInput(format!("`{name}` lleva un carácter nulo")));
    }
    Ok(())
}

/// El plan de una herramienta que solo lee `raw`.
pub(crate) fn read_plan(verb: &str, raw: &str, context: &ToolContext) -> (Plan, ResolvedPath) {
    let target = context.resolve(raw);
    let plan = Plan {
        summary: format!("{verb} {}", context.display(&target.path)),
        subject: target.path.clone(),
        remember: vec![target.path.clone()],
        action: Some(Action::Read { target: target.clone() }),
    };
    (plan, target)
}

/// ¿Parece binario? (un byte nulo al principio).
pub(crate) fn looks_binary(bytes: &[u8]) -> bool {
    bytes.iter().take(8192).any(|byte| *byte == 0)
}

/// Un archivo de texto entero. Falla con un mensaje útil si es una carpeta,
/// binario o demasiado grande.
pub(crate) fn read_text(path: &str) -> Result<String, ToolError> {
    read_bytes_text(path).map(|(_, text)| text)
}

/// Lo mismo, con los bytes tal como están en disco (para anotar qué se vio).
pub(crate) fn read_bytes_text(path: &str) -> Result<(Vec<u8>, String), ToolError> {
    let metadata = std::fs::metadata(path).map_err(|error| ToolError::io("leer", path, &error))?;
    if metadata.is_dir() {
        return Err(ToolError::failed(format!(
            "{path} es una carpeta. Usa fs_list para ver qué contiene."
        )));
    }
    if metadata.len() > MAX_FILE_BYTES {
        return Err(ToolError::failed(format!(
            "{path} pesa {}: es demasiado grande para leerlo entero. Busca en él con fs_grep.",
            crate::text::human_size(metadata.len())
        )));
    }
    let bytes = std::fs::read(path).map_err(|error| ToolError::io("leer", path, &error))?;
    if looks_binary(&bytes) {
        return Err(ToolError::failed(format!(
            "{path} es un archivo binario ({}); no se puede leer como texto.",
            crate::text::human_size(metadata.len())
        )));
    }
    let text = String::from_utf8_lossy(&bytes).into_owned();
    Ok((bytes, text))
}

#[cfg(test)]
pub(crate) mod testing {
    use serde_json::Value;
    use tempfile::TempDir;

    use crate::{Tool, ToolContext, ToolError, ToolIo, ToolOutput};

    /// Una carpeta de trabajo temporal con su contexto.
    pub(crate) struct Sandbox {
        pub dir: TempDir,
        pub context: ToolContext,
    }

    impl Sandbox {
        pub(crate) fn new() -> Self {
            let dir = tempfile::tempdir().expect("carpeta temporal");
            // La ruta real: en macOS y Windows la temporal pasa por enlaces.
            let root = std::fs::canonicalize(dir.path()).expect("ruta real");
            let root = root.to_string_lossy();
            let root = root.strip_prefix(r"\\?\").unwrap_or(&root).to_owned();
            let home = dir.path().join("__casa").to_string_lossy().into_owned();
            Self { context: ToolContext::new(root, home, None), dir }
        }

        /// Con estos secretos (nombre, valor) y este `pass_env`.
        pub(crate) fn with_secrets(mut self, values: &[(&str, &str)], pass_env: &[&str]) -> Self {
            let set = mayo_permissions::secrets::SecretSet::new(
                values
                    .iter()
                    .map(|(name, value)| ((*name).to_owned(), (*value).to_owned()))
                    .collect(),
            );
            self.context = self.context.clone().with_secrets(
                std::sync::Arc::new(set),
                pass_env.iter().map(|name| (*name).to_owned()).collect(),
            );
            self
        }

        pub(crate) fn write(&self, name: &str, content: &str) {
            let path = self.dir.path().join(name);
            if let Some(parent) = path.parent() {
                std::fs::create_dir_all(parent).expect("crea carpeta");
            }
            std::fs::write(path, content).expect("escribe");
        }

        /// Escribe un archivo que el agente ya «leyó» (como tras un fs_read).
        pub(crate) fn known(&self, name: &str, content: &str) {
            self.write(name, content);
            self.context.files.record(&self.context.resolve(name).path, content.as_bytes());
        }

        /// Temporales de escritura que quedaron en la raíz (no debería haber).
        pub(crate) fn leftovers(&self) -> Vec<String> {
            std::fs::read_dir(self.dir.path())
                .expect("lee")
                .flatten()
                .map(|entry| entry.file_name().to_string_lossy().into_owned())
                .filter(|name| name.ends_with(".tmp"))
                .collect()
        }

        pub(crate) fn read(&self, name: &str) -> String {
            std::fs::read_to_string(self.dir.path().join(name)).expect("lee")
        }

        pub(crate) async fn run(
            &self,
            tool: &dyn Tool,
            input: Value,
        ) -> Result<ToolOutput, ToolError> {
            tool.plan(&input, &self.context)?;
            tool.run(input, &self.context, ToolIo::default()).await
        }

        /// Corre y devuelve el texto para el modelo.
        pub(crate) async fn text(&self, tool: &dyn Tool, input: Value) -> String {
            let output = self.run(tool, input).await.expect("la herramienta funciona");
            match output.content {
                Value::String(text) => text,
                other => other.to_string(),
            }
        }
    }
}
