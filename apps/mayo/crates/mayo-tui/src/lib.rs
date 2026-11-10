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
pub mod theme;
pub mod view;
pub mod wrap;

use std::io::stdout;
use std::path::PathBuf;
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

use crate::app::{App, Effect, Item};

#[derive(Debug, Clone)]
pub struct Options {
    pub cwd: PathBuf,
    pub theme: Option<String>,
    /// Para guardar el modelo y el tema elegidos.
    pub home: Home,
}

/// Toma la terminal hasta que la persona sale. Al volver, la terminal queda
/// como estaba y el motor ya recibió `Shutdown`.
pub async fn run(
    commands: mpsc::Sender<Command>,
    mut events: mpsc::Receiver<AgentEvent>,
    options: Options,
) -> anyhow::Result<()> {
    let mut app = App::new(options.cwd.clone(), options.theme.as_deref());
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

    loop {
        app.now_ms = now_ms();
        terminal.draw(|frame| view::draw(frame, app))?;

        let effects = tokio::select! {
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
            }
        }
    }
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
