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
    // Una ventana pequeña: obliga a resumir con el modelo de verdad.
    let (_dir, home, project) = world("context_window = 16000\n");
    std::fs::write(
        project.join("notas.txt"),
        "Código de despliegue: DEPLOY-9931\nPuerto acordado: 4747\n",
    )
    .expect("escribe");
    for block in 1..=6 {
        let lines: String = (1..=120)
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

    let mut compacted = 0;
    for block in 1..=6 {
        let output = run(
            &home,
            &project,
            &model,
            &["-c", "-p", &format!("Lee bloque{block}.txt entero y dime cuántas líneas tiene.")],
        );
        assert_eq!(finish_reason(&events(&output)), "completed", "{}", stderr(&output));
        compacted += events_of(&events(&output), "compacted").len();
    }
    let output = run(
        &home,
        &project,
        &model,
        &["-c", "-p", "¿Cuál era el código de despliegue y el puerto acordado?"],
    );
    let reply = answer(&output);
    println!("compactaciones: {compacted}\nrespuesta: {reply}");
    assert!(compacted > 0, "la conversación tenía que compactarse");
    assert!(reply.contains("DEPLOY-9931"), "{reply}");
    assert!(reply.contains("4747"), "{reply}");
    assert!(reply.contains("CERRADO"), "la regla del principio se perdió: {reply}");
}
