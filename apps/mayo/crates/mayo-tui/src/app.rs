use std::path::PathBuf;

use crossterm::event::{
    Event, KeyCode, KeyEvent, KeyEventKind, KeyModifiers, MouseEvent, MouseEventKind,
};
use mayo_protocol::{
    AgentEvent, AgentState, Command, FinishReason, Message, Part, Role, ThreadSummary, Usage,
};

use crate::composer::Composer;
use crate::files::{self, FileEntry};
use crate::theme::{self, Theme};

/// Una entrada de la conversación tal como se dibuja.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Item {
    User(String),
    Assistant { reasoning: String, text: String },
    Notice(String),
    Error(String),
}

/// La respuesta que está llegando.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct Live {
    pub reasoning: String,
    pub text: String,
}

/// Lo que la TUI pide hacer fuera de sí misma.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Effect {
    Send(Command),
    /// Guardar como predeterminado en la configuración de la persona.
    SaveModel(String),
    SaveTheme(String),
    Quit,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct SlashCommand {
    pub name: &'static str,
    pub args: &'static str,
    pub help: &'static str,
}

pub const COMMANDS: &[SlashCommand] = &[
    SlashCommand { name: "help", args: "", help: "Atajos y comandos" },
    SlashCommand { name: "model", args: "proveedor:modelo", help: "Cambia el modelo" },
    SlashCommand { name: "new", args: "", help: "Conversación nueva" },
    SlashCommand { name: "sessions", args: "", help: "Abre una conversación guardada" },
    SlashCommand { name: "sidebar", args: "", help: "Muestra u oculta el panel lateral" },
    SlashCommand { name: "theme", args: "nombre", help: "Cambia los colores" },
    SlashCommand { name: "quit", args: "", help: "Sale de mayo" },
];

/// La lista de conversaciones guardadas, abierta sobre la pantalla.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Picker {
    pub threads: Vec<ThreadSummary>,
    pub selected: usize,
}

#[derive(Debug)]
pub struct App {
    pub theme: Theme,
    pub cwd: PathBuf,
    /// La carpeta tal como se muestra (con `~` si cuelga de la personal).
    pub cwd_label: String,
    pub model: Option<String>,
    pub state: AgentState,
    pub title: Option<String>,
    pub items: Vec<Item>,
    pub live: Option<Live>,
    pub composer: Composer,
    pub history: Vec<String>,
    history_at: Option<usize>,
    /// Líneas que la vista está subida desde el final (0 = sigue lo último).
    pub scroll_back: usize,
    /// Alto de la conversación en el último dibujo (para paginar).
    pub viewport: usize,
    pub last_usage: Usage,
    pub total_usage: Usage,
    pub sidebar: bool,
    pub files: Vec<FileEntry>,
    pub picker: Option<Picker>,
    /// Fila elegida en el autocompletado de `/`.
    pub completion: usize,
    pub retry: Option<String>,
    pub spinner: usize,
    /// La hora actual (ms desde 1970); la fija quien dibuja.
    pub now_ms: i64,
}

impl App {
    pub fn new(cwd: PathBuf, theme_name: Option<&str>) -> Self {
        let files = files::list(&cwd);
        Self {
            theme: theme_name.and_then(theme::find).unwrap_or(theme::MAYO),
            cwd_label: display_dir(&cwd),
            cwd,
            model: None,
            state: AgentState::Idle,
            title: None,
            items: Vec::new(),
            live: None,
            composer: Composer::default(),
            history: Vec::new(),
            history_at: None,
            scroll_back: 0,
            viewport: 10,
            last_usage: Usage::default(),
            total_usage: Usage::default(),
            sidebar: false,
            files,
            picker: None,
            completion: 0,
            retry: None,
            spinner: 0,
            now_ms: 0,
        }
    }

    pub fn is_busy(&self) -> bool {
        self.state.is_busy()
    }

    pub fn tick(&mut self) {
        self.spinner = self.spinner.wrapping_add(1);
    }

    /// Los comandos que casan con lo tecleado, si se está escribiendo uno.
    pub fn completions(&self) -> Vec<SlashCommand> {
        let text = self.composer.text();
        let Some(typed) = text.strip_prefix('/') else { return Vec::new() };
        if typed.contains(char::is_whitespace) {
            return Vec::new();
        }
        let mut matches: Vec<SlashCommand> =
            COMMANDS.iter().filter(|command| command.name.starts_with(typed)).copied().collect();
        matches.extend(
            COMMANDS
                .iter()
                .filter(|command| !command.name.starts_with(typed) && command.name.contains(typed)),
        );
        matches
    }

    // ---- lo que llega del motor -------------------------------------------

    pub fn on_agent(&mut self, event: AgentEvent) {
        match event {
            AgentEvent::ThreadOpened { title, messages, .. } => {
                self.title = title;
                self.items = messages.iter().filter_map(item_from).collect();
                self.live = None;
                self.scroll_back = 0;
                self.last_usage = Usage::default();
                self.total_usage = Usage::default();
            }
            AgentEvent::Threads { threads } => {
                if threads.is_empty() {
                    self.notice("No hay conversaciones guardadas en esta carpeta.");
                } else {
                    self.picker = Some(Picker { threads, selected: 0 });
                }
            }
            AgentEvent::ModelChanged { model } => self.model = Some(model),
            AgentEvent::State { state, .. } => {
                self.state = state;
                if state != AgentState::Retrying {
                    self.retry = None;
                }
            }
            AgentEvent::TurnStarted { .. } => self.live = Some(Live::default()),
            AgentEvent::TextDelta { text } => {
                self.live.get_or_insert_default().text.push_str(&text);
            }
            AgentEvent::ReasoningDelta { text } => {
                self.live.get_or_insert_default().reasoning.push_str(&text);
            }
            AgentEvent::Retry { attempt, wait_ms, detail } => {
                self.retry = Some(format!(
                    "intento {attempt} falló, reintento en {} s · {detail}",
                    wait_ms / 1000
                ));
            }
            AgentEvent::Usage { last, total } => {
                self.last_usage = last;
                self.total_usage = total;
            }
            AgentEvent::MessageCompleted { message } => {
                self.live = None;
                self.items.extend(item_from(&message));
            }
            AgentEvent::TurnFinished { reason, .. } => {
                self.live = None;
                match reason {
                    FinishReason::Cancelled => self.notice("Detenido."),
                    FinishReason::Truncated => {
                        self.notice("La respuesta se cortó por el tope de tokens de salida.");
                    }
                    FinishReason::Completed | FinishReason::Failed => {}
                }
            }
            AgentEvent::Error { message } => self.items.push(Item::Error(message)),
        }
    }

    fn notice(&mut self, text: impl Into<String>) {
        self.items.push(Item::Notice(text.into()));
    }

    // ---- lo que llega de la terminal --------------------------------------

    pub fn on_terminal(&mut self, event: Event) -> Vec<Effect> {
        match event {
            Event::Key(key) if key.kind != KeyEventKind::Release => self.on_key(key),
            Event::Paste(text) => {
                self.composer.insert_str(&text);
                self.completion = 0;
                Vec::new()
            }
            Event::Mouse(MouseEvent { kind: MouseEventKind::ScrollUp, .. }) => {
                self.scroll_back += 3;
                Vec::new()
            }
            Event::Mouse(MouseEvent { kind: MouseEventKind::ScrollDown, .. }) => {
                self.scroll_back = self.scroll_back.saturating_sub(3);
                Vec::new()
            }
            _ => Vec::new(),
        }
    }

    fn on_key(&mut self, key: KeyEvent) -> Vec<Effect> {
        if self.picker.is_some() {
            return self.on_picker_key(key);
        }
        let ctrl = key.modifiers.contains(KeyModifiers::CONTROL);
        let alt = key.modifiers.contains(KeyModifiers::ALT);
        let shift = key.modifiers.contains(KeyModifiers::SHIFT);
        let completions = self.completions();

        match key.code {
            KeyCode::Char('c') if ctrl => {
                if self.is_busy() {
                    return vec![Effect::Send(Command::Cancel)];
                }
                if self.composer.is_empty() {
                    return vec![Effect::Quit];
                }
                self.composer.take();
            }
            KeyCode::Char('d') if ctrl && self.composer.is_empty() => return vec![Effect::Quit],
            KeyCode::Esc if self.is_busy() => return vec![Effect::Send(Command::Cancel)],
            KeyCode::Char('b') if ctrl => self.toggle_sidebar(),
            KeyCode::Char('w') if ctrl => self.composer.delete_word(),
            KeyCode::Char('u') if ctrl => {
                self.composer.take();
            }
            KeyCode::Char('j') if ctrl => self.composer.insert('\n'),
            KeyCode::Enter if alt || shift => self.composer.insert('\n'),
            KeyCode::Enter => return self.submit(&completions),
            KeyCode::Tab => {
                if let Some(command) = completions.get(self.completion) {
                    self.complete(command);
                }
            }
            KeyCode::Up if !completions.is_empty() => {
                self.completion = self.completion.saturating_sub(1);
            }
            KeyCode::Down if !completions.is_empty() => {
                self.completion = (self.completion + 1).min(completions.len() - 1);
            }
            KeyCode::Up if !self.composer.has_newline() => self.history_previous(),
            KeyCode::Down if !self.composer.has_newline() => self.history_next(),
            KeyCode::PageUp => self.scroll_back += self.viewport.saturating_sub(2).max(1),
            KeyCode::PageDown => {
                self.scroll_back =
                    self.scroll_back.saturating_sub(self.viewport.saturating_sub(2).max(1));
            }
            KeyCode::Left => self.composer.left(),
            KeyCode::Right => self.composer.right(),
            KeyCode::Home => self.composer.home(),
            KeyCode::End => self.composer.end(),
            KeyCode::Backspace => {
                self.composer.backspace();
                self.completion = 0;
            }
            KeyCode::Delete => self.composer.delete(),
            KeyCode::Char(c) if !ctrl && !alt => {
                self.composer.insert(c);
                self.completion = 0;
            }
            _ => {}
        }
        Vec::new()
    }

    fn on_picker_key(&mut self, key: KeyEvent) -> Vec<Effect> {
        let Some(picker) = &mut self.picker else { return Vec::new() };
        match key.code {
            KeyCode::Esc => self.picker = None,
            KeyCode::Char('c') if key.modifiers.contains(KeyModifiers::CONTROL) => {
                self.picker = None;
            }
            KeyCode::Up => picker.selected = picker.selected.saturating_sub(1),
            KeyCode::Down => {
                picker.selected = (picker.selected + 1).min(picker.threads.len().saturating_sub(1));
            }
            KeyCode::Enter => {
                let chosen = picker.threads.get(picker.selected).map(|thread| thread.id.clone());
                self.picker = None;
                if let Some(thread_id) = chosen {
                    return vec![Effect::Send(Command::OpenThread { thread_id })];
                }
            }
            _ => {}
        }
        Vec::new()
    }

    fn toggle_sidebar(&mut self) {
        self.sidebar = !self.sidebar;
        if self.sidebar {
            self.files = files::list(&self.cwd);
        }
    }

    fn complete(&mut self, command: &SlashCommand) {
        let space = if command.args.is_empty() { "" } else { " " };
        self.composer.set(format!("/{}{space}", command.name));
        self.completion = 0;
    }

    fn history_previous(&mut self) {
        if self.history.is_empty() {
            return;
        }
        let index = match self.history_at {
            Some(index) => index.saturating_sub(1),
            None => self.history.len() - 1,
        };
        self.history_at = Some(index);
        self.composer.set(self.history[index].clone());
    }

    fn history_next(&mut self) {
        let Some(index) = self.history_at else { return };
        if index + 1 < self.history.len() {
            self.history_at = Some(index + 1);
            self.composer.set(self.history[index + 1].clone());
        } else {
            self.history_at = None;
            self.composer.take();
        }
    }

    fn submit(&mut self, completions: &[SlashCommand]) -> Vec<Effect> {
        // Enter sobre el autocompletado corre el comando elegido si no pide
        // nada más; si pide argumentos, lo deja escrito.
        if let Some(command) = completions.get(self.completion)
            && self.composer.text() != format!("/{}", command.name)
        {
            self.complete(command);
            if !command.args.is_empty() {
                return Vec::new();
            }
        }
        let text = self.composer.take();
        let text = text.trim();
        if text.is_empty() {
            return Vec::new();
        }
        self.history_at = None;
        if self.history.last().map(String::as_str) != Some(text) {
            self.history.push(text.to_owned());
        }
        self.scroll_back = 0;
        self.completion = 0;
        if let Some(command) = text.strip_prefix('/') {
            return self.slash(command);
        }
        self.items.push(Item::User(text.to_owned()));
        vec![Effect::Send(Command::Submit { text: text.to_owned() })]
    }

    fn slash(&mut self, input: &str) -> Vec<Effect> {
        let (name, argument) = match input.split_once(char::is_whitespace) {
            Some((name, argument)) => (name, argument.trim()),
            None => (input, ""),
        };
        match name {
            "help" => self.notice(help_text()),
            "quit" | "exit" => return vec![Effect::Quit],
            "new" => return vec![Effect::Send(Command::NewThread)],
            "sessions" => return vec![Effect::Send(Command::ListThreads)],
            "sidebar" => self.toggle_sidebar(),
            "model" if argument.is_empty() => {
                let current = self.model.as_deref().unwrap_or("ninguno");
                self.notice(format!(
                    "Modelo: {current}. Cambia con `/model proveedor:modelo`; \
                     los de un proveedor: `mayo models <proveedor>`."
                ));
            }
            "model" => {
                return vec![
                    Effect::Send(Command::SetModel { model: argument.to_owned() }),
                    Effect::SaveModel(argument.to_owned()),
                ];
            }
            "theme" => match theme::find(argument) {
                Some(theme) => {
                    self.theme = theme;
                    return vec![Effect::SaveTheme(argument.to_owned())];
                }
                None => {
                    let names: Vec<_> = theme::THEMES.iter().map(|(name, _)| *name).collect();
                    self.notice(format!("Temas: {}. Usa `/theme nombre`.", names.join(", ")));
                }
            },
            other => self.items.push(Item::Error(format!(
                "No conozco «/{other}». Escribe `/help` para ver los comandos."
            ))),
        }
        Vec::new()
    }
}

fn help_text() -> String {
    let mut text = String::from("Comandos\n");
    for command in COMMANDS {
        let usage = format!("/{} {}", command.name, command.args);
        text.push_str(&format!("  {usage:<26} {}\n", command.help));
    }
    text.push_str(
        "\nAtajos\n  \
         Enter                      Envía\n  \
         Alt+Enter · Ctrl+J         Línea nueva\n  \
         Esc · Ctrl+C               Detiene el turno (Ctrl+C sin texto: sale)\n  \
         ↑ ↓                        Mensajes anteriores\n  \
         RePág · AvPág · rueda      Sube y baja la conversación\n  \
         Ctrl+B                     Panel lateral\n  \
         Ctrl+W · Ctrl+U            Borra palabra · borra todo",
    );
    text
}

fn item_from(message: &Message) -> Option<Item> {
    match message.role {
        Role::User => {
            let text = message.text();
            (!text.is_empty()).then_some(Item::User(text))
        }
        Role::Assistant => {
            let reasoning: String = message
                .parts
                .iter()
                .filter_map(|part| match part {
                    Part::Reasoning { text, .. } => Some(text.as_str()),
                    _ => None,
                })
                .collect();
            let text = message.text();
            (!text.is_empty() || !reasoning.is_empty())
                .then_some(Item::Assistant { reasoning, text })
        }
    }
}

/// La carpeta con `~` en vez de la personal.
fn display_dir(dir: &std::path::Path) -> String {
    let full = dir.to_string_lossy().replace('\\', "/");
    let home = std::env::var("USERPROFILE").or_else(|_| std::env::var("HOME")).ok();
    match home.map(|home| home.replace('\\', "/")) {
        Some(home) if !home.is_empty() && full.starts_with(&home) => {
            format!("~{}", &full[home.len()..])
        }
        _ => full,
    }
}

#[cfg(test)]
pub(crate) mod tests {
    use super::*;

    pub(crate) fn app() -> App {
        let mut app = App::new(PathBuf::from("/no/existe"), None);
        app.cwd_label = "~/proyecto".into();
        app.model = Some("anthropic:claude-x".into());
        app
    }

    pub(crate) fn key(code: KeyCode) -> Event {
        Event::Key(KeyEvent::new(code, KeyModifiers::NONE))
    }

    fn ctrl(c: char) -> Event {
        Event::Key(KeyEvent::new(KeyCode::Char(c), KeyModifiers::CONTROL))
    }

    pub(crate) fn type_text(app: &mut App, text: &str) {
        for c in text.chars() {
            app.on_terminal(key(KeyCode::Char(c)));
        }
    }

    #[test]
    fn enter_envia_y_guarda_en_el_historial() {
        let mut app = app();
        type_text(&mut app, "hola");
        let effects = app.on_terminal(key(KeyCode::Enter));
        assert_eq!(effects, vec![Effect::Send(Command::Submit { text: "hola".into() })]);
        assert_eq!(app.items, vec![Item::User("hola".into())]);
        assert!(app.composer.is_empty());

        app.on_terminal(key(KeyCode::Up));
        assert_eq!(app.composer.text(), "hola");
        app.on_terminal(key(KeyCode::Down));
        assert!(app.composer.is_empty());
        assert!(app.on_terminal(key(KeyCode::Enter)).is_empty());
    }

    #[test]
    fn alt_enter_agrega_una_linea() {
        let mut app = app();
        type_text(&mut app, "a");
        app.on_terminal(Event::Key(KeyEvent::new(KeyCode::Enter, KeyModifiers::ALT)));
        type_text(&mut app, "b");
        assert_eq!(app.composer.text(), "a\nb");
    }

    #[test]
    fn el_streaming_se_acumula_y_al_completarse_pasa_a_la_conversacion() {
        let mut app = app();
        app.on_agent(AgentEvent::TurnStarted { turn_id: "t".into() });
        app.on_agent(AgentEvent::State { state: AgentState::Reasoning, detail: None });
        app.on_agent(AgentEvent::ReasoningDelta { text: "mm".into() });
        app.on_agent(AgentEvent::TextDelta { text: "Ho".into() });
        app.on_agent(AgentEvent::TextDelta { text: "la".into() });
        assert!(app.is_busy());
        assert_eq!(app.live, Some(Live { reasoning: "mm".into(), text: "Hola".into() }));

        app.on_agent(AgentEvent::MessageCompleted {
            message: Message::assistant(vec![
                Part::Reasoning { text: "mm".into(), signature: None },
                Part::Text { text: "Hola".into() },
            ]),
        });
        app.on_agent(AgentEvent::TurnFinished {
            turn_id: "t".into(),
            reason: FinishReason::Completed,
        });
        app.on_agent(AgentEvent::State { state: AgentState::Idle, detail: None });
        assert_eq!(app.live, None);
        assert_eq!(
            app.items,
            vec![Item::Assistant { reasoning: "mm".into(), text: "Hola".into() }]
        );
        assert!(!app.is_busy());
    }

    #[test]
    fn ctrl_c_detiene_si_trabaja_limpia_si_hay_texto_y_sale_si_no() {
        let mut app = app();
        app.state = AgentState::Reasoning;
        assert_eq!(app.on_terminal(ctrl('c')), vec![Effect::Send(Command::Cancel)]);
        assert_eq!(app.on_terminal(key(KeyCode::Esc)), vec![Effect::Send(Command::Cancel)]);

        app.state = AgentState::Idle;
        type_text(&mut app, "borrador");
        assert!(app.on_terminal(ctrl('c')).is_empty());
        assert!(app.composer.is_empty());
        assert_eq!(app.on_terminal(ctrl('c')), vec![Effect::Quit]);
    }

    #[test]
    fn el_autocompletado_filtra_y_completa() {
        let mut app = app();
        type_text(&mut app, "/s");
        let names: Vec<_> = app.completions().iter().map(|command| command.name).collect();
        assert_eq!(names, vec!["sessions", "sidebar"]);

        app.on_terminal(key(KeyCode::Down));
        assert!(app.on_terminal(key(KeyCode::Enter)).is_empty());
        assert!(app.sidebar, "Enter corre el comando elegido");

        type_text(&mut app, "/mo");
        app.on_terminal(key(KeyCode::Tab));
        assert_eq!(app.composer.text(), "/model ");
        type_text(&mut app, "ollama:qwen3");
        assert_eq!(
            app.on_terminal(key(KeyCode::Enter)),
            vec![
                Effect::Send(Command::SetModel { model: "ollama:qwen3".into() }),
                Effect::SaveModel("ollama:qwen3".into()),
            ]
        );
    }

    #[test]
    fn comandos_de_barra() {
        let mut app = app();
        let run = |app: &mut App, text: &str| {
            type_text(app, text);
            app.on_terminal(key(KeyCode::Enter))
        };
        assert_eq!(run(&mut app, "/new"), vec![Effect::Send(Command::NewThread)]);
        assert_eq!(run(&mut app, "/sessions"), vec![Effect::Send(Command::ListThreads)]);
        assert_eq!(run(&mut app, "/quit"), vec![Effect::Quit]);
        assert_eq!(run(&mut app, "/theme claro"), vec![Effect::SaveTheme("claro".into())]);
        assert_eq!(app.theme, theme::LIGHT);

        assert!(run(&mut app, "/nada").is_empty());
        assert!(matches!(app.items.last(), Some(Item::Error(text)) if text.contains("/nada")));
        assert!(run(&mut app, "/help").is_empty());
        assert!(matches!(app.items.last(), Some(Item::Notice(text)) if text.contains("/sessions")));
    }

    #[test]
    fn elegir_una_conversacion_guardada() {
        let mut app = app();
        let thread = |id: &str| ThreadSummary { id: id.into(), title: None, updated_at: 0 };
        app.on_agent(AgentEvent::Threads { threads: vec![thread("a"), thread("b")] });
        app.on_terminal(key(KeyCode::Down));
        app.on_terminal(key(KeyCode::Down));
        assert_eq!(
            app.on_terminal(key(KeyCode::Enter)),
            vec![Effect::Send(Command::OpenThread { thread_id: "b".into() })]
        );
        assert_eq!(app.picker, None);

        app.on_agent(AgentEvent::Threads { threads: vec![] });
        assert_eq!(app.picker, None);
        assert!(matches!(app.items.last(), Some(Item::Notice(_))));
    }

    #[test]
    fn abrir_una_conversacion_reemplaza_la_vista() {
        let mut app = app();
        app.items.push(Item::Notice("vieja".into()));
        app.scroll_back = 9;
        app.on_agent(AgentEvent::ThreadOpened {
            thread_id: "t".into(),
            title: Some("Título".into()),
            messages: vec![
                Message::user("pregunta"),
                Message::assistant(vec![Part::Text { text: "respuesta".into() }]),
            ],
        });
        assert_eq!(app.title.as_deref(), Some("Título"));
        assert_eq!(app.scroll_back, 0);
        assert_eq!(
            app.items,
            vec![
                Item::User("pregunta".into()),
                Item::Assistant { reasoning: String::new(), text: "respuesta".into() },
            ]
        );
    }
}
