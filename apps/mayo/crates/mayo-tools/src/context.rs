use std::path::Path;
use std::sync::Arc;

use mayo_permissions::hardline::DataHome;
use mayo_permissions::path::{PathContext, Platform, ResolvedPath, is_sensitive, resolve_path};
use mayo_permissions::secrets::SecretSet;

use crate::Provenance;
use crate::fs::FileTracker;
use crate::shell::ProcessManager;
use crate::spill::{Spill, SpillMarks};

/// Dónde trabaja el agente. Toda ruta que escribe el modelo pasa por
/// [`ToolContext::resolve`] antes de tocar el disco.
#[derive(Debug, Clone)]
pub struct ToolContext {
    /// La carpeta de trabajo de la conversación (absoluta).
    pub workspace: String,
    /// La carpeta de la persona.
    pub home: String,
    /// Carpetas con nombre («escritorio» → su ruta), en minúsculas y sin tildes.
    pub known: Vec<(String, String)>,
    /// `C:\Windows`.
    pub system_root: Option<String>,
    /// Los procesos en segundo plano de esta sesión.
    pub processes: Arc<ProcessManager>,
    /// Los archivos que el agente leyó en esta sesión y cómo estaban.
    pub files: Arc<FileTracker>,
    /// Dónde se guardan enteras las salidas que no caben en el contexto.
    pub spill: Arc<Spill>,
    /// Los valores secretos que `mayo` conoce: se ocultan en toda salida
    /// (`docs/SEGURIDAD.md` §1.7). Solo lectura.
    pub secrets: Arc<SecretSet>,
    /// `[shell] pass_env` de la persona: variables que los hijos ven además
    /// de la base de su plataforma.
    pub pass_env: Arc<[String]>,
    /// La carpeta de datos de este `mayo` (`<home>`, también con
    /// `MAYO_HOME`): ni se lee ni se escribe, salvo el spill.
    pub data_home: Option<Arc<DataHome>>,
}

/// Carpetas de la persona y cómo se las nombra.
const USER_FOLDERS: &[(&str, &[&str])] = &[
    ("Desktop", &["escritorio", "desktop"]),
    ("Documents", &["documentos", "documents"]),
    ("Downloads", &["descargas", "downloads"]),
    ("Pictures", &["imagenes", "pictures"]),
    ("Music", &["musica", "music"]),
    ("Videos", &["videos"]),
];

impl ToolContext {
    /// El contexto de este equipo, a partir de las variables de entorno.
    pub fn detect(workspace: impl Into<String>) -> Self {
        let env = |name: &str| std::env::var(name).ok().filter(|value| !value.is_empty());
        let home = env("USERPROFILE").or_else(|| env("HOME")).unwrap_or_default();
        Self::new(workspace, home, env("SystemRoot"))
    }

    pub fn new(
        workspace: impl Into<String>,
        home: impl Into<String>,
        system_root: Option<String>,
    ) -> Self {
        let home = home.into();
        let mut known = Vec::new();
        if !home.is_empty() {
            for (folder, names) in USER_FOLDERS {
                let path = Path::new(&home).join(folder);
                if path.is_dir() {
                    let path = path.to_string_lossy().into_owned();
                    known.extend(names.iter().map(|name| ((*name).to_owned(), path.clone())));
                }
            }
        }
        Self {
            workspace: workspace.into(),
            home,
            known,
            system_root,
            processes: Arc::new(ProcessManager::default()),
            files: Arc::new(FileTracker::default()),
            spill: Arc::new(Spill::disabled()),
            secrets: Arc::new(SecretSet::empty()),
            pass_env: Arc::from([]),
            data_home: None,
        }
    }

    /// Guarda las salidas enormes en `dir` (`<home>/data/spill`).
    #[must_use]
    pub fn with_spill(mut self, dir: impl Into<std::path::PathBuf>) -> Self {
        self.spill = Arc::new(Spill::at(dir).with_redaction(self.secrets.redaction().clone()));
        self
    }

    /// La carpeta de datos de `mayo` (`<home>`): se protege por su ruta
    /// real y por la escrita (en macOS `/var` es `/private/var`; en Windows
    /// una carpeta temporal puede llegar como `RUNNER~1`).
    #[must_use]
    pub fn with_data_home(mut self, root: &str) -> Self {
        let real = std::fs::canonicalize(root).map_or_else(
            |_| root.to_owned(),
            |real| {
                let text = real.to_string_lossy();
                text.strip_prefix(r"\\?\").unwrap_or(&text).to_owned()
            },
        );
        self.data_home =
            Some(Arc::new(DataHome::new(&real, &self.home).with_alias(root, &self.home)));
        self
    }

    /// Los secretos que se ocultan y las variables que pasan a los hijos.
    #[must_use]
    pub fn with_secrets(mut self, secrets: Arc<SecretSet>, pass_env: Vec<String>) -> Self {
        self.secrets = secrets;
        self.pass_env = Arc::from(pass_env);
        // El spill oculta los mismos secretos (se arma de nuevo: aún vacío).
        if let Some(dir) = self.spill.dir().map(Path::to_path_buf) {
            self.spill = Arc::new(Spill::at(dir).with_redaction(self.secrets.redaction().clone()));
        }
        self
    }

    /// La ruta como la escribió el modelo → absoluta y clasificada
    /// (sigue enlaces: lo que apunta afuera cuenta como afuera).
    pub fn resolve(&self, raw: &str) -> ResolvedPath {
        let known: Vec<(&str, &str)> =
            self.known.iter().map(|(name, path)| (name.as_str(), path.as_str())).collect();
        resolve_path(
            raw,
            &PathContext {
                workspace: &self.workspace,
                home: &self.home,
                known: &known,
                system_root: self.system_root.as_deref(),
                platform: Platform::local(),
                realpath: None,
                jail: None,
            },
        )
    }

    /// De dónde viene lo que se lee de `target` (`docs/SEGURIDAD.md` §1.1): un
    /// archivo de spill trae las marcas de la salida que guarda; fuera de la
    /// carpeta de trabajo (Descargas, lo bajado) es externo; una ruta
    /// sensible enciende `exposed`.
    pub fn read_marks(&self, target: &ResolvedPath) -> SpillMarks {
        if let Some(marks) = self.spill.marks_of(&target.path) {
            return SpillMarks { sensitive: marks.sensitive || target.sensitive, ..marks };
        }
        SpillMarks {
            provenance: if target.inside {
                Provenance::Local
            } else {
                Provenance::External { source: target.path.clone() }
            },
            sensitive: target.sensitive,
        }
    }

    /// ¿La ruta (ya absoluta) guarda secretos? Sin tocar el disco.
    pub fn is_sensitive(&self, path: &str) -> bool {
        is_sensitive(path, &self.home, Platform::local())
    }

    /// La ruta para mostrar: relativa a la carpeta de trabajo si cuelga de ella.
    pub fn display(&self, path: &str) -> String {
        let root = self.workspace.trim_end_matches(['\\', '/']);
        let same = |a: &str, b: &str| {
            if cfg!(windows) { a.eq_ignore_ascii_case(b) } else { a == b }
        };
        if same(path, root) {
            return ".".to_owned();
        }
        match path.get(..root.len()).zip(path.get(root.len()..)) {
            Some((head, rest)) if same(head, root) && rest.starts_with(['\\', '/']) => {
                rest[1..].replace('\\', "/")
            }
            _ => path.to_owned(),
        }
    }
}
