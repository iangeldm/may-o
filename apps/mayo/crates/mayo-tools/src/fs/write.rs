use std::path::Path;

use mayo_permissions::gate::Action;
use serde::Deserialize;
use serde_json::{Value, json};

use super::atomic::write_atomic;
use super::{MAX_FILE_BYTES, looks_binary, object, require};
use crate::text::{count, human_size};
use crate::{Plan, ToolContext, ToolError, ToolIo, ToolOutput, TypedTool};

/// Escribe `bytes` en `path` de forma atómica, comprueba que quedó como se
/// pidió y anota el contenido nuevo como visto.
fn commit(context: &ToolContext, path: &str, bytes: &[u8]) -> Result<bool, ToolError> {
    let existed = write_atomic(Path::new(path), bytes)
        .map_err(|error| ToolError::io("escribir", &context.display(path), &error))?;
    // Lo escrito se relee: un disco lleno o un filtro del sistema no pasan
    // por «hecho».
    match std::fs::read(path) {
        Ok(back) if back == bytes => {}
        Ok(_) => {
            context.files.forget(path);
            return Err(ToolError::failed(format!(
                "Escribí {} pero al releerlo no coincide con lo pedido (otro programa lo cambió \
                 a la vez). Vuelve a leerlo con fs_read antes de seguir.",
                context.display(path)
            )));
        }
        Err(error) => {
            context.files.forget(path);
            return Err(ToolError::io("comprobar", &context.display(path), &error));
        }
    }
    context.files.record(path, bytes);
    Ok(existed)
}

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
        carpetas que falten. Si el archivo ya existe tienes que haberlo leído antes con fs_read \
        (y no puede haber cambiado desde entonces). Para cambiar una parte de un archivo que ya \
        existe usa fs_edit: es más seguro y gasta menos.";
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
        let shown = context.display(&target.path);
        let path = Path::new(&target.path);
        match std::fs::read(path) {
            // Ya existe: solo se pisa lo que se leyó y sigue igual.
            Ok(current) => {
                context.files.require_fresh(&target.path, &shown, &current, "sobrescribirlo")?;
            }
            Err(error) if error.kind() == std::io::ErrorKind::NotFound => {}
            Err(error) => return Err(ToolError::io("leer", &shown, &error)),
        }
        if let Some(parent) = path.parent() {
            std::fs::create_dir_all(parent)
                .map_err(|error| ToolError::io("crear la carpeta de", &shown, &error))?;
        }
        let existed = commit(context, &target.path, input.content.as_bytes())?;
        let lines = count(input.content.lines().count(), "línea", "líneas");
        let size = human_size(input.content.len() as u64);
        let verb = if existed { "Sobrescrito" } else { "Creado" };
        Ok(ToolOutput::text(
            format!("{verb} {shown} ({lines}, {size})."),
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
        `replace_all`. Tienes que haber leído el archivo antes con fs_read (si cambió desde \
        entonces, vuelve a leerlo); copia el texto tal cual, sin los números de línea.";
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
        let metadata = std::fs::metadata(&target.path)
            .map_err(|error| ToolError::io("leer", &shown, &error))?;
        if metadata.is_dir() {
            return Err(ToolError::failed(format!("{shown} es una carpeta, no un archivo.")));
        }
        if metadata.len() > MAX_FILE_BYTES {
            return Err(ToolError::failed(format!(
                "{shown} pesa {}: es demasiado grande para editarlo aquí.",
                human_size(metadata.len())
            )));
        }
        let bytes =
            std::fs::read(&target.path).map_err(|error| ToolError::io("leer", &shown, &error))?;
        context.files.require_fresh(&target.path, &shown, &bytes, "editarlo")?;
        if looks_binary(&bytes) {
            return Err(ToolError::failed(format!("{shown} es binario: no se edita como texto.")));
        }
        // Reescribir un archivo que no es UTF-8 dañaría lo que no se entiende.
        let Ok(text) = String::from_utf8(bytes) else {
            return Err(ToolError::failed(format!(
                "{shown} no es UTF-8 válido: editarlo aquí dañaría sus caracteres. Usa un \
                 comando que respete su codificación."
            )));
        };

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
        commit(context, &target.path, updated.as_bytes())?;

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

// ---- fs_delete -------------------------------------------------------------

#[derive(Debug, Clone, Copy)]
pub struct DeleteFile;

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct DeleteInput {
    path: String,
}

/// Qué hay en la ruta, sin seguir un enlace final.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum Kind {
    File,
    Directory,
    Link,
}

fn kind_of(path: &str, shown: &str) -> Result<Kind, ToolError> {
    let metadata =
        std::fs::symlink_metadata(path).map_err(|error| ToolError::io("borrar", shown, &error))?;
    Ok(if metadata.file_type().is_symlink() {
        Kind::Link
    } else if metadata.is_dir() {
        Kind::Directory
    } else {
        Kind::File
    })
}

impl TypedTool for DeleteFile {
    const NAME: &'static str = "fs_delete";
    const DESCRIPTION: &'static str = "Borra un archivo, un enlace o una carpeta VACÍA. No tiene \
        vuelta atrás y siempre pide permiso a la persona. Un archivo tienes que haberlo leído \
        antes con fs_read (o consultado con fs_info si es binario) y no puede haber cambiado \
        desde entonces. De un enlace se borra el enlace, nunca a lo que apunta. No borra \
        carpetas con contenido.";
    type Input = DeleteInput;

    fn schema() -> Value {
        object(
            json!({
                "path": { "type": "string", "description": "Ruta del archivo, el enlace o la carpeta vacía a borrar." },
            }),
            &["path"],
        )
    }

    fn plan(&self, input: &DeleteInput, context: &ToolContext) -> Result<Plan, ToolError> {
        require(&input.path, "path")?;
        let target = context.resolve(&input.path);
        let shown = context.display(&target.path);
        if shown == "." {
            return Err(ToolError::InvalidInput("no borro la carpeta de trabajo".into()));
        }
        let what = match kind_of(&target.path, &shown) {
            Ok(Kind::File) => "",
            Ok(Kind::Directory) => " (carpeta vacía)",
            Ok(Kind::Link) => " (el enlace, no su destino)",
            Err(_) => return Err(ToolError::InvalidInput(format!("{shown} no existe"))),
        };
        Ok(Plan {
            summary: format!("Borrar {shown}{what}"),
            subject: target.path.clone(),
            // Borrar pregunta cada vez: no se recuerda.
            remember: Vec::new(),
            action: Some(Action::Delete { target }),
        })
    }

    async fn run(
        &self,
        input: DeleteInput,
        context: &ToolContext,
        _io: ToolIo,
    ) -> Result<ToolOutput, ToolError> {
        let target = context.resolve(&input.path);
        let shown = context.display(&target.path);
        let path = Path::new(&target.path);
        let io = |error: std::io::Error| ToolError::io("borrar", &shown, &error);
        let summary = match kind_of(&target.path, &shown)? {
            Kind::Link => {
                // En Windows un enlace a carpeta (o una junction) se quita
                // como carpeta; nunca se entra en lo que apunta.
                std::fs::remove_file(path).or_else(|_| std::fs::remove_dir(path)).map_err(io)?;
                "enlace borrado"
            }
            Kind::Directory => {
                std::fs::remove_dir(path).map_err(|error| {
                    let empty = std::fs::read_dir(path).is_ok_and(|mut dir| dir.next().is_none());
                    if empty {
                        ToolError::io("borrar", &shown, &error)
                    } else {
                        ToolError::failed(format!(
                            "{shown} no está vacía y fs_delete no borra carpetas con contenido. \
                             Borra antes lo que tiene, o dile a la persona qué quieres quitar."
                        ))
                    }
                })?;
                "carpeta borrada"
            }
            Kind::File => {
                context.files.require_seen(&target.path, &shown, "borrarlo")?;
                std::fs::remove_file(path).map_err(io)?;
                "archivo borrado"
            }
        };
        context.files.forget(&target.path);
        Ok(ToolOutput::text(format!("Borrado {shown}."), summary))
    }
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;
    use crate::Tool;
    use crate::fs::ReadFile;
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

        // Lo que el agente creó ya lo conoce: puede sobrescribirlo.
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
    async fn no_sobrescribe_lo_que_no_leyo_ni_lo_que_cambio() {
        let sandbox = Sandbox::new();
        sandbox.write("ajeno.txt", "de la persona\n");
        let overwrite = json!({ "path": "ajeno.txt", "content": "mío\n" });

        let unread = sandbox.run(&WriteFile, overwrite.clone()).await.expect_err("sin leer");
        assert!(unread.to_string().contains("No has leído ajeno.txt"), "{unread}");
        assert_eq!(sandbox.read("ajeno.txt"), "de la persona\n", "no se tocó");

        sandbox.text(&ReadFile, json!({ "path": "ajeno.txt" })).await;
        // Alguien lo cambia entre la lectura y la escritura.
        sandbox.write("ajeno.txt", "la persona siguió escribiendo\n");
        let stale = sandbox.run(&WriteFile, overwrite.clone()).await.expect_err("cambió");
        assert!(stale.to_string().contains("cambió desde que lo leíste"), "{stale}");
        assert_eq!(sandbox.read("ajeno.txt"), "la persona siguió escribiendo\n");

        // Tras releer, sí.
        sandbox.text(&ReadFile, json!({ "path": "ajeno.txt" })).await;
        sandbox.run(&WriteFile, overwrite).await.expect("sobrescribe");
        assert_eq!(sandbox.read("ajeno.txt"), "mío\n");
        assert!(sandbox.leftovers().is_empty(), "sin temporales: {:?}", sandbox.leftovers());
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
        sandbox.known("a.rs", "fn uno() {}\nfn dos() {}\nfn tres() {}\n");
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

        // Una segunda edición seguida funciona sin releer: el agente sabe cómo quedó.
        sandbox
            .run(&EditFile, json!({ "path": "a.rs", "old_string": "    2", "new_string": "    3" }))
            .await
            .expect("edita otra vez");
        assert!(sandbox.read("a.rs").contains("    3"));
    }

    #[tokio::test]
    async fn no_edita_sin_leer_ni_sobre_un_cambio_externo() {
        let sandbox = Sandbox::new();
        sandbox.write("a.txt", "x = 1\n");
        let edit = json!({ "path": "a.txt", "old_string": "x = 1", "new_string": "x = 2" });

        let unread = sandbox.run(&EditFile, edit.clone()).await.expect_err("sin leer");
        assert!(unread.to_string().contains("fs_read antes de editarlo"), "{unread}");

        sandbox.text(&ReadFile, json!({ "path": "a.txt" })).await;
        sandbox.write("a.txt", "x = 1\ny = 9\n");
        let stale = sandbox.run(&EditFile, edit.clone()).await.expect_err("cambió");
        assert!(stale.to_string().contains("cambió desde que lo leíste"), "{stale}");
        assert_eq!(sandbox.read("a.txt"), "x = 1\ny = 9\n", "el cambio ajeno sigue ahí");

        sandbox.text(&ReadFile, json!({ "path": "a.txt" })).await;
        sandbox.run(&EditFile, edit).await.expect("edita");
        assert_eq!(sandbox.read("a.txt"), "x = 2\ny = 9\n");
    }

    #[tokio::test]
    async fn no_edita_a_ciegas() {
        let sandbox = Sandbox::new();
        sandbox.known("a.txt", "x = 1\nx = 1\n");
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
        sandbox.known("w.txt", "uno\r\ndos\r\ntres\r\n");
        sandbox
            .run(
                &EditFile,
                json!({ "path": "w.txt", "old_string": "uno\ndos", "new_string": "1\n2" }),
            )
            .await
            .expect("edita");
        assert_eq!(sandbox.read("w.txt"), "1\r\n2\r\ntres\r\n");
    }

    #[tokio::test]
    async fn no_dania_archivos_que_no_son_utf8() {
        let sandbox = Sandbox::new();
        let latin1 = b"caf\xe9 solo\n";
        std::fs::write(sandbox.dir.path().join("latin.txt"), latin1).expect("escribe");
        sandbox.context.files.record(&sandbox.context.resolve("latin.txt").path, latin1);
        let error = sandbox
            .run(
                &EditFile,
                json!({ "path": "latin.txt", "old_string": "solo", "new_string": "doble" }),
            )
            .await
            .expect_err("no edita");
        assert!(error.to_string().contains("no es UTF-8"), "{error}");
        assert_eq!(std::fs::read(sandbox.dir.path().join("latin.txt")).expect("lee"), latin1);
    }

    #[tokio::test]
    async fn borra_solo_lo_que_vio_y_nunca_carpetas_con_contenido() {
        let sandbox = Sandbox::new();
        sandbox.write("viejo.txt", "adiós\n");
        sandbox.write("llena/dentro.txt", "x");
        std::fs::create_dir(sandbox.dir.path().join("vacia")).expect("crea");

        let plan = Tool::plan(&DeleteFile, &json!({ "path": "viejo.txt" }), &sandbox.context)
            .expect("plan");
        assert_eq!(plan.summary, "Borrar viejo.txt");
        assert!(matches!(plan.action, Some(Action::Delete { .. })));
        assert_eq!(plan.class(), mayo_protocol::PermissionClass::Destructive);
        assert!(!plan.can_remember(), "borrar pregunta cada vez");

        let unread = sandbox.run(&DeleteFile, json!({ "path": "viejo.txt" })).await;
        assert!(unread.expect_err("sin leer").to_string().contains("No has leído viejo.txt"));
        assert!(sandbox.dir.path().join("viejo.txt").exists());

        sandbox.text(&ReadFile, json!({ "path": "viejo.txt" })).await;
        sandbox.write("viejo.txt", "cambió\n");
        let stale = sandbox.run(&DeleteFile, json!({ "path": "viejo.txt" })).await;
        assert!(stale.expect_err("cambió").to_string().contains("cambió desde que lo leíste"));

        sandbox.text(&ReadFile, json!({ "path": "viejo.txt" })).await;
        let deleted =
            sandbox.run(&DeleteFile, json!({ "path": "viejo.txt" })).await.expect("borra");
        assert_eq!(deleted.summary, "archivo borrado");
        assert!(!sandbox.dir.path().join("viejo.txt").exists());

        let full = sandbox.run(&DeleteFile, json!({ "path": "llena" })).await.expect_err("llena");
        assert!(full.to_string().contains("no está vacía"), "{full}");
        assert!(sandbox.dir.path().join("llena/dentro.txt").exists());
        let empty = sandbox.run(&DeleteFile, json!({ "path": "vacia" })).await.expect("borra");
        assert_eq!(empty.summary, "carpeta borrada");

        for invalid in [json!({ "path": "no-hay.txt" }), json!({ "path": "." }), json!({})] {
            assert!(
                matches!(
                    Tool::plan(&DeleteFile, &invalid, &sandbox.context),
                    Err(ToolError::InvalidInput(_))
                ),
                "{invalid}"
            );
        }
    }

    #[cfg(unix)]
    #[tokio::test]
    async fn de_un_enlace_se_borra_el_enlace_no_el_destino() {
        let sandbox = Sandbox::new();
        sandbox.write("real/dato.txt", "importante");
        let link = sandbox.dir.path().join("atajo");
        std::os::unix::fs::symlink(sandbox.dir.path().join("real"), &link).expect("enlace");
        let deleted = sandbox.run(&DeleteFile, json!({ "path": "atajo" })).await.expect("borra");
        assert_eq!(deleted.summary, "enlace borrado");
        assert!(std::fs::symlink_metadata(&link).is_err());
        assert_eq!(sandbox.read("real/dato.txt"), "importante");
    }
}
