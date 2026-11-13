//! Un escenario de punta a punta con el binario de verdad: `mayo -p` arregla
//! un fallo en un proyecto en disco. Lo único simulado es el modelo (un
//! servidor HTTP local que habla Chat Completions por SSE); el binario, la
//! configuración, la base, los permisos, las herramientas y el disco son los
//! reales.
//!
//! Lo que el «modelo» hace mal a propósito, y `mayo` tiene que encauzar:
//! edita sin haber leído, y da la tarea por terminada sin comprobar nada.

mod common;

use common::{events, mayo, requests, script, text, tool_calls, tool_results};
use serde_json::json;
use wiremock::MockServer;

#[tokio::test(flavor = "multi_thread")]
async fn arregla_un_fallo_leyendo_antes_y_comprobando_despues() {
    let server = MockServer::start().await;
    let dir = tempfile::tempdir().expect("carpeta temporal");
    let home = dir.path().join("home");
    let project = dir.path().join("proyecto");
    std::fs::create_dir_all(project.join("src")).expect("crea");
    std::fs::create_dir_all(&home).expect("crea");
    std::fs::write(
        home.join("config.toml"),
        format!(
            "model = \"custom:modelo\"\n\n[providers.custom]\nbase_url = \"{}/v1\"\n",
            server.uri()
        ),
    )
    .expect("configura");
    let buggy = "pub fn suma(a: i32, b: i32) -> i32 {\n    a - b\n}\n";
    std::fs::write(project.join("src/lib.rs"), buggy).expect("escribe");
    std::fs::write(project.join("README.md"), "# Calculadora\nsuma(a, b)\n").expect("escribe");

    let fix = json!({ "path": "src/lib.rs", "old_string": "a - b", "new_string": "a + b" });
    script(
        &server,
        vec![
            // 1. Edita a ciegas: `mayo` lo frena.
            tool_calls(&[("c1", "fs_edit", fix.clone())]),
            // 2. Ahora sí mira, con dos lecturas a la vez.
            tool_calls(&[
                ("c2", "fs_read", json!({ "path": "src/lib.rs" })),
                ("c3", "fs_grep", json!({ "pattern": "suma" })),
            ]),
            // 3. Edita lo que leyó.
            tool_calls(&[("c4", "fs_edit", fix)]),
            // 4. Da la tarea por hecha sin comprobar: `mayo` se lo pide.
            text(&["Listo, ", "ya suma bien."]),
            // 5. Comprueba (un comando que solo lee no necesita permiso).
            tool_calls(&[("c5", "sh_run", json!({ "command": "echo comprobado" }))]),
            // 6. Termina.
            text(&["Arreglé `suma` en src/lib.rs y lo comprobé."]),
            // 7. La segunda corrida (`-c`).
            text(&["Cambié `a - b` por `a + b`."]),
        ],
    )
    .await;

    let output = mayo(&home, &project, &["-p", "suma() resta: arréglalo", "--json"]);
    let stderr = String::from_utf8_lossy(&output.stderr);
    assert!(output.status.success(), "salió con {:?}: {stderr}", output.status);
    assert_eq!(
        std::fs::read_to_string(project.join("src/lib.rs")).expect("lee"),
        buggy.replace("a - b", "a + b"),
        "el archivo quedó arreglado"
    );
    // La escritura atómica no deja temporales.
    let leftovers: Vec<_> = std::fs::read_dir(project.join("src"))
        .expect("lee")
        .flatten()
        .map(|entry| entry.file_name().to_string_lossy().into_owned())
        .collect();
    assert_eq!(leftovers, vec!["lib.rs"]);

    let sent = requests(&server).await;
    assert_eq!(sent.len(), 6, "{stderr}");
    // Las herramientas viajan en el formato de Chat Completions.
    let offered: Vec<&str> = sent[0]["tools"]
        .as_array()
        .expect("herramientas")
        .iter()
        .filter_map(|tool| tool["function"]["name"].as_str())
        .collect();
    for name in ["fs_read", "fs_edit", "fs_delete", "sh_run", "ctx_recall"] {
        assert!(offered.contains(&name), "falta {name}: {offered:?}");
    }
    // 1 → 2: la edición a ciegas volvió como error, con qué hacer.
    let blind = &tool_results(&sent[1])[0];
    assert!(blind.contains("No has leído src/lib.rs") && blind.contains("fs_read"), "{blind}");
    // 2 → 3: las dos lecturas, cada una con su resultado y en orden.
    let reads = tool_results(&sent[2]);
    assert_eq!(reads.len(), 3);
    assert!(reads[1].contains("a - b"), "{}", reads[1]);
    assert!(
        reads[2].contains("src/lib.rs:1:") && reads[2].contains("README.md:2:"),
        "{}",
        reads[2]
    );
    // 3 → 4: la edición, ya leída, funcionó.
    assert!(tool_results(&sent[3])[3].starts_with("Editado src/lib.rs"));
    // 4 → 5: `mayo` no aceptó el «listo» sin comprobar.
    let nudge = sent[4]["messages"].as_array().expect("mensajes").last().expect("hay").clone();
    assert_eq!(nudge["role"], "user");
    let nudge = nudge["content"].as_str().expect("texto");
    assert!(nudge.contains("[Comprobación antes de terminar]") && nudge.contains("src/lib.rs"));
    // 5 → 6: el comando corrió de verdad.
    assert_eq!(tool_results(&sent[5]).last().map(String::as_str), Some("comprobado"));

    // Lo que vio la cara: cada herramienta con su final, y el turno completo.
    let events = events(&output);
    let finished = |id: &str| {
        events
            .iter()
            .find(|event| event["type"] == "tool_finished" && event["call_id"] == id)
            .map(|event| event["status"].as_str().unwrap_or_default().to_owned())
    };
    assert_eq!(finished("c1").as_deref(), Some("error"));
    for id in ["c2", "c3", "c4", "c5"] {
        assert_eq!(finished(id).as_deref(), Some("ok"), "{id}");
    }
    assert!(
        events.iter().any(|event| event["type"] == "context" && event["window_tokens"] == 32_000)
    );
    // La última línea es `exit` (`docs/SEGURIDAD.md` §1.8); antes, el fin del turno.
    let [.., finished_turn, exit] = events.as_slice() else { panic!("faltan eventos") };
    assert_eq!(
        (finished_turn["type"].as_str(), finished_turn["reason"].as_str()),
        (Some("turn_finished"), Some("completed"))
    );
    assert_eq!((exit["type"].as_str(), exit["code"].as_u64()), (Some("exit"), Some(0)));
    assert!(
        !events.iter().any(|event| event["type"] == "permission_requested"),
        "nada de esto pide permiso"
    );

    // Otra corrida sigue la misma conversación, guardada en disco.
    let again = mayo(&home, &project, &["-c", "-p", "¿qué cambiaste?"]);
    assert!(again.status.success(), "{}", String::from_utf8_lossy(&again.stderr));
    assert_eq!(String::from_utf8_lossy(&again.stdout).trim(), "Cambié `a - b` por `a + b`.");
    let sent = requests(&server).await;
    let history = sent[6]["messages"].as_array().expect("mensajes");
    assert!(history.len() > 12, "lleva toda la conversación: {}", history.len());
    assert_eq!(history.last().expect("hay")["content"], "¿qué cambiaste?");
}

#[tokio::test(flavor = "multi_thread")]
async fn sin_nadie_delante_no_borra_y_lo_dice() {
    let server = MockServer::start().await;
    let dir = tempfile::tempdir().expect("carpeta temporal");
    let home = dir.path().join("home");
    let project = dir.path().join("proyecto");
    std::fs::create_dir_all(&project).expect("crea");
    std::fs::create_dir_all(&home).expect("crea");
    std::fs::write(
        home.join("config.toml"),
        format!(
            "model = \"custom:modelo\"\n\n[providers.custom]\nbase_url = \"{}/v1\"\n",
            server.uri()
        ),
    )
    .expect("configura");
    std::fs::write(project.join("datos.csv"), "a,b\n1,2\n").expect("escribe");

    script(
        &server,
        vec![
            tool_calls(&[("r", "fs_read", json!({ "path": "datos.csv" }))]),
            tool_calls(&[("d", "fs_delete", json!({ "path": "datos.csv" }))]),
            text(&["No pude borrarlo: hace falta tu permiso."]),
        ],
    )
    .await;

    // Ni en modo auto: borrar pregunta siempre, y con -p no hay a quién.
    let output = mayo(&home, &project, &["-p", "borra datos.csv", "--mode", "auto"]);
    // El turno terminó, pero se negó algo que una persona habría podido
    // aprobar: 4 (`docs/SEGURIDAD.md` §1.8).
    assert_eq!(output.status.code(), Some(4), "{}", String::from_utf8_lossy(&output.stderr));
    assert!(project.join("datos.csv").exists(), "el archivo sigue ahí");
    let stderr = String::from_utf8_lossy(&output.stderr);
    assert!(stderr.contains("sin permiso"), "{stderr}");
    assert!(stderr.contains("mayo: negado fs_delete "), "{stderr}");
    let sent = requests(&server).await;
    let denied = tool_results(&sent[2]).last().cloned().unwrap_or_default();
    assert!(denied.contains("No hay nadie presente"), "{denied}");
}
