//! La cara de terminal. Solo dibuja y manda órdenes: no conoce proveedores
//! ni herramientas, habla con el motor por los dos canales de
//! `mayo-protocol`.
//!
//! - [`app`]: el estado y cómo cambia con cada tecla y cada evento (puro).
//! - [`view`]: del estado a la pantalla.
//! - [`run`]: el bucle que une terminal, motor y reloj.

pub mod app;
pub mod composer;
pub mod files;
pub mod services;
pub mod theme;
pub mod view;
pub mod wrap;

use std::io::stdout;
use std::path::PathBuf;
use std::sync::Arc;
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use crossterm::event::{
    DisableBracketedPaste, DisableMouseCapture, EnableBracketedPaste, EnableMouseCapture,
    EventStream,
};
use crossterm::execute;
use futures_util::StreamExt;
use mayo_core::Home;
use mayo_core::config::set_global_string;
use mayo_protocol::{AgentEvent, Command};
use ratatui::DefaultTerminal;
use tokio::sync::mpsc;

use crate::app::{App, Effect, Item, UiEvent};
use crate::services::Services;

#[derive(Debug, Clone)]
pub struct Options {
    pub cwd: PathBuf,
    pub theme: Option<String>,
    /// Para guardar el modelo y el tema elegidos.
    pub home: Home,
    /// La cuenta y la lista de modelos (sin ellos, `/login` y `/models` lo dicen).
    pub services: Option<Arc<dyn Services>>,
}

/// Toma la terminal hasta que la persona sale. Al volver, la terminal queda
/// como estaba y el motor ya recibió `Shutdown`.
pub async fn run(
    commands: mpsc::Sender<Command>,
    mut events: mpsc::Receiver<AgentEvent>,
    options: Options,
) -> anyhow::Result<()> {
    let mut app = App::new(options.cwd.clone(), options.theme.as_deref());
    app.account = options.services.as_ref().and_then(|services| services.account());
    let mut terminal = ratatui::try_init()?;
    // La rueda del ratón sube y baja; Shift+arrastrar sigue seleccionando texto.
    let _ = execute!(stdout(), EnableMouseCapture, EnableBracketedPaste);
    let result = event_loop(&mut terminal, &mut app, &commands, &mut events, &options).await;
    let _ = execute!(stdout(), DisableMouseCapture, DisableBracketedPaste);
    ratatui::restore();
    let _ = commands.send(Command::Shutdown).await;
    result
}

async fn event_loop(
    terminal: &mut DefaultTerminal,
    app: &mut App,
    commands: &mpsc::Sender<Command>,
    events: &mut mpsc::Receiver<AgentEvent>,
    options: &Options,
) -> anyhow::Result<()> {
    let mut input = EventStream::new();
    let mut ticker = tokio::time::interval(Duration::from_millis(90));
    ticker.set_missed_tick_behavior(tokio::time::MissedTickBehavior::Skip);
    // Lo que vuelve de `Services` (cada pedido corre en su tarea).
    let (ui_sender, mut ui_events) = mpsc::channel::<UiEvent>(16);

    loop {
        app.now_ms = now_ms();
        terminal.draw(|frame| view::draw(frame, app))?;

        let effects = tokio::select! {
            Some(event) = ui_events.recv() => app.on_ui(event),
            event = input.next() => match event {
                Some(event) => app.on_terminal(event?),
                None => return Ok(()),
            },
            event = events.recv() => {
                let Some(event) = event else { return Ok(()) };
                app.on_agent(event);
                // Un solo dibujo para todo lo que ya llegó.
                while let Ok(event) = events.try_recv() {
                    app.on_agent(event);
                }
                Vec::new()
            }
            _ = ticker.tick(), if app.is_busy() => {
                app.tick();
                Vec::new()
            }
        };

        for effect in effects {
            match effect {
                Effect::Quit => return Ok(()),
                Effect::Send(command) => {
                    if commands.send(command).await.is_err() {
                        return Ok(());
                    }
                }
                Effect::SaveModel(model) => save(app, &options.home, "model", &model),
                Effect::SaveTheme(theme) => save(app, &options.home, "theme", &theme),
                Effect::Login | Effect::Logout | Effect::LoadModels => match &options.services {
                    Some(services) => spawn_service(services, &effect, ui_sender.clone()),
                    None => app.items.push(Item::Error(
                        "Esta terminal no tiene cuenta ni lista de modelos.".into(),
                    )),
                },
            }
        }
    }
}

/// Corre un pedido a `Services` sin frenar la pantalla; el resultado vuelve
/// por `ui`.
fn spawn_service(services: &Arc<dyn Services>, effect: &Effect, ui: mpsc::Sender<UiEvent>) {
    let services = Arc::clone(services);
    let effect = effect.clone();
    tokio::spawn(async move {
        let events = match effect {
            Effect::LoadModels => vec![match services.models().await {
                Ok(models) => UiEvent::Models(models),
                Err(error) => UiEvent::Failed(error),
            }],
            Effect::Logout => vec![match services.logout().await {
                Ok(()) => UiEvent::LoggedOut,
                Err(error) => UiEvent::Failed(error),
            }],
            Effect::Login => match services.login().await {
                Err(error) => vec![UiEvent::Failed(error)],
                Ok(start) => {
                    let code = UiEvent::LoginCode { user_code: start.user_code, url: start.url };
                    if ui.send(code).await.is_err() {
                        return;
                    }
                    vec![match start.wait.await {
                        Ok(email) => UiEvent::LoggedIn { email },
                        Err(error) => UiEvent::Failed(error),
                    }]
                }
            },
            _ => Vec::new(),
        };
        for event in events {
            if ui.send(event).await.is_err() {
                return;
            }
        }
    });
}

fn save(app: &mut App, home: &Home, key: &str, value: &str) {
    if let Err(error) = set_global_string(home, key, Some(value)) {
        tracing::warn!(%error, key, "no pude guardar la preferencia");
        app.items.push(Item::Error(format!("No pude guardarlo como predeterminado: {error}")));
    }
}

fn now_ms() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .ok()
        .and_then(|elapsed| i64::try_from(elapsed.as_millis()).ok())
        .unwrap_or(0)
}
