//! `mayo doctor`: cada cosa que `mayo` necesita, comprobada de verdad.

use std::process::ExitCode;

use mayo_core::process_env;
use mayo_providers::catalog::Kind;
use mayo_providers::{find_provider, parse_model_id};

use crate::context::Context;

enum Check {
    Ok(String),
    Warn(String),
    Fail(String),
}

pub async fn run(context: &Context) -> ExitCode {
    let checks = [
        ("Carpeta de datos", data_dir(context)),
        ("Base de datos", database(context)),
        ("Secretos", secrets(context)),
        ("Cuenta de May-O", account(context).await),
        ("Modelo", model(context)),
        ("Proveedor", provider(context).await),
        ("git", program("git", &["--version"])),
    ];
    let mut failed = false;
    for (name, check) in checks {
        let (mark, detail) = match check {
            Check::Ok(detail) => ("✓", detail),
            Check::Warn(detail) => ("!", detail),
            Check::Fail(detail) => {
                failed = true;
                ("✗", detail)
            }
        };
        println!("{mark} {name:<17} {detail}");
    }
    println!("\nmayo {} · {}", env!("CARGO_PKG_VERSION"), context.home.root().display());
    if failed { ExitCode::FAILURE } else { ExitCode::SUCCESS }
}

fn data_dir(context: &Context) -> Check {
    let probe = context.home.data_dir().join(".doctor");
    match std::fs::write(&probe, b"ok").and_then(|()| std::fs::remove_file(&probe)) {
        Ok(()) => Check::Ok(context.home.data_dir().display().to_string()),
        Err(error) => Check::Fail(format!("no se puede escribir: {error}")),
    }
}

fn database(context: &Context) -> Check {
    match context.open_store().and_then(|store| Ok(store.schema_version()?)) {
        Ok(version) => Check::Ok(format!("SQLite, esquema {version}")),
        Err(error) => Check::Fail(format!("{error:#}")),
    }
}

/// Escribe, lee y borra una entrada de prueba en el almacén de secretos.
fn secrets(context: &Context) -> Check {
    let store = context.secrets.store();
    let probe = "doctor:probe";
    let round_trip = store
        .set(probe, "ok")
        .and_then(|()| store.get(probe))
        .and_then(|value| store.delete(probe).map(|()| value));
    match round_trip {
        Ok(Some(value)) if value == "ok" => Check::Ok(store.name().to_owned()),
        Ok(_) => Check::Fail(format!("{}: guardé un valor y no volvió", store.name())),
        Err(error) => Check::Fail(error.to_string()),
    }
}

/// La sesión guardada, renovada de verdad contra May-O Server.
async fn account(context: &Context) -> Check {
    let account = crate::account::account(context);
    let Some(session) = account.session() else {
        return Check::Warn("sin sesión (opcional): `mayo login`".into());
    };
    let email = session.user.map(|user| user.email).unwrap_or_default();
    match account.get_json("/profile").await {
        Ok(_) => Check::Ok(format!("{email} · {}", account.api_url())),
        Err(error) => Check::Fail(error.to_string()),
    }
}

fn model(context: &Context) -> Check {
    match &context.config.model {
        Some(model) => Check::Ok(model.clone()),
        None => Check::Warn("sin elegir: `mayo providers set <proveedor> --model <modelo>`".into()),
    }
}

/// Llama de verdad al proveedor del modelo elegido (lista sus modelos).
async fn provider(context: &Context) -> Check {
    let Some(model) = &context.config.model else {
        return Check::Warn("sin modelo no hay proveedor que probar".into());
    };
    let (source, model_id) = parse_model_id(model);
    let Some(info) = find_provider(source) else {
        return Check::Fail(format!("no conozco «{source}»"));
    };
    let key = context.secrets.provider_key(source, &process_env).map(|(key, _)| key);
    let account = crate::account::account(context);
    let provider: mayo_providers::SharedProvider = if key.is_some() || info.kind == Kind::Local {
        mayo_providers::catalog::build(
            info,
            context.config.base_url(source).map(str::to_owned),
            key,
        )
    } else if account.session().is_some() {
        std::sync::Arc::new(mayo_providers::remote::Remote::new(info.id, account))
    } else {
        return Check::Fail(format!("falta la clave de {} (o `mayo login`)", info.name));
    };
    match provider.list_models().await {
        Ok(models) if models.is_empty() || models.iter().any(|id| id == model_id) => {
            Check::Ok(format!("{} responde", info.name))
        }
        Ok(_) => Check::Warn(format!("{} responde, pero no lista «{model_id}»", info.name)),
        Err(error) => Check::Fail(error.to_string()),
    }
}

fn program(name: &str, args: &[&str]) -> Check {
    match std::process::Command::new(name).args(args).output() {
        Ok(output) if output.status.success() => {
            Check::Ok(String::from_utf8_lossy(&output.stdout).trim().to_owned())
        }
        Ok(_) | Err(_) => Check::Warn(format!("no encuentro `{name}` en el PATH")),
    }
}
