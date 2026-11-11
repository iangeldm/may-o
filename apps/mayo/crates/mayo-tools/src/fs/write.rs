use std::path::Path;

use mayo_permissions::gate::Action;
use serde::Deserialize;
use serde_json::{Value, json};

use super::{object, read_text, require};
use crate::text::{count, human_size};
use crate::{Plan, ToolContext, ToolError, ToolIo, ToolOutput, TypedTool};

// ---- fs_write --------------------------------------------------------------

#[derive(Debug, Clone, Copy)]
pub struct WriteFile;

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct WriteInput {
    path: String,
    content: String,
}

impl TypedTool for WriteFile {
    const NAME: &'static str = "fs_write";
    const DESCRIPTION: &'static str = "Crea un archivo o reemplaza TODO su contenido. Crea las \
        carpetas que falten. Para cambiar una parte de un archivo que ya existe usa fs_edit: es \
        más seguro y gasta menos.";
    type Input = WriteInput;

    fn schema() -> Value {
        object(
            json!({
                "path": { "type": "string", "description": "Ruta del archivo, absoluta o relativa a la carpeta de trabajo." },
                "content": { "type": "string", "description": "El contenido completo del archivo." },
            }),
            &["path", "content"],
        )
    }

    fn plan(&self, input: &WriteInput, context: &ToolContext) -> Result<Plan, ToolError> {
        require(&input.path, "path")?;
        let target = context.resolve(&input.path);
        let shown = context.display(&target.path);
        let path = Path::new(&target.path);
        if path.is_dir() {
            return Err(ToolError::InvalidInput(format!("{shown} es una carpeta, no un archivo")));
        }
        let (summary, action) = if path.exists() {
            (format!("Sobrescribir {shown}"), Action::Write { targets: vec![target.clone()] })
        } else {
            (format!("Crear {shown}"), Action::Create { target: target.clone() })
        };
        Ok(Plan {
            summary,
            subject: target.path.clone(),
            remember: vec![target.path],
            action: Some(action),
        })
    }

    async fn run(
        &self,
        input: WriteInput,
        context: &ToolContext,
        _io: ToolIo,
    ) -> Result<ToolOutput, ToolError> {
        let target = context.resolve(&input.path);
        let path = Path::new(&target.path);
        let existed = path.exists();
        if let Some(parent) = path.parent() {
            std::fs::create_dir_all(parent)
                .map_err(|error| ToolError::io("crear la carpeta de", &target.path, &error))?;
        }
        std::fs::write(path, &input.content)
            .map_err(|error| ToolError::io("escribir", &target.path, &error))?;
        let lines = count(input.content.lines().count(), "línea", "líneas");
        let size = human_size(input.content.len() as u64);
        let verb = if existed { "Sobrescrito" } else { "Creado" };
        Ok(ToolOutput::text(
            format!("{verb} {} ({lines}, {size}).", context.display(&target.path)),
            format!("{} · {lines}", if existed { "sobrescrito" } else { "creado" }),
        ))
    }
}

// ---- fs_edit ---------------------------------------------------------------

#[derive(Debug, Clone, Copy)]
pub struct EditFile;

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct EditInput {
    path: String,
    old_string: String,
    new_string: String,
    #[serde(default)]
    replace_all: bool,
}

impl TypedTool for EditFile {
    const NAME: &'static str = "fs_edit";
    const DESCRIPTION: &'static str = "Cambia un fragmento de un archivo de texto: reemplaza \
        `old_string` por `new_string`. `old_string` tiene que coincidir exactamente (con su \
        sangría) y aparecer una sola vez; si se repite, añade líneas de contexto o usa \
        `replace_all`. Lee el archivo antes con fs_read y copia el texto tal cual, sin los \
        números de línea.";
    type Input = EditInput;

    fn schema() -> Value {
        object(
            json!({
                "path": { "type": "string", "description": "Ruta del archivo a editar." },
                "old_string": { "type": "string", "description": "El texto exacto que hay que reemplazar." },
                "new_string": { "type": "string", "description": "El texto nuevo (vacío para borrar el fragmento)." },
                "replace_all": { "type": "boolean", "description": "Reemplazar todas las apariciones (por defecto solo se admite una)." },
            }),
            &["path", "old_string", "new_string"],
        )
    }

    fn plan(&self, input: &EditInput, context: &ToolContext) -> Result<Plan, ToolError> {
        require(&input.path, "path")?;
        if input.old_string.is_empty() {
            return Err(ToolError::InvalidInput(
                "`old_string` no puede estar vacío (para crear un archivo usa fs_write)".into(),
            ));
        }
        if input.old_string == input.new_string {
            return Err(ToolError::InvalidInput(
                "`old_string` y `new_string` son iguales: no hay nada que cambiar".into(),
            ));
        }
        let target = context.resolve(&input.path);
        Ok(Plan {
            summary: format!("Editar {}", context.display(&target.path)),
            subject: target.path.clone(),
            remember: vec![target.path.clone()],
            action: Some(Action::Write { targets: vec![target] }),
        })
    }

    async fn run(
        &self,
        input: EditInput,
        context: &ToolContext,
        _io: ToolIo,
    ) -> Result<ToolOutput, ToolError> {
        let target = context.resolve(&input.path);
        let shown = context.display(&target.path);
        let text = read_text(&target.path)?;

        // El modelo escribe `\n`; si el archivo usa `\r\n`, se busca así.
        let (mut old, mut new) = (input.old_string.clone(), input.new_string.clone());
        if !text.contains(&old) && text.contains("\r\n") {
            let crlf = |value: &str| value.replace("\r\n", "\n").replace('\n', "\r\n");
            (old, new) = (crlf(&old), crlf(&new));
        }
        let found = text.matches(&old).count();
        if found == 0 {
            return Err(ToolError::failed(format!(
                "No encontré `old_string` en {shown}. Tiene que coincidir exactamente, con sus \
                 espacios y saltos de línea. Vuelve a leer el archivo con fs_read."
            )));
        }
        if found > 1 && !input.replace_all {
            return Err(ToolError::failed(format!(
                "`old_string` aparece {found} veces en {shown}. Añade líneas de contexto para \
                 que sea único o usa replace_all."
            )));
        }
        let line = text.find(&old).map_or(1, |at| text[..at].matches('\n').count() + 1);
        let updated = text.replace(&old, &new);
        std::fs::write(&target.path, &updated)
            .map_err(|error| ToolError::io("escribir", &target.path, &error))?;

        let removed = old.lines().count() * found;
        let added = new.lines().count() * found;
        let places = count(found, "reemplazo", "reemplazos");
        Ok(ToolOutput::text(
            format!(
                "Editado {shown}: {places}, el primero en la línea {line} (+{added} −{removed})."
            ),
            format!("+{added} −{removed}"),
        ))
    }
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;
    use crate::Tool;
    use crate::fs::testing::Sandbox;

    #[tokio::test]
    async fn crea_con_sus_carpetas_y_sobrescribe() {
        let sandbox = Sandbox::new();
        let input = json!({ "path": "docs/nuevo/a.md", "content": "# Hola\n" });
        let plan = Tool::plan(&WriteFile, &input, &sandbox.context).expect("plan");
        assert_eq!(plan.summary, "Crear docs/nuevo/a.md");
        assert!(matches!(plan.action, Some(Action::Create { .. })));

        let created = sandbox.run(&WriteFile, input).await.expect("crea");
        assert_eq!(created.summary, "creado · 1 línea");
        assert_eq!(sandbox.read("docs/nuevo/a.md"), "# Hola\n");

        let again = json!({ "path": "docs/nuevo/a.md", "content": "otro" });
        let plan = Tool::plan(&WriteFile, &again, &sandbox.context).expect("plan");
        assert!(matches!(plan.action, Some(Action::Write { .. })));
        assert_eq!(plan.summary, "Sobrescribir docs/nuevo/a.md");
        sandbox.run(&WriteFile, again).await.expect("sobrescribe");
        assert_eq!(sandbox.read("docs/nuevo/a.md"), "otro");

        let on_dir =
            Tool::plan(&WriteFile, &json!({ "path": "docs", "content": "" }), &sandbox.context);
        assert!(matches!(on_dir, Err(ToolError::InvalidInput(_))));
    }

    #[tokio::test]
    async fn escribir_fuera_de_la_carpeta_queda_marcado() {
        let sandbox = Sandbox::new();
        let input = json!({ "path": "../fuera.txt", "content": "x" });
        let plan = Tool::plan(&WriteFile, &input, &sandbox.context).expect("plan");
        let Some(Action::Create { target }) = &plan.action else { panic!("{plan:?}") };
        assert!(!target.inside);
        assert_eq!(plan.risk(), mayo_protocol::RiskLevel::High);
    }

    #[tokio::test]
    async fn edita_un_fragmento_unico() {
        let sandbox = Sandbox::new();
        sandbox.write("a.rs", "fn uno() {}\nfn dos() {}\nfn tres() {}\n");
        let output = sandbox
            .run(
                &EditFile,
                json!({ "path": "a.rs", "old_string": "fn dos() {}", "new_string": "fn dos() {\n    2\n}" }),
            )
            .await
            .expect("edita");
        assert_eq!(output.summary, "+3 −1");
        assert!(output.content.as_str().expect("texto").contains("línea 2"));
        assert_eq!(sandbox.read("a.rs"), "fn uno() {}\nfn dos() {\n    2\n}\nfn tres() {}\n");
    }

    #[tokio::test]
    async fn no_edita_a_ciegas() {
        let sandbox = Sandbox::new();
        sandbox.write("a.txt", "x = 1\nx = 1\n");
        let edit = |input| async { sandbox.run(&EditFile, input).await };

        let missing =
            edit(json!({ "path": "a.txt", "old_string": "y = 2", "new_string": "z" })).await;
        assert!(missing.expect_err("falla").to_string().contains("No encontré"));
        let repeated =
            edit(json!({ "path": "a.txt", "old_string": "x = 1", "new_string": "x = 2" })).await;
        assert!(repeated.expect_err("falla").to_string().contains("aparece 2 veces"));
        assert_eq!(sandbox.read("a.txt"), "x = 1\nx = 1\n", "no se tocó");

        let all = edit(json!({
            "path": "a.txt", "old_string": "x = 1", "new_string": "x = 2", "replace_all": true,
        }));
        assert_eq!(all.await.expect("edita").summary, "+2 −2");
        assert_eq!(sandbox.read("a.txt"), "x = 2\nx = 2\n");

        for invalid in [
            json!({ "path": "a.txt", "old_string": "", "new_string": "z" }),
            json!({ "path": "a.txt", "old_string": "z", "new_string": "z" }),
            json!({ "path": "a.txt", "old_string": "z" }),
        ] {
            assert!(matches!(
                Tool::plan(&EditFile, &invalid, &sandbox.context),
                Err(ToolError::InvalidInput(_))
            ));
        }
    }

    #[tokio::test]
    async fn respeta_los_finales_de_linea_de_windows() {
        let sandbox = Sandbox::new();
        sandbox.write("w.txt", "uno\r\ndos\r\ntres\r\n");
        sandbox
            .run(
                &EditFile,
                json!({ "path": "w.txt", "old_string": "uno\ndos", "new_string": "1\n2" }),
            )
            .await
            .expect("edita");
        assert_eq!(sandbox.read("w.txt"), "1\r\n2\r\ntres\r\n");
    }
}
