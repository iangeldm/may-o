//! `mayo login`, `mayo logout` y `mayo whoami`: tu cuenta de May-O en la
//! terminal. Entrar abre la web (`/cli?code=…`), que aprueba con una sesión
//! NUEVA solo para esta terminal; sirve también por SSH (la dirección se
//! puede abrir en otro equipo). La sesión vive en el llavero.

use std::sync::Arc;
use std::time::{Duration, Instant};

use anyhow::{Context as _, bail};
use mayo_core::Secrets;
use mayo_providers::account::DeviceStart;
use mayo_providers::{Account, AuthSession, DevicePoll, SessionStore};

use crate::context::Context;

/// La entrada del llavero con la sesión (JSON).
const SESSION_KEY: &str = "account:session";

/// La sesión en el almacén de secretos de `mayo` (llavero o memoria).
#[derive(Debug)]
pub struct KeyringSession(pub Secrets);

impl SessionStore for KeyringSession {
    fn load(&self) -> Option<AuthSession> {
        let raw = self.0.store().get(SESSION_KEY).ok()??;
        serde_json::from_str(&raw).ok()
    }

    fn save(&self, session: &AuthSession) -> Result<(), String> {
        let raw = serde_json::to_string(session).map_err(|error| error.to_string())?;
        self.0.store().set(SESSION_KEY, &raw).map_err(|error| error.to_string())
    }

    fn clear(&self) -> Result<(), String> {
        self.0.store().delete(SESSION_KEY).map_err(|error| error.to_string())
    }
}

pub fn account(context: &Context) -> Arc<Account> {
    Arc::new(Account::new(
        context.config.api_url(),
        Arc::new(KeyringSession(context.secrets.clone())),
    ))
}

pub async fn login(context: &Context, open_browser: bool) -> anyhow::Result<()> {
    let account = account(context);
    let start = account.start_device(&device_label()).await?;
    let url = approval_url(&context.config.web_url(), &start.user_code);

    println!("Tu código: {}", start.user_code);
    println!("Ábrelo y autoriza esta terminal: {url}");
    if open_browser {
        open_in_browser(&url);
    }
    println!("Esperando a que autorices… (Ctrl+C para cancelar)");

    let session = wait_for_approval(&account, &start).await?;
    let who = session.user.map(|user| user.email).unwrap_or_default();
    println!(
        "Listo: entraste a May-O{}.",
        if who.is_empty() { who } else { format!(" como {who}") }
    );
    if context.config.model.is_none() {
        println!(
            "Elige un modelo de tu cuenta: `mayo models` y luego `mayo -m <proveedor:modelo>` \
             (o `/models` dentro de mayo)."
        );
    }
    Ok(())
}

/// Pregunta a May-O Server hasta que la persona apruebe el código (o lo
/// niegue, o venza). Al aprobarse, la sesión ya quedó guardada.
pub async fn wait_for_approval(
    account: &Account,
    start: &DeviceStart,
) -> anyhow::Result<AuthSession> {
    let interval = Duration::from_secs(start.interval.max(2));
    let until = Instant::now() + Duration::from_secs(start.expires_in);
    while Instant::now() < until {
        tokio::time::sleep(interval).await;
        let poll = match account.poll_device(&start.device_code).await {
            Ok(poll) => poll,
            // Sin red un momento (o el server falló): se vuelve a preguntar.
            Err(error) if error.is_retryable() => continue,
            // Cualquier otro error es definitivo. Ojo: la sesión se entrega una
            // sola vez, así que si no se pudo guardar hay que decirlo, no
            // seguir preguntando (la próxima respuesta sería «venció»).
            Err(error) => bail!("no pude completar la entrada: {error}"),
        };
        match poll {
            DevicePoll::Pending => {}
            DevicePoll::Denied => bail!("cancelaste el código en la web"),
            DevicePoll::Expired => break,
            DevicePoll::Approved(session) => return Ok(session),
        }
    }
    bail!("el código venció; vuelve a pedir otro")
}

/// La página de la web que aprueba un código.
pub fn approval_url(web_url: &str, user_code: &str) -> String {
    format!("{web_url}/cli?code={user_code}")
}

/// La etiqueta con la que la web dice quién pide entrar.
pub fn device_label() -> String {
    format!("mayo en {}", hostname())
}

pub async fn logout(context: &Context) -> anyhow::Result<()> {
    let account = account(context);
    if account.session().is_none() {
        println!("No habías iniciado sesión.");
        return Ok(());
    }
    account.sign_out().await.context("no pude borrar la sesión")?;
    println!("Sesión cerrada en esta terminal.");
    Ok(())
}

pub async fn whoami(context: &Context) -> anyhow::Result<()> {
    let account = account(context);
    let Some(session) = account.session() else {
        println!("Sin sesión: corre `mayo login`.");
        return Ok(());
    };
    // Renueva si hace falta: así se sabe si la sesión sigue viva.
    if account.access_token().await?.is_none() {
        println!("Tu sesión terminó: corre `mayo login`.");
        return Ok(());
    }
    let email = session.user.map(|user| user.email).unwrap_or_default();
    println!("{} · {}", if email.is_empty() { "(sin correo)" } else { &email }, account.api_url());
    Ok(())
}

/// El nombre del equipo, para que la web diga quién pide entrar.
fn hostname() -> String {
    ["COMPUTERNAME", "HOSTNAME"]
        .iter()
        .find_map(|name| std::env::var(name).ok().filter(|value| !value.trim().is_empty()))
        .or_else(|| {
            std::fs::read_to_string("/etc/hostname").ok().map(|text| text.trim().to_owned())
        })
        .filter(|name| !name.is_empty())
        .unwrap_or_else(|| "este equipo".to_owned())
}

/// Abre la dirección en el navegador sin esperar. Sin navegador (un
/// servidor), basta con la dirección que ya se mostró.
pub fn open_in_browser(url: &str) {
    let mut command = if cfg!(windows) {
        // `start` de cmd rompe las URL con `&`; rundll32 las abre tal cual.
        let mut command = std::process::Command::new("rundll32");
        command.args(["url.dll,FileProtocolHandler", url]);
        command
    } else if cfg!(target_os = "macos") {
        let mut command = std::process::Command::new("open");
        command.arg(url);
        command
    } else {
        let mut command = std::process::Command::new("xdg-open");
        command.arg(url);
        command
    };
    let _ = command
        .stdin(std::process::Stdio::null())
        .stdout(std::process::Stdio::null())
        .stderr(std::process::Stdio::null())
        .spawn();
}
