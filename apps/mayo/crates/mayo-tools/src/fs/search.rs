//! Buscar archivos por nombre (`fs_find`) y por contenido (`fs_grep`).
//!
//! Las dos recorren la carpeta respetando `.gitignore` (no entran en
//! `node_modules` ni `target`), no siguen enlaces y se saltan los archivos
//! con secretos (`.env`, llaves): leer esos pide permiso uno por uno.

use std::path::Path;

use globset::{Glob, GlobBuilder, GlobMatcher};
use ignore::WalkBuilder;
use regex::RegexBuilder;
use serde::Deserialize;
use serde_json::{Value, json};
use tokio_util::sync::CancellationToken;

use super::{looks_binary, object, read_plan, require};
use crate::text::{MAX_OUTPUT_CHARS, clip, count};
use crate::{Plan, ToolContext, ToolError, ToolIo, ToolOutput, TypedTool};

const MAX_FOUND: usize = 200;
const DEFAULT_MATCHES: usize = 100;
const MAX_MATCHES: usize = 500;
/// Los archivos más grandes no se abren al buscar por contenido.
const MAX_GREP_BYTES: u64 = 5 * 1024 * 1024;
const MAX_MATCH_CHARS: usize = 300;

fn glob(pattern: &str) -> Result<GlobMatcher, ToolError> {
    GlobBuilder::new(pattern)
        .case_insensitive(cfg!(windows))
        .build()
        .map(|glob: Glob| glob.compile_matcher())
        .map_err(|error| ToolError::InvalidInput(format!("patrón glob inválido: {error}")))
}

/// La ruta de `path` dentro de `root`, con `/`.
fn relative(path: &Path, root: &Path) -> String {
    path.strip_prefix(root).unwrap_or(path).to_string_lossy().replace('\\', "/")
}

/// ¿El patrón casa con la ruta relativa? Sin `/` se compara con el nombre.
fn glob_matches(matcher: &GlobMatcher, pattern: &str, relative: &str) -> bool {
    if pattern.contains('/') {
        matcher.is_match(relative)
    } else {
        matcher.is_match(relative.rsplit('/').next().unwrap_or(relative))
    }
}

/// Los archivos de `root`, en orden estable. `visit` devuelve `false` para parar.
fn walk(
    root: &Path,
    context: &ToolContext,
    cancel: &CancellationToken,
    mut visit: impl FnMut(&Path, &str) -> bool,
) -> Result<(), ToolError> {
    let walker = WalkBuilder::new(root)
        // Los ocultos sí (`.github`, `.env.example`); `.git` no.
        .hidden(false)
        .filter_entry(|entry| entry.file_name() != ".git")
        .sort_by_file_name(std::cmp::Ord::cmp)
        .build();
    for entry in walker.flatten() {
        if cancel.is_cancelled() {
            return Err(ToolError::Cancelled);
        }
        if !entry.file_type().is_some_and(|kind| kind.is_file()) {
            continue;
        }
        let path = entry.path();
        if context.is_sensitive(&path.to_string_lossy()) {
            continue;
        }
        if !visit(path, &relative(path, root)) {
            break;
        }
    }
    Ok(())
}

fn existing_dir(path: &str) -> Result<(), ToolError> {
    match std::fs::metadata(path) {
        Ok(metadata) if metadata.is_dir() => Ok(()),
        Ok(_) => Err(ToolError::failed(format!("{path} es un archivo, no una carpeta."))),
        Err(error) => Err(ToolError::io("buscar en", path, &error)),
    }
}

// ---- fs_find ---------------------------------------------------------------

#[derive(Debug, Clone, Copy)]
pub struct FindFiles;

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct FindInput {
    pattern: String,
    path: Option<String>,
}

impl TypedTool for FindFiles {
    const NAME: &'static str = "fs_find";
    const SCANS_CONTENT: bool = false;
    const DESCRIPTION: &'static str = "Busca archivos por nombre con un patrón glob \
        (`*.rs`, `src/**/*.test.ts`, `Cargo.toml`) en una carpeta y todas sus subcarpetas. \
        Respeta .gitignore. Devuelve las rutas relativas a la carpeta buscada.";
    type Input = FindInput;

    fn schema() -> Value {
        object(
            json!({
                "pattern": { "type": "string", "description": "Patrón glob. Sin `/` se compara con el nombre del archivo; con `/`, con la ruta relativa." },
                "path": { "type": "string", "description": "Carpeta donde buscar. Sin ella, la carpeta de trabajo." },
            }),
            &["pattern"],
        )
    }

    fn plan(&self, input: &FindInput, context: &ToolContext) -> Result<Plan, ToolError> {
        require(&input.pattern, "pattern")?;
        glob(&input.pattern)?;
        let (mut plan, target) =
            read_plan("Buscar en", input.path.as_deref().unwrap_or("."), context);
        plan.summary =
            format!("Buscar archivos «{}» en {}", input.pattern, context.display(&target.path));
        Ok(plan)
    }

    async fn run(
        &self,
        input: FindInput,
        context: &ToolContext,
        io: ToolIo,
    ) -> Result<ToolOutput, ToolError> {
        let target = context.resolve(input.path.as_deref().unwrap_or("."));
        existing_dir(&target.path)?;
        let matcher = glob(&input.pattern)?;
        let context = context.clone();
        let found = tokio::task::spawn_blocking(move || {
            let mut found = Vec::new();
            let mut more = false;
            walk(Path::new(&target.path), &context, &io.cancel, |_, relative| {
                if glob_matches(&matcher, &input.pattern, relative) {
                    if found.len() == MAX_FOUND {
                        more = true;
                        return false;
                    }
                    found.push(relative.to_owned());
                }
                true
            })?;
            Ok::<_, ToolError>((found, more))
        })
        .await
        .map_err(|error| ToolError::failed(format!("La búsqueda falló: {error}")))??;

        let (found, more) = found;
        if found.is_empty() {
            return Ok(ToolOutput::text("Ningún archivo coincide.", "sin resultados"));
        }
        let mut out = found.join("\n");
        if more {
            out.push_str(&format!("\n… hay más de {MAX_FOUND}: afina el patrón o la carpeta."));
        }
        let summary = count(found.len(), "archivo", "archivos");
        Ok(ToolOutput::text(out, if more { format!("{summary} o más") } else { summary }))
    }
}

// ---- fs_grep ---------------------------------------------------------------

#[derive(Debug, Clone, Copy)]
pub struct GrepFiles;

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct GrepInput {
    pattern: String,
    path: Option<String>,
    glob: Option<String>,
    #[serde(default)]
    ignore_case: bool,
    max_results: Option<usize>,
}

fn regex(input: &GrepInput) -> Result<regex::Regex, ToolError> {
    RegexBuilder::new(&input.pattern)
        .case_insensitive(input.ignore_case)
        .build()
        .map_err(|error| ToolError::InvalidInput(format!("expresión regular inválida: {error}")))
}

impl TypedTool for GrepFiles {
    const NAME: &'static str = "fs_grep";
    const DESCRIPTION: &'static str = "Busca texto dentro de los archivos con una expresión \
        regular, en un archivo o en una carpeta y sus subcarpetas. Respeta .gitignore y se \
        salta los binarios. Devuelve `ruta:línea: texto` por cada coincidencia.";
    type Input = GrepInput;

    fn schema() -> Value {
        object(
            json!({
                "pattern": { "type": "string", "description": "Expresión regular (sintaxis de Rust: sin lookaround). Escapa los caracteres especiales para buscar texto literal." },
                "path": { "type": "string", "description": "Archivo o carpeta donde buscar. Sin ella, la carpeta de trabajo." },
                "glob": { "type": "string", "description": "Solo en los archivos que casen con este glob (`*.rs`)." },
                "ignore_case": { "type": "boolean", "description": "No distinguir mayúsculas de minúsculas." },
                "max_results": { "type": "integer", "minimum": 1, "description": "Tope de coincidencias (100 por defecto, 500 como máximo)." },
            }),
            &["pattern"],
        )
    }

    fn plan(&self, input: &GrepInput, context: &ToolContext) -> Result<Plan, ToolError> {
        require(&input.pattern, "pattern")?;
        regex(input)?;
        if let Some(pattern) = &input.glob {
            glob(pattern)?;
        }
        let (mut plan, target) =
            read_plan("Buscar en", input.path.as_deref().unwrap_or("."), context);
        plan.summary = format!("Buscar «{}» en {}", input.pattern, context.display(&target.path));
        Ok(plan)
    }

    async fn run(
        &self,
        input: GrepInput,
        context: &ToolContext,
        io: ToolIo,
    ) -> Result<ToolOutput, ToolError> {
        let target = context.resolve(input.path.as_deref().unwrap_or("."));
        let marks = context.read_marks(&target);
        let root = target.path.clone();
        let metadata =
            std::fs::metadata(&root).map_err(|error| ToolError::io("buscar en", &root, &error))?;
        let pattern = regex(&input)?;
        let filter = match &input.glob {
            Some(text) => Some((glob(text)?, text.clone())),
            None => None,
        };
        let limit = input.max_results.unwrap_or(DEFAULT_MATCHES).clamp(1, MAX_MATCHES);
        let spill = context.spill.clone();
        let context = context.clone();

        let result = tokio::task::spawn_blocking(move || {
            let mut matches: Vec<String> = Vec::new();
            let mut files = 0usize;
            let mut more = false;
            let mut search = |path: &Path, shown: &str| -> bool {
                let small = std::fs::metadata(path).is_ok_and(|m| m.len() <= MAX_GREP_BYTES);
                let Some(bytes) = small.then(|| std::fs::read(path).ok()).flatten() else {
                    return true;
                };
                if looks_binary(&bytes) {
                    return true;
                }
                let text = String::from_utf8_lossy(&bytes);
                let mut hit = false;
                for (index, line) in text.lines().enumerate() {
                    if !pattern.is_match(line) {
                        continue;
                    }
                    if matches.len() == limit {
                        more = true;
                        return false;
                    }
                    hit = true;
                    matches.push(format!(
                        "{shown}:{}: {}",
                        index + 1,
                        clip(line.trim_end(), MAX_MATCH_CHARS)
                    ));
                }
                files += usize::from(hit);
                true
            };
            if metadata.is_dir() {
                walk(Path::new(&root), &context, &io.cancel, |path, relative| match &filter {
                    Some((matcher, text)) if !glob_matches(matcher, text, relative) => true,
                    _ => search(path, relative),
                })?;
            } else {
                // Un archivo pedido por su nombre ya pasó por los permisos.
                search(Path::new(&root), &context.display(&root));
            }
            Ok::<_, ToolError>((matches, files, more))
        })
        .await
        .map_err(|error| ToolError::failed(format!("La búsqueda falló: {error}")))??;

        let (matches, files, more) = result;
        let marked =
            |output: ToolOutput| output.with_marks(marks.provenance.clone(), marks.sensitive);
        if matches.is_empty() {
            return Ok(marked(ToolOutput::text("Sin coincidencias.", "sin coincidencias")));
        }
        let mut out = matches.join("\n");
        if more {
            out.push_str(&format!(
                "\n… hay más de {limit} coincidencias: afina el patrón, la carpeta o el glob."
            ));
        }
        let summary = format!(
            "{}{} en {}",
            count(matches.len(), "coincidencia", "coincidencias"),
            if more { " o más" } else { "" },
            count(files, "archivo", "archivos")
        );
        // Lo que no cabe va al spill con las mismas marcas.
        Ok(marked(ToolOutput::text(spill.fit_marked(&out, MAX_OUTPUT_CHARS, &marks), summary)))
    }
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;
    use crate::Tool;
    use crate::fs::testing::Sandbox;

    fn project() -> Sandbox {
        let sandbox = Sandbox::new();
        // Sin repositorio, `ignore` no lee `.gitignore`: se marca la raíz.
        std::fs::create_dir(sandbox.dir.path().join(".git")).expect("crea .git");
        sandbox.write(".git/config", "[core]\nsecreto = main\n");
        sandbox.write(".gitignore", "target/\n");
        sandbox.write("src/main.rs", "fn main() {\n    println!(\"Hola\");\n}\n");
        sandbox.write("src/lib.rs", "pub fn hola() {}\n// main no vive aquí\n");
        sandbox.write("target/debug/main.rs", "fn main() {}\n");
        sandbox.write("README.md", "# Proyecto\nfn main en la doc\n");
        sandbox.write(".env", "CLAVE=main\n");
        sandbox.write("logo.bin", "main\0\0");
        sandbox
    }

    #[tokio::test]
    async fn encuentra_por_nombre_respetando_gitignore() {
        let sandbox = project();
        let found = sandbox.text(&FindFiles, json!({ "pattern": "*.rs" })).await;
        assert_eq!(found, "src/lib.rs\nsrc/main.rs");
        let by_path = sandbox.text(&FindFiles, json!({ "pattern": "src/**/main.*" })).await;
        assert_eq!(by_path, "src/main.rs");
        let within = sandbox.text(&FindFiles, json!({ "pattern": "*.rs", "path": "src" })).await;
        assert_eq!(within, "lib.rs\nmain.rs");
        let none = sandbox.run(&FindFiles, json!({ "pattern": "*.py" })).await.expect("busca");
        assert_eq!(none.summary, "sin resultados");
        // Los secretos no salen ni por nombre.
        let hidden = sandbox.text(&FindFiles, json!({ "pattern": ".env*" })).await;
        assert_eq!(hidden, "Ningún archivo coincide.");
    }

    #[tokio::test]
    async fn busca_contenido_sin_abrir_secretos_binarios_ni_ignorados() {
        let sandbox = project();
        let output = sandbox.run(&GrepFiles, json!({ "pattern": "main" })).await.expect("busca");
        assert_eq!(
            output.content,
            json!(
                "README.md:2: fn main en la doc\nsrc/lib.rs:2: // main no vive aquí\nsrc/main.rs:1: fn main() {"
            )
        );
        assert_eq!(output.summary, "3 coincidencias en 3 archivos");

        let filtered = sandbox
            .text(&GrepFiles, json!({ "pattern": "HOLA", "glob": "*.rs", "ignore_case": true }))
            .await;
        assert_eq!(
            filtered,
            "src/lib.rs:1: pub fn hola() {}\nsrc/main.rs:2:     println!(\"Hola\");"
        );

        let one = sandbox.text(&GrepFiles, json!({ "pattern": "^# ", "path": "README.md" })).await;
        assert_eq!(one, "README.md:1: # Proyecto");

        let capped = sandbox.run(&GrepFiles, json!({ "pattern": "main", "max_results": 1 })).await;
        assert_eq!(capped.expect("busca").summary, "1 coincidencia o más en 1 archivo");
    }

    #[tokio::test]
    async fn valida_patrones_y_carpetas() {
        let sandbox = project();
        for (tool, input) in [
            (&GrepFiles as &dyn Tool, json!({ "pattern": "(sin cerrar" })),
            (&GrepFiles, json!({ "pattern": "x", "glob": "[" })),
            (&FindFiles, json!({ "pattern": "[" })),
            (&FindFiles, json!({ "pattern": "" })),
        ] {
            assert!(
                matches!(tool.plan(&input, &sandbox.context), Err(ToolError::InvalidInput(_))),
                "{input}"
            );
        }
        let missing = sandbox.run(&FindFiles, json!({ "pattern": "*", "path": "nada" })).await;
        assert!(missing.expect_err("falla").to_string().contains("no existe"));
    }

    #[tokio::test]
    async fn una_busqueda_cancelada_suelta() {
        let sandbox = project();
        let io = ToolIo::default();
        io.cancel.cancel();
        let result =
            Tool::run(&GrepFiles, json!({ "pattern": "main" }), &sandbox.context, io).await;
        assert_eq!(result, Err(ToolError::Cancelled));
    }
}
