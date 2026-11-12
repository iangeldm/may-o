//! La cuenta de May-O contra un servidor HTTP de verdad (local, con las
//! mismas rutas y respuestas que `apps/server`): entrar con el código de
//! dispositivo, renovar la sesión y responder con un modelo por la cuenta.

use std::sync::{Arc, Mutex};

use futures_util::StreamExt;
use mayo_protocol::{Message, ModelEvent, StopReason};
use mayo_providers::account::DeviceStart;
use mayo_providers::remote::{Remote, account_models};
use mayo_providers::{
    Account, AuthSession, DevicePoll, ModelRequest, Provider, ProviderError, SessionStore,
    resolve_with_account,
};
use serde_json::json;
use wiremock::matchers::{body_partial_json, header, method, path};
use wiremock::{Mock, MockServer, ResponseTemplate};

#[derive(Debug, Default)]
struct Memory(Mutex<Option<AuthSession>>);

impl SessionStore for Memory {
    fn load(&self) -> Option<AuthSession> {
        self.0.lock().expect("candado").clone()
    }
    fn save(&self, session: &AuthSession) -> Result<(), String> {
        *self.0.lock().expect("candado") = Some(session.clone());
        Ok(())
    }
    fn clear(&self) -> Result<(), String> {
        *self.0.lock().expect("candado") = None;
        Ok(())
    }
}

fn session(access: &str, expires_at: u64) -> AuthSession {
    serde_json::from_value(json!({
        "accessToken": access,
        "refreshToken": "r-1",
        "expiresAt": expires_at,
        "user": { "id": "u1", "email": "ana@example.com" }
    }))
    .expect("sesión")
}

/// Una sesión que vence dentro de un día.
fn fresh(access: &str) -> AuthSession {
    let now = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .expect("reloj")
        .as_secs();
    session(access, now + 86_400)
}

fn account(server: &MockServer, stored: Option<AuthSession>) -> (Arc<Account>, Arc<Memory>) {
    let memory = Arc::new(Memory(Mutex::new(stored)));
    (Arc::new(Account::new(format!("{}/", server.uri()), memory.clone())), memory)
}

#[tokio::test]
async fn entra_con_el_codigo_de_dispositivo() {
    let server = MockServer::start().await;
    Mock::given(method("POST"))
        .and(path("/api/auth/device"))
        .and(body_partial_json(json!({ "label": "mayo en pc" })))
        .respond_with(ResponseTemplate::new(200).set_body_json(json!({
            "deviceCode": "secreto", "userCode": "ABCD-EFGH", "interval": 3, "expiresIn": 600
        })))
        .mount(&server)
        .await;
    Mock::given(method("POST"))
        .and(path("/api/auth/device/token"))
        .and(body_partial_json(json!({ "deviceCode": "secreto" })))
        .respond_with(ResponseTemplate::new(200).set_body_json(json!({ "status": "pending" })))
        .up_to_n_times(1)
        .mount(&server)
        .await;
    Mock::given(method("POST"))
        .and(path("/api/auth/device/token"))
        .respond_with(ResponseTemplate::new(200).set_body_json(json!({
            "status": "approved",
            "session": { "accessToken": "a-1", "refreshToken": "r-1", "expiresAt": 9_999_999_999u64 }
        })))
        .mount(&server)
        .await;

    let (account, memory) = account(&server, None);
    let start = account.start_device("mayo en pc").await.expect("código");
    assert_eq!(
        start,
        DeviceStart {
            device_code: "secreto".into(),
            user_code: "ABCD-EFGH".into(),
            interval: 3,
            expires_in: 600
        }
    );
    assert_eq!(account.poll_device("secreto").await.expect("pregunta"), DevicePoll::Pending);
    assert!(memory.load().is_none());
    assert!(matches!(
        account.poll_device("secreto").await.expect("pregunta"),
        DevicePoll::Approved(_)
    ));
    assert_eq!(memory.load().expect("guardada").access_token, "a-1");
    assert_eq!(account.access_token().await.expect("token").as_deref(), Some("a-1"));
}

#[tokio::test]
async fn renueva_la_sesion_vencida_y_la_borra_si_el_server_dice_401() {
    let server = MockServer::start().await;
    Mock::given(method("POST"))
        .and(path("/api/auth/refresh"))
        .and(body_partial_json(json!({ "refreshToken": "r-1" })))
        .respond_with(ResponseTemplate::new(200).set_body_json(json!({
            "session": { "accessToken": "a-2", "refreshToken": "r-2", "expiresAt": 9_999_999_999u64 }
        })))
        .expect(1)
        .mount(&server)
        .await;

    let (account, memory) = account(&server, Some(session("a-1", 10)));
    assert_eq!(account.access_token().await.expect("token").as_deref(), Some("a-2"));
    let saved = memory.load().expect("guardada");
    assert_eq!(saved.refresh_token, "r-2");
    // Conserva quién es aunque la renovación no lo diga.
    assert_eq!(saved.user.expect("persona").email, "ana@example.com");
    // Ya vigente: no vuelve a renovar (`expect(1)`).
    assert_eq!(account.access_token().await.expect("token").as_deref(), Some("a-2"));

    let gone = MockServer::start().await;
    Mock::given(method("POST"))
        .and(path("/api/auth/refresh"))
        .respond_with(ResponseTemplate::new(401).set_body_json(json!({ "error": "x" })))
        .mount(&gone)
        .await;
    let (account, memory) = self::account(&gone, Some(session("a-1", 10)));
    assert_eq!(account.access_token().await.expect("sin sesión"), None);
    assert!(memory.load().is_none());
    let error = account.require_token().await.expect_err("sin sesión");
    assert!(error.to_string().contains("mayo login"));
}

#[tokio::test]
async fn responde_con_un_modelo_de_la_cuenta() {
    let server = MockServer::start().await;
    let ndjson = concat!(
        "{\"type\":\"stream-start\",\"warnings\":[]}\n",
        "{\"type\":\"text-start\",\"id\":\"1\"}\n",
        "{\"type\":\"text-delta\",\"id\":\"1\",\"delta\":\"Ho\"}\n",
        "{\"type\":\"text-delta\",\"id\":\"1\",\"delta\":\"la\"}\n",
        "{\"type\":\"finish\",\"finishReason\":{\"unified\":\"stop\",\"raw\":\"stop\"},",
        "\"usage\":{\"inputTokens\":{\"total\":9},\"outputTokens\":{\"total\":2}}}\n",
    );
    Mock::given(method("POST"))
        .and(path("/api/models/stream"))
        .and(header("authorization", "Bearer a-1"))
        .and(body_partial_json(json!({
            "model": "anthropic:claude-x",
            "options": { "prompt": [
                { "role": "system", "content": "Eres mayo." },
                { "role": "user", "content": [{ "type": "text", "text": "hola" }] },
            ] },
        })))
        .respond_with(
            ResponseTemplate::new(200).set_body_raw(ndjson, "application/x-ndjson; charset=utf-8"),
        )
        .mount(&server)
        .await;
    Mock::given(method("GET"))
        .and(path("/api/models"))
        .respond_with(ResponseTemplate::new(200).set_body_json(json!({
            "models": [{ "id": "anthropic:claude-x" }, { "id": "openrouter:openrouter/free" }],
            "failed": []
        })))
        .mount(&server)
        .await;

    let (account, _) = account(&server, Some(fresh("a-1")));
    // Sin clave propia, el catálogo elige la cuenta.
    let resolved =
        resolve_with_account("anthropic:claude-x", |_| None, |_| None, Some(account.clone()))
            .expect("resuelve");
    let mut stream = resolved
        .provider
        .stream(ModelRequest {
            model: resolved.model.clone(),
            system: Some("Eres mayo.".into()),
            messages: vec![Message::user("hola")],
            ..ModelRequest::default()
        })
        .await
        .expect("abre el stream");
    let mut events = Vec::new();
    while let Some(event) = stream.next().await {
        events.push(event.expect("evento válido"));
    }
    let text: String = events
        .iter()
        .filter_map(|event| match event {
            ModelEvent::TextDelta { text } => Some(text.as_str()),
            _ => None,
        })
        .collect();
    assert_eq!(text, "Hola");
    assert_eq!(events.last(), Some(&ModelEvent::Finish { reason: StopReason::End }));

    assert_eq!(
        account_models(&account).await.expect("lista"),
        vec!["anthropic:claude-x", "openrouter:openrouter/free"]
    );
    let remote = Remote::new("anthropic", account);
    assert_eq!(remote.list_models().await.expect("lista"), vec!["claude-x"]);
}

#[tokio::test]
async fn los_errores_del_server_llegan_en_espanol() {
    let server = MockServer::start().await;
    Mock::given(method("POST"))
        .and(path("/api/models/stream"))
        .respond_with(
            ResponseTemplate::new(400)
                .set_body_raw("Conecta tu clave de Groq en Configuración.", "text/plain"),
        )
        .mount(&server)
        .await;
    let (account, _) = account(&server, Some(fresh("a-1")));
    let error = Remote::new("groq", account)
        .stream(ModelRequest { model: "x".into(), ..ModelRequest::default() })
        .await
        .err()
        .expect("falla");
    assert!(matches!(&error, ProviderError::Http { status: 400, message, .. }
        if message == "Conecta tu clave de Groq en Configuración."));
    assert!(!error.is_retryable());
}
