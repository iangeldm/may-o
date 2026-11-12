//! Lo que la TUI pide fuera del motor (`mayo_tui::services::Services`):
//! entrar y salir de la cuenta de May-O y la lista de modelos. Vive en el
//! binario porque la TUI no puede conocer proveedores ni la cuenta.

use std::collections::BTreeMap;
use std::sync::Arc;
use std::time::Duration;

use mayo_core::{Secrets, process_env};
use mayo_providers::catalog::{Kind, build};
use mayo_providers::{Account, PROVIDERS};
use mayo_tui::services::{BoxFuture, LoginStart, Services};

use crate::account::{approval_url, device_label, open_in_browser, wait_for_approval};
use crate::context::Context;

/// Cuánto se espera a cada proveedor al armar la lista.
const LIST_TIMEOUT: Duration = Duration::from_secs(10);

#[derive(Debug)]
pub struct TuiServices {
    account: Arc<Account>,
    web_url: String,
    secrets: Secrets,
    /// La URL propia de cada proveedor (`[providers.x] base_url`).
    base_urls: BTreeMap<String, String>,
}

impl TuiServices {
    pub fn new(context: &Context) -> Self {
        let base_urls = context
            .config
            .providers
            .iter()
            .filter_map(|(id, provider)| Some((id.clone(), provider.base_url.clone()?)))
            .collect();
        Self {
            account: crate::account::account(context),
            web_url: context.config.web_url(),
            secrets: context.secrets.clone(),
            base_urls,
        }
    }
}

impl Services for TuiServices {
    fn account(&self) -> Option<String> {
        self.account
            .session()
            .map(|session| session.user.map(|user| user.email).unwrap_or_default())
    }

    fn login(&self) -> BoxFuture<Result<LoginStart, String>> {
        let account = self.account.clone();
        let web_url = self.web_url.clone();
        Box::pin(async move {
            let start = account.start_device(&device_label()).await.map_err(|e| e.to_string())?;
            let url = approval_url(&web_url, &start.user_code);
            open_in_browser(&url);
            let user_code = start.user_code.clone();
            let wait = Box::pin(async move {
                let session = wait_for_approval(&account, &start)
                    .await
                    .map_err(|error| format!("No entraste: {error}."))?;
                Ok(session.user.map(|user| user.email).unwrap_or_default())
            });
            Ok(LoginStart { user_code, url, wait })
        })
    }

    fn logout(&self) -> BoxFuture<Result<(), String>> {
        let account = self.account.clone();
        Box::pin(async move { account.sign_out().await.map_err(|error| error.to_string()) })
    }

    fn models(&self) -> BoxFuture<Result<Vec<String>, String>> {
        let account = self.account.clone();
        let secrets = self.secrets.clone();
        let base_urls = self.base_urls.clone();
        Box::pin(async move { list_models(account, secrets, base_urls).await })
    }
}

/// Los modelos que se pueden usar: los de cada clave propia (y servidor
/// local configurado), y los de la cuenta para los proveedores sin clave
/// propia. Un proveedor que no responde se salta; solo falla si todos fallan.
async fn list_models(
    account: Arc<Account>,
    secrets: Secrets,
    base_urls: BTreeMap<String, String>,
) -> Result<Vec<String>, String> {
    let mut direct = Vec::new();
    for info in PROVIDERS {
        let key = secrets.provider_key(info.id, &process_env).map(|(key, _)| key);
        let base_url = base_urls.get(info.id).cloned();
        // Un local solo si la persona le puso dirección; uno de la nube, con clave.
        let usable = if info.kind == Kind::Local { base_url.is_some() } else { key.is_some() };
        if usable {
            direct.push((info.id, build(info, base_url, key)));
        }
    }
    let lists = futures_util::future::join_all(direct.iter().map(|(id, provider)| async move {
        let models = tokio::time::timeout(LIST_TIMEOUT, provider.list_models()).await;
        (*id, models)
    }))
    .await;

    let mut models = Vec::new();
    let mut errors = Vec::new();
    let mut own: Vec<&str> = Vec::new();
    for (id, result) in lists {
        match result {
            Ok(Ok(list)) => {
                own.push(id);
                models.extend(list.into_iter().map(|model| format!("{id}:{model}")));
            }
            Ok(Err(error)) => errors.push(format!("{id}: {error}")),
            Err(_) => errors.push(format!("{id}: no respondió a tiempo")),
        }
    }

    if account.session().is_some() {
        match tokio::time::timeout(
            Duration::from_secs(30),
            mayo_providers::remote::account_models(&account),
        )
        .await
        {
            // La clave propia gana: sus modelos ya están.
            Ok(Ok(list)) => models.extend(list.into_iter().filter(|model| {
                let (source, _) = mayo_providers::parse_model_id(model);
                !own.contains(&source)
            })),
            Ok(Err(error)) => errors.push(format!("cuenta de May-O: {error}")),
            Err(_) => errors.push("cuenta de May-O: no respondió a tiempo".to_owned()),
        }
    }

    let mut seen = std::collections::HashSet::new();
    models.retain(|model| seen.insert(model.clone()));
    if models.is_empty()
        && let Some(first) = errors.into_iter().next()
    {
        return Err(format!("No pude traer los modelos ({first})."));
    }
    Ok(models)
}
