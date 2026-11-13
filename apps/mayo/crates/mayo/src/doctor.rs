//! `mayo doctor`: cada cosa que `mayo` necesita, comprobada de verdad.

use std::process::ExitCode;

use mayo_core::process_env;
use mayo_permissions::secrets::{Coverage, Limit, is_secret_name};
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
        ("Entorno de hijos", child_env(context)),
        ("Secretos ocultos", redaction(context)),
        ("Red", network(context, today())),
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

/// Sangría de las líneas de detalle (bajo la columna del detalle).
const INDENT: &str = "\n                    ";

/// Hasta `max` nombres y «y N más».
fn names_list(names: &[String], max: usize) -> String {
    let shown = names.iter().take(max).cloned().collect::<Vec<_>>().join(", ");
    match names.len().saturating_sub(max) {
        0 => shown,
        rest => format!("{shown} y {rest} más"),
    }
}

/// `[shell] pass_env` efectivo y lo que los hijos ya no ven
/// (`docs/SEGURIDAD.md` §1.7). Solo nombres, nunca valores.
fn child_env(context: &Context) -> Check {
    let vars = crate::context::env_snapshot();
    let pass_env = &context.config.shell.pass_env;
    let child: Vec<String> =
        mayo_tools::shell::child_env(&vars, pass_env).into_iter().map(|(name, _)| name).collect();
    let mut hidden: Vec<String> = vars
        .iter()
        .map(|(name, _)| name.clone())
        .filter(|name| !child.iter().any(|kept| kept.eq_ignore_ascii_case(name)))
        .collect();
    hidden.sort_unstable_by_key(|name| name.to_ascii_uppercase());

    let (found, missing): (Vec<&String>, Vec<&String>) =
        pass_env.iter().partition(|name| crate::context::env_lookup(&vars, name).is_some());
    let keys: Vec<String> = mayo_providers::PROVIDERS
        .iter()
        .flat_map(|provider| mayo_core::secrets::env_names(provider.id))
        .collect();
    let risky: Vec<&String> = pass_env
        .iter()
        .filter(|name| {
            is_secret_name(name) || keys.iter().any(|key| key.eq_ignore_ascii_case(name))
        })
        .collect();

    let mut detail = if pass_env.is_empty() {
        "pass_env vacío: los hijos solo ven la base de la plataforma".to_owned()
    } else {
        let found: Vec<String> = found.into_iter().cloned().collect();
        format!(
            "pass_env: {}",
            if found.is_empty() { "(ninguna existe)".into() } else { found.join(", ") }
        )
    };
    if !missing.is_empty() {
        let missing: Vec<String> = missing.into_iter().cloned().collect();
        detail.push_str(&format!("{INDENT}no existen (se ignoran): {}", missing.join(", ")));
    }
    if !hidden.is_empty() {
        detail.push_str(&format!(
            "{INDENT}{} variables de mayo no pasan a los hijos: {}{INDENT}si un programa \
             necesita una, agrégala a [shell] pass_env en {}",
            hidden.len(),
            names_list(&hidden, 12),
            context.home.config_file().display()
        ));
    }
    if risky.is_empty() {
        return Check::Ok(detail);
    }
    let risky: Vec<String> = risky.into_iter().cloned().collect();
    Check::Warn(format!(
        "{detail}{INDENT}con nombre de secreto o clave de mayo: {} (los hijos la ven; su valor se \
         oculta en lo que vuelve al modelo)",
        risky.join(", ")
    ))
}

/// Qué secretos se ocultan en lo que vuelve al modelo y qué no (§1.7, R13,
/// R21). Solo nombres.
fn redaction(context: &Context) -> Check {
    let coverage = context.secret_set.coverage();
    let all = coverage.iter().filter(|(_, coverage)| *coverage == Coverage::AllForms).count();
    let mut detail = format!("{all} con todas sus formas");
    let mut limited = false;
    let pick = |wanted: fn(&Coverage) -> bool| -> Vec<String> {
        coverage.iter().filter(|(_, c)| wanted(c)).map(|(name, _)| name.clone()).collect()
    };
    let literal = pick(|c| matches!(c, Coverage::LiteralOnly(_)));
    if !literal.is_empty() {
        limited = true;
        detail.push_str(&format!(
            "{INDENT}solo literal (más de 512 bytes o sobre el tope): {}",
            literal.join(", ")
        ));
    }
    let short = pick(|c| *c == Coverage::Omitted(Limit::TooShort));
    if !short.is_empty() {
        limited = true;
        detail.push_str(&format!(
            "{INDENT}no se ocultan (menos de 8 caracteres): {}",
            short.join(", ")
        ));
    }
    let out = pick(|c| matches!(c, Coverage::Omitted(Limit::TooLong | Limit::Budget)));
    if !out.is_empty() {
        limited = true;
        detail.push_str(&format!(
            "{INDENT}no se ocultan (más de 64 KiB o sobre el tope de 256 valores / 2 MiB): {}",
            out.join(", ")
        ));
    }
    detail.push_str(&format!(
        "{INDENT}límites: no se ven transformaciones (hash, cifrado, base32, base64 de UTF-16, \
         escapes), ni una parte del valor seguida de otro texto (docs/SEGURIDAD.md §1.7)"
    ));
    if limited { Check::Warn(detail) } else { Check::Ok(detail) }
}

/// La PSL vendorizada (versión, de dónde salió, si es vieja; §1.6 y las
/// notas de terceros) y `[network] allow_private`.
fn network(context: &Context, today: i64) -> Check {
    use mayo_permissions::net::{PSL_VERSION, PrivateEntry};
    let (date, commit) = PSL_VERSION.split_once('@').unwrap_or((PSL_VERSION, ""));
    let mut detail = format!(
        "Public Suffix List {PSL_VERSION} (MPL-2.0, sin modificar; original en \
         https://github.com/publicsuffix/list/blob/{commit}/public_suffix_list.dat)"
    );
    let entries: Vec<String> = context
        .allow_private
        .entries
        .iter()
        .map(|entry| match entry {
            PrivateEntry::Ip { ip, port } if ip.is_ipv6() => format!("[{ip}]:{port}"),
            PrivateEntry::Ip { ip, port } => format!("{ip}:{port}"),
            PrivateEntry::Localhost { host, port } => format!("{host}:{port}"),
            PrivateEntry::Name { host, port, ips } => {
                format!("{host}:{port} ({} rangos)", ips.len())
            }
        })
        .collect();
    detail.push_str(&if entries.is_empty() {
        format!("{INDENT}allow_private vacío: lo no público pregunta (IP o localhost) o se niega (nombres)")
    } else {
        format!("{INDENT}allow_private: {}", entries.join(", "))
    });
    // La lista se revisa al menos cada 6 meses (aviso, no error).
    match days_from_iso(date).map(|day| today - day) {
        Some(age) if age > 183 => {
            detail.push_str(&format!(
                "{INDENT}la PSL tiene {age} días: actualízala con scripts/update-psl.mjs"
            ));
            Check::Warn(detail)
        }
        Some(_) => Check::Ok(detail),
        None => Check::Warn(format!("{detail}{INDENT}PSL_VERSION ilegible")),
    }
}

/// Días desde 1970-01-01 de una fecha `AAAA-MM-DD` (calendario civil).
fn days_from_iso(date: &str) -> Option<i64> {
    let mut parts = date.splitn(3, '-').map(str::parse::<i64>);
    let (year, month, day) = (parts.next()?.ok()?, parts.next()?.ok()?, parts.next()?.ok()?);
    if !(1..=12).contains(&month) || !(1..=31).contains(&day) {
        return None;
    }
    // Howard Hinnant, `days_from_civil`.
    let year = if month <= 2 { year - 1 } else { year };
    let era = year.div_euclid(400);
    let yoe = year - era * 400;
    let mp = (month + 9) % 12;
    let doy = (153 * mp + 2) / 5 + day - 1;
    let doe = yoe * 365 + yoe / 4 - yoe / 100 + doy;
    Some(era * 146_097 + doe - 719_468)
}

fn today() -> i64 {
    let seconds = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map_or(0, |elapsed| elapsed.as_secs());
    i64::try_from(seconds / 86_400).unwrap_or(0)
}

fn program(name: &str, args: &[&str]) -> Check {
    match std::process::Command::new(name).args(args).output() {
        Ok(output) if output.status.success() => {
            Check::Ok(String::from_utf8_lossy(&output.stdout).trim().to_owned())
        }
        Ok(_) | Err(_) => Check::Warn(format!("no encuentro `{name}` en el PATH")),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn dias_desde_una_fecha() {
        assert_eq!(days_from_iso("1970-01-01"), Some(0));
        assert_eq!(days_from_iso("2000-03-01"), Some(11_017));
        assert_eq!(days_from_iso("2026-10-22"), Some(20_748));
        assert_eq!(days_from_iso("2026-13-01"), None);
        assert_eq!(days_from_iso("hoy"), None);
    }
}
