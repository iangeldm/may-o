//! `mayo providers` y `mayo models`.

use std::io::{IsTerminal, Read, Write};

use anyhow::{Context as _, bail};
use crossterm::event::{Event, KeyCode, KeyEventKind, KeyModifiers};
use mayo_core::config::{set_global_string, set_provider_base_url};
use mayo_core::process_env;
use mayo_core::secrets::KeySource;
use mayo_providers::catalog::{Kind, build};
use mayo_providers::{PROVIDERS, ProviderInfo, find_provider};

use crate::context::Context;

fn known(id: &str) -> anyhow::Result<&'static ProviderInfo> {
    find_provider(id).with_context(|| {
        let ids: Vec<_> = PROVIDERS.iter().map(|provider| provider.id).collect();
        format!("no conozco el proveedor «{id}». Los que hay: {}", ids.join(", "))
    })
}

pub fn list(context: &Context) -> anyhow::Result<()> {
    for provider in PROVIDERS {
        let state = match context.secrets.provider_key(provider.id, &process_env) {
            Some((_, KeySource::Env(name))) => format!("clave en {name}"),
            Some((_, KeySource::Keyring)) => "clave en el llavero".to_owned(),
            None if provider.kind == Kind::Local => "local, sin clave".to_owned(),
            None => "sin clave".to_owned(),
        };
        let url = context.config.base_url(provider.id).map(|url| format!("  → {url}"));
        println!("{:<11} {:<28} {state}{}", provider.id, provider.name, url.unwrap_or_default());
    }
    match &context.config.model {
        Some(model) => println!("\nModelo: {model}"),
        None => {
            println!("\nSin modelo elegido: `mayo providers set <proveedor> --model <modelo>`.")
        }
    }
    Ok(())
}

pub async fn set(
    context: &Context,
    id: &str,
    base_url: Option<String>,
    model: Option<String>,
) -> anyhow::Result<()> {
    let info = known(id)?;
    let key = if info.kind == Kind::Local && std::io::stdin().is_terminal() {
        // Un servidor local no suele pedir clave: solo se guarda la URL.
        None
    } else {
        let key = read_key(info)?;
        (!key.is_empty()).then_some(key)
    };
    if key.is_none() && info.kind != Kind::Local {
        bail!("no llegó ninguna clave");
    }

    // La clave se prueba antes de guardarla.
    let url = base_url.clone().or_else(|| context.config.base_url(id).map(str::to_owned));
    let provider = build(info, url, key.clone());
    let models = provider
        .list_models()
        .await
        .with_context(|| format!("{} no aceptó la conexión; no guardé nada", info.name))?;

    if let Some(key) = &key {
        context.secrets.set_provider_key(id, key)?;
    }
    if let Some(url) = &base_url {
        set_provider_base_url(&context.home, id, Some(url))?;
    }
    println!("{} conectado ({} modelos).", info.name, models.len());

    if let Some(model) = model {
        let full = format!("{id}:{model}");
        if !models.is_empty() && !models.contains(&model) {
            eprintln!("mayo: aviso: {} no lista «{model}».", info.name);
        }
        set_global_string(&context.home, "model", Some(&full))?;
        println!("Modelo predeterminado: {full}");
    } else if context.config.model.is_none() {
        println!("Elige un modelo: `mayo models {id}` y luego `mayo -m {id}:<modelo>`.");
    }
    Ok(())
}

pub fn remove(context: &Context, id: &str) -> anyhow::Result<()> {
    let info = known(id)?;
    context.secrets.delete_provider_key(id)?;
    set_provider_base_url(&context.home, id, None)?;
    println!("{}: clave y URL propia quitadas.", info.name);
    Ok(())
}

pub async fn models(context: &Context, id: Option<&str>) -> anyhow::Result<()> {
    let account = crate::account::account(context);
    let Some(id) = id else {
        // Sin proveedor: los de la cuenta (con las claves guardadas en la web).
        if account.session().is_none() {
            bail!("sin proveedor necesito tu cuenta: `mayo login`, o `mayo models <proveedor>`");
        }
        let models = mayo_providers::remote::account_models(&account).await?;
        if models.is_empty() {
            println!(
                "Tu cuenta no tiene proveedores conectados: agrégalos en la web (Configuración → Proveedores)."
            );
        }
        let mut stdout = std::io::stdout().lock();
        for model in models {
            writeln!(stdout, "{model}")?;
        }
        return Ok(());
    };
    let info = known(id)?;
    let key = context.secrets.provider_key(id, &process_env).map(|(key, _)| key);
    let provider = if key.is_some() || info.kind == Kind::Local {
        build(info, context.config.base_url(id).map(str::to_owned), key)
    } else if account.session().is_some() {
        std::sync::Arc::new(mayo_providers::remote::Remote::new(info.id, account))
    } else {
        bail!("no hay clave de {}: `mayo providers set {id}` o `mayo login`", info.name);
    };
    let models = provider.list_models().await?;
    let mut stdout = std::io::stdout().lock();
    for model in models {
        writeln!(stdout, "{id}:{model}")?;
    }
    Ok(())
}

/// La clave: por stdin si viene de una tubería, o tecleada sin eco.
fn read_key(info: &ProviderInfo) -> anyhow::Result<String> {
    let mut stdin = std::io::stdin();
    if !stdin.is_terminal() {
        let mut key = String::new();
        stdin.read_to_string(&mut key).context("no pude leer la clave de stdin")?;
        return Ok(key.trim().to_owned());
    }
    if let Some(url) = info.key_url {
        eprintln!("Consigue una clave en {url}");
    }
    eprint!("Clave de {} (no se muestra): ", info.name);
    std::io::stderr().flush().ok();

    crossterm::terminal::enable_raw_mode().context("no pude leer sin eco")?;
    let typed = read_hidden();
    crossterm::terminal::disable_raw_mode().ok();
    eprintln!();
    typed
}

fn read_hidden() -> anyhow::Result<String> {
    let mut key = String::new();
    loop {
        let Event::Key(event) = crossterm::event::read()? else { continue };
        if event.kind == KeyEventKind::Release {
            continue;
        }
        match event.code {
            KeyCode::Enter => return Ok(key.trim().to_owned()),
            KeyCode::Esc => bail!("cancelado"),
            KeyCode::Char('c') if event.modifiers.contains(KeyModifiers::CONTROL) => {
                bail!("cancelado")
            }
            KeyCode::Backspace => {
                key.pop();
            }
            KeyCode::Char(c) => key.push(c),
            _ => {}
        }
    }
}
