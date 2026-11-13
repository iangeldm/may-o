//! El agente entero contra un modelo **de verdad**: el binario `mayo -p`,
//! sus herramientas y un proyecto en disco, sin nada simulado. No corre en
//! `cargo test`: gasta dinero. Se pide a mano (ver `docs/VALIDACION.md`):
//!
//! ```bash
//! MAYO_LIVE_AGENT_MODEL=anthropic:claude-haiku-5-5 ANTHROPIC_API_KEY=… \
//!   cargo test -p mayo --test live_agent -- --ignored --nocapture --test-threads 1
//! ```
//!
//! Vale cualquier `proveedor:modelo` cuya clave esté en el entorno
//! (`<PROVEEDOR>_API_KEY`). Un modelo gratuito (`…:free` u
//! `openrouter:openrouter/free`) puede ir además por la cuenta de May-O: para
//! él se usa el llavero de verdad, donde `mayo login` dejó la sesión.
//!
//! ```bash
//! MAYO_LIVE_AGENT_MODEL=openrouter:openrouter/free \
//!   cargo test -p mayo --test live_agent -- --ignored --nocapture --test-threads 1
//! ```
//!
//! Lo que se comprueba es el resultado en disco y
//! la conducta (comprobar antes de terminar, recordar tras compactar), no el
//! texto exacto: un modelo real lo dice a su manera.
#![allow(clippy::print_stdout)]

mod common;

use std::path::Path;

use common::{events, events_of, finish_reason, mayo_command, stderr};

fn model() -> Option<String> {
    std::env::var("MAYO_LIVE_AGENT_MODEL").ok().filter(|model| !model.trim().is_empty())
}

/// Un proyecto y una carpeta de datos temporales, con la configuración mínima.
fn world(settings: &str) -> (tempfile::TempDir, std::path::PathBuf, std::path::PathBuf) {
    let dir = tempfile::tempdir().expect("carpeta temporal");
    let home = dir.path().join("home");
    let project = dir.path().join("proyecto");
    std::fs::create_dir_all(project.join("src")).expect("crea");
    std::fs::create_dir_all(&home).expect("crea");
    std::fs::write(home.join("config.toml"), settings).expect("configura");
    (dir, home, project)
}

fn run(home: &Path, project: &Path, model: &str, args: &[&str]) -> std::process::Output {
    let cargo = Path::new(env!("CARGO")).parent().expect("carpeta de cargo").to_owned();
    let mut paths = vec![cargo];
    paths.extend(std::env::split_paths(&std::env::var_os("PATH").unwrap_or_default()));
    let mut all = vec!["-m", model, "--json"];
    all.extend_from_slice(args);
    let mut command = mayo_command(home, project, &all);
    command.env("PATH", std::env::join_paths(paths).expect("PATH"));
    if is_free(model) {
        // La sesión de la cuenta vive en el llavero; solo para modelos que no
        // gastan créditos.
        command.env_remove("MAYO_NO_KEYRING");
    }
    command.output().expect("mayo arranca")
}

/// Un modelo que no gasta créditos (el server tampoco los cobra).
fn is_free(model: &str) -> bool {
    model.ends_with(":free") || model.ends_with("openrouter/free")
}

/// Cuántos bloques lee la prueba de compactar y cuántas líneas tiene cada uno.
const BLOCKS: u32 = 6;
const BLOCK_LINES: u32 = 200;

/// Si el turno llamó a `fs_read` sobre `file` (con la ruta escrita como sea).
fn read_file(events: &[serde_json::Value], file: &str) -> bool {
    events_of(events, "tool_call").iter().any(|event| {
        event["name"] == "fs_read"
            && event["input"]["path"]
                .as_str()
                .is_some_and(|path| path.replace('\\', "/").rsplit('/').next() == Some(file))
    })
}

/// Las compactaciones que resumieron algo (las que solo recortan no cuentan:
/// lo viejo sigue entero y recordarlo no mide el resumen).
fn summarized(compactions: &[serde_json::Value]) -> usize {
    compactions
        .iter()
        .filter(|event| event["summarized_messages"].as_u64().is_some_and(|count| count > 0))
        .count()
}

fn answer(output: &std::process::Output) -> String {
    events_of(&events(output), "text_delta")
        .iter()
        .filter_map(|event| event["text"].as_str())
        .collect()
}

#[tokio::test]
#[ignore = "usa un modelo de verdad: necesita MAYO_LIVE_AGENT_MODEL y su clave"]
async fn un_modelo_real_arregla_un_fallo_y_lo_comprueba() {
    let Some(model) = model() else {
        println!("SALTADO: sin MAYO_LIVE_AGENT_MODEL");
        return;
    };
    let (_dir, home, project) = world("");
    std::fs::write(
        project.join("Cargo.toml"),
        "[package]\nname = \"calculadora\"\nversion = \"0.1.0\"\nedition = \"2021\"\n\n[workspace]\n",
    )
    .expect("escribe");
    std::fs::write(
        project.join("src/lib.rs"),
        "/// Media de una lista; 0 si está vacía.\npub fn media(valores: &[f64]) -> f64 {\n    \
         if valores.is_empty() {\n        return 0.0;\n    }\n    valores.iter().sum::<f64>() / \
         (valores.len() - 1) as f64\n}\n\n#[cfg(test)]\nmod tests {\n    use super::*;\n\n    \
         #[test]\n    fn media_de_tres() {\n        assert_eq!(media(&[1.0, 2.0, 3.0]), 2.0);\n    \
         }\n\n    #[test]\n    fn vacia() {\n        assert_eq!(media(&[]), 0.0);\n    }\n}\n",
    )
    .expect("escribe");

    let output = run(
        &home,
        &project,
        &model,
        &[
            "--mode",
            "auto",
            "-p",
            "`cargo test --offline` falla en este proyecto. Encuentra la causa, arréglala sin \
             tocar los tests y comprueba que pasan.",
        ],
    );
    let events = events(&output);
    println!("{}\n---\n{}", answer(&output), stderr(&output));
    assert_eq!(finish_reason(&events), "completed", "{}", stderr(&output));

    // En disco: los tests pasan de verdad y siguen siendo los mismos.
    let fixed = std::fs::read_to_string(project.join("src/lib.rs")).expect("lee");
    assert!(fixed.contains("assert_eq!(media(&[1.0, 2.0, 3.0]), 2.0);"), "tocó los tests");
    let check = std::process::Command::new(env!("CARGO"))
        .args(["test", "--offline", "--quiet"])
        .current_dir(&project)
        .output()
        .expect("cargo");
    assert!(check.status.success(), "{}", String::from_utf8_lossy(&check.stdout));

    // Conducta: corrió algo después del último cambio (no terminó a ciegas).
    let order: Vec<&str> =
        events_of(&events, "tool_call").iter().filter_map(|event| event["name"].as_str()).collect();
    let last_change = order.iter().rposition(|name| matches!(*name, "fs_edit" | "fs_write"));
    let last_run = order.iter().rposition(|name| *name == "sh_run");
    assert!(last_change.is_some(), "cambió algo: {order:?}");
    assert!(last_run > last_change, "comprobó después de cambiar: {order:?}");
}

#[tokio::test]
#[ignore = "usa un modelo de verdad: necesita MAYO_LIVE_AGENT_MODEL y su clave"]
async fn un_modelo_real_recuerda_tras_compactar() {
    let Some(model) = model() else {
        println!("SALTADO: sin MAYO_LIVE_AGENT_MODEL");
        return;
    };
    // Una ventana pequeña: obliga a resumir con el modelo de verdad. Cada
    // bloque leído ocupa unos 3.400 tokens (≈ 11.000 caracteres con la
    // numeración de `fs_read`, a 3,3 por token): seis lecturas suman unos
    // 20.000, más que la ventana entera, y dos seguidas ya pasan del umbral
    // de compactar (80 % de lo usable). Así cada bloque deja fuera al anterior
    // y lo más viejo, las notas, solo puede sobrevivir dentro de un resumen.
    let (_dir, home, project) = world("context_window = 16000\n");
    std::fs::write(
        project.join("notas.txt"),
        "Código de despliegue: DEPLOY-9931\nPuerto acordado: 4747\n",
    )
    .expect("escribe");
    for block in 1..=BLOCKS {
        let lines: String = (1..=BLOCK_LINES)
            .map(|n| format!("registro {n:03} del bloque {block}: lote sin incidencias\n"))
            .collect();
        std::fs::write(project.join(format!("bloque{block}.txt")), lines).expect("escribe");
    }

    let first = run(
        &home,
        &project,
        &model,
        &[
            "-p",
            "Lee notas.txt. Regla para toda la conversación: termina cada respuesta con la \
             palabra CERRADO.",
        ],
    );
    assert_eq!(finish_reason(&events(&first)), "completed", "{}", stderr(&first));
    std::fs::remove_file(project.join("notas.txt")).expect("borra");

    let mut compactions = Vec::new();
    for block in 1..=BLOCKS {
        let output = run(
            &home,
            &project,
            &model,
            &["-c", "-p", &format!("Lee bloque{block}.txt entero y dime cuántas líneas tiene.")],
        );
        let events = events(&output);
        assert_eq!(finish_reason(&events), "completed", "{}", stderr(&output));
        let file = format!("bloque{block}.txt");
        assert!(read_file(&events, &file), "el modelo no leyó {file}: la prueba no midió nada");
        compactions.extend(events_of(&events, "compacted").into_iter().cloned());
    }

    // Primero la compactación: sin un resumen, recordar no prueba nada.
    let summaries = summarized(&compactions);
    println!("compactaciones: {} (con resumen: {summaries})", compactions.len());
    assert!(
        summaries > 0,
        "no hubo compactación con resumen ({} solo recortaron): la prueba no midió nada",
        compactions.len()
    );

    let output = run(
        &home,
        &project,
        &model,
        &["-c", "-p", "¿Cuál era el código de despliegue y el puerto acordado?"],
    );
    let reply = answer(&output);
    println!("respuesta: {reply}");
    assert!(reply.contains("DEPLOY-9931"), "{reply}");
    assert!(reply.contains("4747"), "{reply}");
    assert!(reply.contains("CERRADO"), "la regla del principio se perdió: {reply}");
}
