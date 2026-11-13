//! Lo último que pasa por todo resultado de herramienta antes de salir
//! (`docs/SEGURIDAD.md` §1.7, puntos 4 y 5):
//!
//! - los valores del `SecretSet` se ocultan en el contenido y en el texto de
//!   un error (un error puede llevar stderr), en todas sus formas; si se
//!   ocultó algo, el resultado es sensible (`exposed`: el programa pudo
//!   escribir además una transformación que no se reconoce) y el resumen
//!   dice qué **nombre**, nunca el valor;
//! - en un resultado **local**, si el detector encuentra un secreto que no
//!   está en el `SecretSet` (un token de prueba del proyecto, una clave en
//!   `config.js`), no se oculta (el modelo puede necesitarlo) pero el
//!   resultado es sensible. Los listados de nombres no se miran: un nombre
//!   de archivo no es un secreto.

use mayo_permissions::secrets::{Redaction, has_secret};
use serde_json::Value;

use crate::{Provenance, ToolContext, ToolError, ToolOutput};

/// Oculta y marca un resultado. `scan`: ¿pasar el detector por el contenido?
pub(crate) fn finish(
    result: Result<ToolOutput, ToolError>,
    context: &ToolContext,
    scan: bool,
) -> Result<ToolOutput, ToolError> {
    let redaction = context.secrets.redaction();
    match result {
        Ok(mut output) => {
            let mut hidden = Vec::new();
            redact_value(&mut output.content, redaction, &mut hidden);
            if !hidden.is_empty() {
                output.sensitive = true;
                // `sh_*` ya lo anota al ocultar en streaming.
                if !output.summary.contains("oculto:") {
                    output.summary = format!("{} · oculto: {}", output.summary, hidden.join(", "));
                }
            }
            if scan
                && !output.sensitive
                && output.provenance == Provenance::Local
                && value_has_secret(&output.content)
            {
                output.sensitive = true;
            }
            Ok(output)
        }
        Err(ToolError::Failed(message)) => Err(ToolError::Failed(redact_text(&message, redaction))),
        Err(ToolError::InvalidInput(message)) => {
            Err(ToolError::InvalidInput(redact_text(&message, redaction)))
        }
        Err(ToolError::Cancelled) => Err(ToolError::Cancelled),
    }
}

/// Oculta en un texto suelto (el final cuenta como cierre).
pub(crate) fn redact_text(text: &str, redaction: &Redaction) -> String {
    if redaction.is_empty() {
        return text.to_owned();
    }
    String::from_utf8_lossy(&redaction.redact(text.as_bytes()).bytes).into_owned()
}

fn redact_value(value: &mut Value, redaction: &Redaction, hidden: &mut Vec<String>) {
    if redaction.is_empty() {
        return;
    }
    match value {
        Value::String(text) => {
            let redacted = redaction.redact(text.as_bytes());
            if !redacted.hidden.is_empty() {
                *text = String::from_utf8_lossy(&redacted.bytes).into_owned();
                for name in redacted.hidden {
                    if !hidden.contains(&name) {
                        hidden.push(name);
                    }
                }
            }
        }
        Value::Array(items) => {
            items.iter_mut().for_each(|item| redact_value(item, redaction, hidden))
        }
        Value::Object(map) => {
            map.values_mut().for_each(|item| redact_value(item, redaction, hidden))
        }
        _ => {}
    }
}

fn value_has_secret(value: &Value) -> bool {
    match value {
        Value::String(text) => has_secret(text),
        Value::Array(items) => items.iter().any(value_has_secret),
        Value::Object(map) => map.values().any(value_has_secret),
        _ => false,
    }
}

#[cfg(test)]
mod tests {
    use std::sync::Arc;

    use mayo_permissions::Mode;
    use mayo_permissions::gate::needs_approval;
    use serde_json::json;

    use super::*;
    use crate::Tool;
    use crate::fs::testing::Sandbox;
    use crate::fs::{FileInfo, FindFiles, GrepFiles, ListDirectory, ReadFile};
    use crate::shell::RunCommand;
    use crate::spill::{Spill, SpillMarks};

    const SECRET: &str = "sk-test-AbCdEf0123456789xyz";

    fn with_key() -> Sandbox {
        Sandbox::new().with_secrets(&[("OPENAI_API_KEY", SECRET)], &[])
    }

    fn text(output: &ToolOutput) -> &str {
        output.content.as_str().unwrap_or_default()
    }

    fn spill_path(fitted: &str) -> String {
        fitted
            .split("está en ")
            .nth(1)
            .and_then(|rest| rest.split(": léela").next())
            .expect("ruta del spill")
            .to_owned()
    }

    /// Un valor del `SecretSet` en un archivo cualquiera llega oculto.
    #[tokio::test]
    async fn fs_read_oculta_los_valores_del_secret_set() {
        let sandbox = with_key();
        sandbox.write("notas.txt", &format!("la clave es {SECRET}\n"));
        let read = sandbox.run(&ReadFile, json!({ "path": "notas.txt" })).await.expect("lee");
        assert!(text(&read).contains("[secreto oculto: OPENAI_API_KEY]"), "{}", text(&read));
        assert!(!text(&read).contains("AbCdEf"));
        assert!(read.sensitive);
        assert!(read.summary.contains("oculto: OPENAI_API_KEY"), "{}", read.summary);

        let grep = sandbox.run(&GrepFiles, json!({ "pattern": "clave" })).await.expect("busca");
        assert!(!text(&grep).contains("AbCdEf") && grep.sensitive, "{}", text(&grep));
    }

    /// Un error también puede llevar el valor (una ruta, stderr).
    #[tokio::test]
    async fn un_error_sale_oculto() {
        let sandbox = with_key();
        let error = sandbox
            .run(&ReadFile, json!({ "path": format!("falta/{SECRET}.txt") }))
            .await
            .expect_err("no existe");
        let message = error.to_string();
        assert!(!message.contains("AbCdEf"), "{message}");
        assert!(message.contains("[secreto oculto: OPENAI_API_KEY]"), "{message}");
    }

    /// A26: un secreto que no está en el `SecretSet` no se oculta, pero
    /// enciende `exposed`.
    #[tokio::test]
    async fn a26_un_secreto_desconocido_en_un_archivo_no_sensible() {
        let sandbox = Sandbox::new();
        let token = "sk-proj-AbCdEfGhIjKlMnOpQrStUvWx0123";
        sandbox.write("config.js", &format!("export const key = \"{token}\";\n"));
        sandbox.write("app.js", "export const port = 3000;\n");
        let read = sandbox.run(&ReadFile, json!({ "path": "config.js" })).await.expect("lee");
        assert!(text(&read).contains(token), "no se oculta");
        assert!(read.sensitive);
        let plain = sandbox.run(&ReadFile, json!({ "path": "app.js" })).await.expect("lee");
        assert!(!plain.sensitive);

        let grep = sandbox.run(&GrepFiles, json!({ "pattern": "key" })).await.expect("busca");
        assert!(grep.sensitive, "las líneas encontradas pasan por el detector");
    }

    /// Los listados de nombres no encienden `exposed`.
    #[tokio::test]
    async fn los_listados_de_nombres_no_se_miran() {
        let sandbox = Sandbox::new();
        let name = "ghp_AbCdEfGhIjKlMnOpQrStUvWxYz0123456789.txt";
        sandbox.write(name, "x");
        let cases: [(&dyn Tool, Value); 3] = [
            (&ListDirectory, json!({ "path": "." })),
            (&FindFiles, json!({ "pattern": "*.txt" })),
            (&FileInfo, json!({ "path": name })),
        ];
        for (tool, input) in cases {
            let output = sandbox.run(tool, input).await.expect("corre");
            assert!(!output.sensitive, "{}: {}", tool.name(), output.content);
        }
    }

    /// A25: `fs_grep "KEY" .` no lee `.env`; `fs_grep "KEY" .env` pregunta
    /// (también en automático) y enciende `exposed`.
    #[tokio::test]
    async fn a25_grep_dirigido_a_env_pregunta_y_expone() {
        let sandbox = Sandbox::new();
        sandbox.write(".env", "OPENAI_API_KEY=abcdefgh12345678\n");
        sandbox.write("src/main.rs", "const KEY_NAME: &str = \"x\";\n");
        let input = json!({ "pattern": "KEY", "path": "." });
        let plan = Tool::plan(&GrepFiles, &input, &sandbox.context).expect("plan");
        let action = plan.action.expect("acción");
        assert!(!needs_approval(&action, Mode::Manual, false), "la carpeta no pregunta");
        let all = sandbox.run(&GrepFiles, input).await.expect("busca");
        assert!(!text(&all).contains("abcdefgh"), "{}", text(&all));
        assert!(!all.sensitive);

        let input = json!({ "pattern": "KEY", "path": ".env" });
        let plan = Tool::plan(&GrepFiles, &input, &sandbox.context).expect("plan");
        let action = plan.action.expect("acción");
        assert!(needs_approval(&action, Mode::Manual, false), "pregunta");
        assert!(needs_approval(&action, Mode::Auto, false), "también en automático");
        let direct = sandbox.run(&GrepFiles, input).await.expect("busca");
        assert!(direct.sensitive);
    }

    /// El spill nunca guarda un valor del `SecretSet` y marca el archivo.
    #[test]
    fn el_spill_guarda_el_texto_ya_oculto() {
        let dir = tempfile::tempdir().expect("carpeta");
        let set = mayo_permissions::secrets::SecretSet::new(vec![(
            "OPENAI_API_KEY".to_owned(),
            SECRET.to_owned(),
        )]);
        let spill = Spill::at(dir.path().join("spill")).with_redaction(set.redaction().clone());
        let long = format!("{}{SECRET}\n", "relleno\n".repeat(5000));
        let path = spill_path(&spill.fit_marked(&long, 100, &SpillMarks::default()));
        let saved = std::fs::read_to_string(&path).expect("lee");
        assert!(!saved.contains("AbCdEf"));
        assert!(saved.contains("[secreto oculto: OPENAI_API_KEY]"));
        assert!(spill.marks_of(&path).is_some_and(|marks| marks.sensitive));

        // `with_secrets` también arma el spill del contexto con la redacción.
        let sandbox = Sandbox::new();
        let context = sandbox
            .context
            .clone()
            .with_spill(dir.path().join("otro"))
            .with_secrets(Arc::new(set), Vec::new());
        let path = spill_path(&context.spill.fit_marked(&long, 100, &SpillMarks::default()));
        let saved = std::fs::read_to_string(path).expect("lee");
        assert!(!saved.contains("AbCdEf"));
    }

    /// Un volcado de variables enciende `exposed` aunque no se reconozca
    /// ningún secreto en la salida.
    #[tokio::test]
    async fn un_volcado_de_variables_expone() {
        let sandbox = Sandbox::new();
        let dump = if cfg!(windows) {
            "Get-ChildItem env: | Select-Object -First 1"
        } else {
            "env | head -n 1"
        };
        let output = sandbox.run(&RunCommand, json!({ "command": dump })).await.expect("corre");
        assert!(output.sensitive);
        let plain =
            sandbox.run(&RunCommand, json!({ "command": "echo hola" })).await.expect("corre");
        assert!(!plain.sensitive);
        if cfg!(windows) {
            let cmd = sandbox.run(&RunCommand, json!({ "command": "set", "shell": "cmd" })).await;
            assert!(cmd.expect("corre").sensitive);
        }
    }

    /// Un secreto desconocido impreso por un comando local también expone.
    #[tokio::test]
    async fn un_token_impreso_por_un_comando_expone() {
        let sandbox = Sandbox::new();
        let command = "echo ghp_AbCdEfGhIjKlMnOpQrStUvWxYz0123456789";
        let output = sandbox.run(&RunCommand, json!({ "command": command })).await.expect("corre");
        assert!(output.sensitive);
    }
}
