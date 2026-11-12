//! Tu cuenta de May-O desde la terminal: entrar con el navegador (código de
//! dispositivo, como `gh auth login`), renovar la sesión y hablar con May-O
//! Server (`apps/server`). Con la cuenta, los modelos sin clave propia pasan
//! por el servidor (`/api/models/stream`): la clave nunca sale de allá.
//!
//! Esta capa no sabe dónde vive la sesión: la guarda un [`SessionStore`] que
//! pone el binario (el llavero).

use std::sync::Arc;
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use serde::{Deserialize, Serialize};
use serde_json::{Value, json};

use crate::error::ProviderError;
use crate::http;

/// La sesión de Supabase tal como la entrega May-O Server.
#[derive(Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AuthSession {
    pub access_token: String,
    pub refresh_token: String,
    /// Segundos Unix.
    pub expires_at: u64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub user: Option<AccountUser>,
}

// A mano: los tokens nunca salen en un `Debug` (registros, errores).
impl std::fmt::Debug for AuthSession {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.debug_struct("AuthSession")
            .field("expires_at", &self.expires_at)
            .field("user", &self.user)
            .finish_non_exhaustive()
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct AccountUser {
    pub id: String,
    #[serde(default)]
    pub email: String,
}

/// Dónde vive la sesión (el binario usa el llavero).
pub trait SessionStore: Send + Sync + std::fmt::Debug {
    fn load(&self) -> Option<AuthSession>;
    fn save(&self, session: &AuthSession) -> Result<(), String>;
    fn clear(&self) -> Result<(), String>;
}

/// Lo que devuelve `POST /api/auth/device`.
#[derive(Debug, Clone, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DeviceStart {
    pub device_code: String,
    pub user_code: String,
    #[serde(default = "default_interval")]
    pub interval: u64,
    #[serde(default = "default_expires")]
    pub expires_in: u64,
}

fn default_interval() -> u64 {
    3
}

fn default_expires() -> u64 {
    600
}

/// Cómo va un código de dispositivo.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum DevicePoll {
    Pending,
    Denied,
    Expired,
    Approved(AuthSession),
}

// Se renueva un minuto antes de que venza.
const MARGIN_S: u64 = 60;
const TIMEOUT: Duration = Duration::from_secs(30);

fn now() -> u64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map_or(0, |elapsed| elapsed.as_secs())
}

/// May-O Server con la sesión de esta persona.
#[derive(Debug)]
pub struct Account {
    api_url: String,
    store: Arc<dyn SessionStore>,
    /// Una sola renovación a la vez (varias llamadas en paralelo).
    refresh: tokio::sync::Mutex<()>,
}

pub type SharedAccount = Arc<Account>;

impl Account {
    pub fn new(api_url: impl Into<String>, store: Arc<dyn SessionStore>) -> Self {
        Self {
            api_url: api_url.into().trim_end_matches('/').to_owned(),
            store,
            refresh: tokio::sync::Mutex::new(()),
        }
    }

    pub fn api_url(&self) -> &str {
        &self.api_url
    }

    fn url(&self, path: &str) -> String {
        format!("{}/api{path}", self.api_url)
    }

    /// La sesión guardada, sin renovarla (para `doctor` y la TUI).
    pub fn session(&self) -> Option<AuthSession> {
        self.store.load()
    }

    /// El token vigente (lo renueva si vence); `None` sin sesión.
    pub async fn access_token(&self) -> Result<Option<String>, ProviderError> {
        let Some(session) = self.store.load() else { return Ok(None) };
        if session.expires_at.saturating_sub(MARGIN_S) > now() {
            return Ok(Some(session.access_token));
        }
        let _guard = self.refresh.lock().await;
        // Otra llamada pudo renovarla mientras se esperaba.
        let Some(session) = self.store.load() else { return Ok(None) };
        if session.expires_at.saturating_sub(MARGIN_S) > now() {
            return Ok(Some(session.access_token));
        }
        let response = http::client()
            .post(self.url("/auth/refresh"))
            .timeout(TIMEOUT)
            .json(&json!({ "refreshToken": session.refresh_token }))
            .send()
            .await;
        // Sin red: que falle el pedido, no la sesión.
        let Ok(response) = response else { return Ok(Some(session.access_token)) };
        if response.status() == reqwest::StatusCode::UNAUTHORIZED {
            self.store.clear().map_err(ProviderError::Config)?;
            return Ok(None);
        }
        let body: Value = response.json().await.unwrap_or(Value::Null);
        match serde_json::from_value::<AuthSession>(body["session"].clone()) {
            Ok(mut fresh) => {
                if fresh.user.is_none() {
                    fresh.user = session.user;
                }
                self.store.save(&fresh).map_err(ProviderError::Config)?;
                Ok(Some(fresh.access_token))
            }
            Err(_) => Ok(Some(session.access_token)),
        }
    }

    /// El token, o un error que dice cómo entrar.
    pub async fn require_token(&self) -> Result<String, ProviderError> {
        self.access_token().await?.ok_or_else(|| {
            ProviderError::Config("No has iniciado sesión en May-O: corre `mayo login`.".into())
        })
    }

    /// Pide un código para entrar con el navegador. `label`: qué equipo lo pide.
    pub async fn start_device(&self, label: &str) -> Result<DeviceStart, ProviderError> {
        let label: String = label.chars().take(80).collect();
        let response = http::client()
            .post(self.url("/auth/device"))
            .timeout(TIMEOUT)
            .json(&json!({ "label": label }))
            .send()
            .await
            .map_err(|_| {
                ProviderError::Network(format!(
                    "no pudimos hablar con May-O Server ({}). Revisa tu conexión",
                    self.api_url
                ))
            })?;
        let response = http::check("may-o", response).await?;
        response.json().await.map_err(|error| ProviderError::Decode(error.to_string()))
    }

    /// Una pregunta de la terminal: ¿ya autorizó la persona? Al aprobarse,
    /// guarda la sesión.
    pub async fn poll_device(&self, device_code: &str) -> Result<DevicePoll, ProviderError> {
        let response = http::client()
            .post(self.url("/auth/device/token"))
            .timeout(TIMEOUT)
            .json(&json!({ "deviceCode": device_code }))
            .send()
            .await
            .map_err(http::network)?;
        let body: Value = http::check("may-o", response)
            .await?
            .json()
            .await
            .map_err(|error| ProviderError::Decode(error.to_string()))?;
        Ok(match parse_poll(&body) {
            DevicePoll::Approved(session) => {
                self.store.save(&session).map_err(|error| {
                    ProviderError::Config(format!(
                        "no pude guardar la sesión en el llavero: {error}"
                    ))
                })?;
                DevicePoll::Approved(session)
            }
            other => other,
        })
    }

    /// Cierra la sesión allá (si se puede) y la borra de aquí.
    pub async fn sign_out(&self) -> Result<(), ProviderError> {
        if let Some(session) = self.store.load() {
            let _ = http::client()
                .post(self.url("/auth/sign-out"))
                .timeout(Duration::from_secs(10))
                .bearer_auth(&session.access_token)
                .send()
                .await;
        }
        self.store.clear().map_err(ProviderError::Config)
    }

    /// Un pedido con la sesión: `body` = `None` es GET.
    pub async fn request(
        &self,
        method: reqwest::Method,
        path: &str,
        body: Option<&Value>,
    ) -> Result<reqwest::Response, ProviderError> {
        let token = self.require_token().await?;
        let mut builder = http::client().request(method, self.url(path)).bearer_auth(token);
        if let Some(body) = body {
            builder = builder.json(body);
        }
        let response = builder.send().await.map_err(http::network)?;
        check_text(response).await
    }

    /// `GET /api<path>` como JSON.
    pub async fn get_json(&self, path: &str) -> Result<Value, ProviderError> {
        self.request(reqwest::Method::GET, path, None)
            .await?
            .json()
            .await
            .map_err(|error| ProviderError::Decode(error.to_string()))
    }
}

/// `{ status }` o `{ session }` de `/api/auth/device/token`.
pub fn parse_poll(body: &Value) -> DevicePoll {
    if let Ok(session) = serde_json::from_value::<AuthSession>(body["session"].clone()) {
        return DevicePoll::Approved(session);
    }
    match body["status"].as_str() {
        Some("denied") => DevicePoll::Denied,
        Some("expired") => DevicePoll::Expired,
        _ => DevicePoll::Pending,
    }
}

/// Los errores de May-O Server llegan en texto plano y en español (o como
/// `{ error }`): se muestran tal cual.
pub(crate) async fn check_text(
    response: reqwest::Response,
) -> Result<reqwest::Response, ProviderError> {
    let status = response.status();
    if status.is_success() {
        return Ok(response);
    }
    let body = response.text().await.unwrap_or_default();
    let message = serde_json::from_str::<Value>(&body)
        .ok()
        .and_then(|json| json["error"].as_str().map(str::to_owned))
        .unwrap_or_else(|| http::error_message(&body));
    let message = if status == reqwest::StatusCode::UNAUTHORIZED {
        "Tu sesión de May-O terminó: corre `mayo login`.".to_owned()
    } else {
        message
    };
    Err(ProviderError::Http {
        provider: "may-o".to_owned(),
        status: status.as_u16(),
        message,
        retry_after: None,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn la_sesion_se_lee_como_la_manda_el_server_y_no_se_ve_en_debug() {
        let session: AuthSession = serde_json::from_value(json!({
            "accessToken": "secreto-a",
            "refreshToken": "secreto-r",
            "expiresAt": 1_900_000_000,
            "user": { "id": "u1", "email": "a@b.co" }
        }))
        .expect("sesión");
        assert_eq!(session.expires_at, 1_900_000_000);
        let debug = format!("{session:?}");
        assert!(!debug.contains("secreto"), "{debug}");
        assert!(debug.contains("a@b.co"));
    }

    #[test]
    fn lee_cada_estado_del_codigo() {
        assert_eq!(parse_poll(&json!({ "status": "pending" })), DevicePoll::Pending);
        assert_eq!(parse_poll(&json!({ "status": "denied" })), DevicePoll::Denied);
        assert_eq!(parse_poll(&json!({ "status": "expired" })), DevicePoll::Expired);
        assert_eq!(parse_poll(&json!({})), DevicePoll::Pending);
        let approved = parse_poll(&json!({
            "status": "approved",
            "session": { "accessToken": "a", "refreshToken": "r", "expiresAt": 5 }
        }));
        assert!(matches!(approved, DevicePoll::Approved(session) if session.access_token == "a"));
    }
}
