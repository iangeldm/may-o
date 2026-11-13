use std::path::PathBuf;

use crossterm::event::{
    Event, KeyCode, KeyEvent, KeyEventKind, KeyModifiers, MouseEvent, MouseEventKind,
};
use mayo_protocol::{
    AgentEvent, AgentState, Command, FinishReason, Message, Part, PermissionMode, PermissionReply,
    PermissionRequest, Role, SecuritySummary, ThreadSummary, ToolStatus, Usage,
};
use serde_json::Value;

use crate::composer::Composer;
use crate::files::{self, FileEntry};
use crate::theme::{self, Theme};

/// Una entrada de la conversación tal como se dibuja.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Item {
    User(String),
    Assistant {
        reasoning: String,
        text: String,
    },
    /// Una acción del agente: una llamada a una herramienta.
    Tool(ToolItem),
    Notice(String),
    Error(String),
}

/// En qué punto está una llamada.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ToolState {
    /// Pedida; aún no corre.
    Pending,
    AwaitingPermission,
    Running,
    Done(ToolStatus),
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ToolItem {
    pub call_id: String,
    pub name: String,
    /// Qué hace, en una línea («Leer src/main.rs», «$ cargo test»).
    pub label: String,
    pub state: ToolState,
    /// El resultado en una línea («120 líneas», «código 1»).
    pub result: String,
    /// Lo último que escribió mientras corre.
    pub output: String,
    pub duration_ms: u64,
}

/// Cuánto se guarda de la salida en vivo de una herramienta.
const LIVE_OUTPUT_CHARS: usize = 4000;

/// Una petición de permiso abierta sobre el compositor.
#[derive(Debug, Clone, PartialEq)]
pub struct PermissionPrompt {
    pub request: PermissionRequest,
    pub selected: usize,
}

impl PermissionPrompt {
    /// Las respuestas posibles: tecla, texto y qué se manda.
    pub fn choices(&self) -> Vec<(char, String, PermissionReply)> {
        let mut choices = vec![('s', "Sí, esta vez".to_owned(), PermissionReply::Once)];
        if let Some(pattern) = &self.request.remember {
            choices.push((
                'a',
                format!("Sí, y no preguntes más en esta sesión por «{pattern}»"),
                PermissionReply::Session,
            ));
        }
        choices.push(('n', "No".to_owned(), PermissionReply::Deny));
        choices
    }
}

/// Qué diálogo de seguridad está abierto (`docs/SEGURIDAD.md` §1.4).
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum SecurityDialog {
    /// `/confiar`: apagar «contenido externo».
    Trust,
    /// `/exposicion`: revisar lo sensible y mantener o restablecer.
    Exposure,
    /// La segunda confirmación de «restablecer».
    ConfirmReset,
}

/// Un diálogo de seguridad abierto sobre el compositor. Guarda el estado que
/// la persona está revisando: lo que decide vale hasta ahí (`last_seq`).
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct SecurityPrompt {
    pub dialog: SecurityDialog,
    pub state: SecuritySummary,
    /// La opción por defecto es siempre la que no cambia nada (la 0).
    pub selected: usize,
}

impl SecurityPrompt {
    pub fn title(&self) -> &'static str {
        match self.dialog {
            SecurityDialog::Trust => " /confiar · contenido externo ",
            SecurityDialog::Exposure => " /exposicion · datos sensibles ",
            SecurityDialog::ConfirmReset => " /exposicion · ¿restablecer? ",
        }
    }

    /// Lo que la persona revisa antes de decidir.
    pub fn lines(&self) -> Vec<String> {
        let state = &self.state;
        match self.dialog {
            SecurityDialog::Trust => {
                let mut origins: Vec<&str> = Vec::new();
                for source in &state.external {
                    if !origins.contains(&source.source.as_str()) {
                        origins.push(&source.source);
                    }
                }
                let first = state.tainted_source.as_deref().unwrap_or("una fuente externa");
                vec![
                    format!("El modelo vio contenido de afuera desde {first}."),
                    format!(
                        "{} sin revisar: {}",
                        plural(state.external.len(), "resultado externo", "resultados externos"),
                        origins.join(", ")
                    ),
                    if state.exposed {
                        "Confiar no cambia «datos sensibles»: eso se revisa con /exposicion."
                            .to_owned()
                    } else {
                        "Confiar solo apaga el aviso de contenido externo.".to_owned()
                    },
                ]
            }
            SecurityDialog::Exposure => {
                let mut lines = vec![format!(
                    "El modelo vio datos sensibles desde {}.",
                    state.exposed_source.as_deref().unwrap_or("una fuente sensible")
                )];
                for source in state.sensitive.iter().take(3) {
                    lines.push(format!("· {} ({})", source.source, source.tool));
                }
                if state.sensitive.len() > 3 {
                    lines.push(format!("· y {} más", state.sensitive.len() - 3));
                }
                lines.push(format!(
                    "Salieron con datos sensibles: {} de {}.",
                    plural(state.exposed_egress as usize, "petición", "peticiones"),
                    state.egress
                ));
                lines
            }
            SecurityDialog::ConfirmReset => vec![
                "Declaras que lo leído no era sensible (p. ej. un .env.example).".to_owned(),
                "El historial no se borra: solo deja de contar como expuesto.".to_owned(),
            ],
        }
    }

    /// Las respuestas: tecla y texto. La primera no cambia nada.
    pub fn choices(&self) -> Vec<(char, &'static str)> {
        match self.dialog {
            SecurityDialog::Trust => {
                vec![('n', "No, que siga preguntando"), ('s', "Sí, confío en este contenido")]
            }
            SecurityDialog::Exposure => {
                vec![('m', "Mantener"), ('r', "Restablecer: lo leído no era sensible")]
            }
            SecurityDialog::ConfirmReset => vec![('n', "No, mantener"), ('s', "Sí, restablecer")],
        }
    }

    /// Filas que ocupa en pantalla (con el borde).
    pub fn rows(&self) -> usize {
        self.lines().len() + self.choices().len() + 2
    }
}

fn plural(count: usize, one: &str, many: &str) -> String {
    format!("{count} {}", if count == 1 { one } else { many })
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
    /// Capturar el ratón (rueda) o soltarlo (seleccionar texto); se guarda.
    SetMouse(bool),
    /// Entrar con la cuenta de May-O (ver [`crate::services`]).
    Login,
    Logout,
    /// Pedir la lista de modelos (llega como [`UiEvent::Models`]).
    LoadModels,
    Quit,
}

/// Lo que vuelve de [`crate::services::Services`].
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum UiEvent {
    /// El código de `/login` ya está pedido: falta que la persona lo apruebe.
    LoginCode {
        user_code: String,
        url: String,
    },
    LoggedIn {
        email: String,
    },
    LoggedOut,
    Models(Vec<String>),
    /// Algo de lo anterior falló; el texto ya es para la persona.
    Failed(String),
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
    SlashCommand { name: "models", args: "", help: "Elige un modelo de la lista" },
    SlashCommand { name: "login", args: "", help: "Entra con tu cuenta de May-O" },
    SlashCommand { name: "logout", args: "", help: "Cierra la sesión de May-O" },
    SlashCommand { name: "mode", args: "manual|auto", help: "Cuánto pregunta antes de actuar" },
    SlashCommand { name: "new", args: "", help: "Conversación nueva" },
    SlashCommand { name: "sessions", args: "", help: "Abre una conversación guardada" },
    SlashCommand { name: "resume", args: "", help: "Continúa un turno que quedó a medias" },
    SlashCommand { name: "compact", args: "", help: "Resume lo viejo para liberar contexto" },
    SlashCommand { name: "confiar", args: "", help: "Confía en el contenido externo visto" },
    SlashCommand { name: "exposicion", args: "", help: "Revisa los datos sensibles vistos" },
    SlashCommand { name: "sidebar", args: "", help: "Muestra u oculta el panel lateral" },
    SlashCommand { name: "mouse", args: "", help: "Rueda del ratón o seleccionar texto" },
    SlashCommand { name: "theme", args: "nombre", help: "Cambia los colores" },
    SlashCommand { name: "quit", args: "", help: "Sale de mayo" },
];

/// Qué lista está abierta.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum PickerKind {
    Threads(Vec<ThreadSummary>),
    Models(Vec<String>),
}

/// Una lista abierta sobre la pantalla; lo tecleado la filtra.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Picker {
    pub kind: PickerKind,
    /// Posición dentro de lo filtrado ([`Picker::visible`]).
    pub selected: usize,
    pub query: String,
}

impl Picker {
    pub fn new(kind: PickerKind) -> Self {
        Self { kind, selected: 0, query: String::new() }
    }

    /// El texto de una fila (lo que se filtra).
    fn label(&self, index: usize) -> String {
        match &self.kind {
            PickerKind::Threads(threads) => {
                threads[index].title.clone().unwrap_or_else(|| "(sin título)".to_owned())
            }
            PickerKind::Models(models) => models[index].clone(),
        }
    }

    fn len(&self) -> usize {
        match &self.kind {
            PickerKind::Threads(threads) => threads.len(),
            PickerKind::Models(models) => models.len(),
        }
    }

    /// Los índices que casan con lo tecleado: cada palabra debe aparecer
    /// (sin distinguir mayúsculas).
    pub fn visible(&self) -> Vec<usize> {
        let query = self.query.to_lowercase();
        let words: Vec<&str> = query.split_whitespace().collect();
        (0..self.len())
            .filter(|index| {
                let label = self.label(*index).to_lowercase();
                words.iter().all(|word| label.contains(word))
            })
            .collect()
    }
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
    /// Llegó la nota de continuación: la próxima respuesta se pinta pegada
    /// a la anterior, sin aviso entre medias.
    continuing: bool,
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
    /// Lo que ocupa la conversación y lo que cabe (tokens, estimado).
    pub context: Option<(u64, u64)>,
    pub sidebar: bool,
    pub files: Vec<FileEntry>,
    pub picker: Option<Picker>,
    /// ¿La TUI captura el ratón? (rueda sí, selección con Shift+arrastrar).
    pub mouse: bool,
    /// El correo de la cuenta de May-O con sesión, si hay.
    pub account: Option<String>,
    /// Hay un `/login` esperando a que la persona apruebe el código.
    pub login_pending: bool,
    /// El permiso que el agente espera, si alguno.
    pub permission: Option<PermissionPrompt>,
    /// El estado de seguridad de la conversación (lo manda el motor).
    pub security: SecuritySummary,
    /// `/confiar` o `/exposicion` abiertos.
    pub security_prompt: Option<SecurityPrompt>,
    pub mode: PermissionMode,
    /// El paso del turno en curso (llamadas al modelo).
    pub step: u32,
    /// La herramienta que el modelo está escribiendo ahora mismo.
    pub pending_tool: Option<String>,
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
            continuing: false,
            live: None,
            composer: Composer::default(),
            history: Vec::new(),
            history_at: None,
            scroll_back: 0,
            viewport: 10,
            last_usage: Usage::default(),
            total_usage: Usage::default(),
            context: None,
            sidebar: false,
            files,
            picker: None,
            mouse: false,
            account: None,
            login_pending: false,
            permission: None,
            security: SecuritySummary::default(),
            security_prompt: None,
            mode: PermissionMode::Manual,
            step: 0,
            pending_tool: None,
            completion: 0,
            retry: None,
            spinner: 0,
            now_ms: 0,
        }
    }

    pub fn is_busy(&self) -> bool {
        self.state.is_busy()
    }

    /// ¿Hay un diálogo esperando respuesta sobre el compositor?
    pub fn dialog_open(&self) -> bool {
        self.permission.is_some() || self.security_prompt.is_some()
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
        // Lo escrito entero gana a lo que solo empieza igual (`/mode` no es `/model`).
        matches.sort_by_key(|command| command.name != typed);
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
                self.security_prompt = None;
                self.title = title;
                self.items = items_from(&messages);
                self.continuing = false;
                self.live = None;
                self.permission = None;
                self.scroll_back = 0;
                self.last_usage = Usage::default();
                self.total_usage = Usage::default();
                self.context = None;
            }
            AgentEvent::Threads { threads } => {
                if threads.is_empty() {
                    self.notice("No hay conversaciones guardadas en esta carpeta.");
                } else {
                    self.picker = Some(Picker::new(PickerKind::Threads(threads)));
                }
            }
            AgentEvent::ModelChanged { model } => self.model = Some(model),
            AgentEvent::State { state, .. } => {
                self.state = state;
                if state != AgentState::Retrying {
                    self.retry = None;
                }
            }
            AgentEvent::ModeChanged { mode } => self.mode = mode,
            AgentEvent::TurnStarted { .. } => {
                self.live = Some(Live::default());
                self.step = 0;
            }
            AgentEvent::StepStarted { step } => self.step = step,
            AgentEvent::ToolCallPending { name, .. } => self.pending_tool = Some(name),
            AgentEvent::ToolCall { call_id, name, summary, .. } => {
                self.pending_tool = None;
                self.items.push(Item::Tool(ToolItem {
                    call_id,
                    name,
                    label: summary,
                    state: ToolState::Pending,
                    result: String::new(),
                    output: String::new(),
                    duration_ms: 0,
                }));
            }
            AgentEvent::PermissionRequested { request } => {
                if let Some(tool) = self.tool_mut(&request.call_id) {
                    tool.state = ToolState::AwaitingPermission;
                }
                self.permission = Some(PermissionPrompt { request, selected: 0 });
                self.scroll_back = 0;
            }
            AgentEvent::PermissionResolved { request_id } => {
                if let Some(prompt) = self.permission.take_if(|p| p.request.id == request_id)
                    && let Some(tool) = self.tool_mut(&prompt.request.call_id)
                    && tool.state == ToolState::AwaitingPermission
                {
                    tool.state = ToolState::Pending;
                }
            }
            // La herramienta ya se pinta como negada con su `ToolFinished`.
            AgentEvent::PermissionDenied { .. } => {}
            AgentEvent::ToolStarted { call_id } => {
                if let Some(tool) = self.tool_mut(&call_id) {
                    tool.state = ToolState::Running;
                }
            }
            AgentEvent::ToolOutput { call_id, text } => {
                if let Some(tool) = self.tool_mut(&call_id) {
                    tool.output.push_str(&text);
                    let extra = tool.output.chars().count().saturating_sub(LIVE_OUTPUT_CHARS);
                    if extra > 0 {
                        tool.output = tool.output.chars().skip(extra).collect();
                    }
                }
            }
            AgentEvent::ToolFinished { call_id, status, summary, duration_ms } => {
                if let Some(tool) = self.tool_mut(&call_id) {
                    tool.state = ToolState::Done(status);
                    tool.result = summary;
                    tool.duration_ms = duration_ms;
                }
            }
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
            AgentEvent::Context { used_tokens, window_tokens } => {
                self.context = Some((used_tokens, window_tokens));
            }
            AgentEvent::Compacted {
                before_tokens,
                after_tokens,
                pruned_results,
                summarized_messages,
            } => {
                let mut what = Vec::new();
                if summarized_messages > 0 {
                    what.push(format!("{summarized_messages} mensajes viejos resumidos"));
                }
                if pruned_results > 0 {
                    what.push(format!("{pruned_results} resultados viejos recortados"));
                }
                self.notice(format!(
                    "Contexto compactado: {} ({} → {} tokens). Lo guardado sigue intacto.",
                    what.join(", "),
                    before_tokens,
                    after_tokens
                ));
            }
            AgentEvent::Resumable { detail } => {
                self.notice(format!("{detail} Escribe `/resume` para continuarlo."));
            }
            AgentEvent::Notice { text } => self.notice(text),
            AgentEvent::Tainted { source } => {
                self.notice(format!(
                    "Entró contenido de afuera ({source}). Desde ahora, todo lo que cambie algo \
                     te pregunta. Si es de confianza, `/confiar`."
                ));
                self.security.tainted_source.get_or_insert(source);
                self.security.tainted = true;
            }
            AgentEvent::Exposed { source } => {
                self.notice(format!(
                    "El modelo vio datos sensibles ({source}). `/exposicion` para revisarlo."
                ));
                self.security.exposed_source.get_or_insert(source);
                self.security.exposed = true;
            }
            AgentEvent::SecurityState { state } => self.security = state,
            AgentEvent::Usage { last, total } => {
                self.last_usage = last;
                self.total_usage = total;
            }
            AgentEvent::MessageCompleted { message } => {
                self.live = None;
                self.pending_tool = None;
                // Las herramientas ya llegan con sus propios eventos.
                push_message(&mut self.items, &message, &mut self.continuing);
            }
            AgentEvent::TurnFinished { reason, .. } => {
                self.live = None;
                self.permission = None;
                self.pending_tool = None;
                match reason {
                    FinishReason::Cancelled => self.notice("Detenido."),
                    FinishReason::Truncated => {
                        self.notice(
                            "La respuesta se cortó por el tope de tokens de salida. Escribe \
                             `/resume` para continuarla.",
                        );
                    }
                    // El motor ya explicó los topes y los atascos con un error.
                    FinishReason::Completed
                    | FinishReason::Failed
                    | FinishReason::StepLimit
                    | FinishReason::ToolLimit
                    | FinishReason::TimeLimit
                    | FinishReason::Stalled => {}
                }
            }
            AgentEvent::Error { message } => self.items.push(Item::Error(message)),
        }
    }

    /// Lo que vuelve de la cuenta y de la lista de modelos.
    pub fn on_ui(&mut self, event: UiEvent) -> Vec<Effect> {
        match event {
            UiEvent::LoginCode { user_code, url } => {
                self.login_pending = true;
                self.notice(format!(
                    "Tu código: {user_code}\nAutoriza esta terminal en {url}\n(se abrió el \
                     navegador; si no, abre la dirección en cualquier equipo)."
                ));
            }
            UiEvent::LoggedIn { email } => {
                self.login_pending = false;
                let who = if email.is_empty() { String::new() } else { format!(" como {email}") };
                self.account = Some(email);
                self.notice(format!(
                    "Entraste a May-O{who}. Ya puedes usar los modelos de tu cuenta."
                ));
                // Sin modelo todavía: se abre la lista para elegir uno.
                if self.model.is_none() {
                    return vec![Effect::LoadModels];
                }
            }
            UiEvent::LoggedOut => {
                self.account = None;
                self.notice("Sesión de May-O cerrada en esta terminal.");
            }
            UiEvent::Models(models) if models.is_empty() => self.notice(
                "No hay modelos: entra con `/login` para usar los de tu cuenta, o guarda una \
                 clave con `mayo providers set <proveedor>`.",
            ),
            UiEvent::Models(models) => {
                let current = self
                    .model
                    .as_ref()
                    .and_then(|model| models.iter().position(|candidate| candidate == model));
                let mut picker = Picker::new(PickerKind::Models(models));
                // Empieza en el modelo actual.
                picker.selected = current.unwrap_or(0);
                self.picker = Some(picker);
            }
            UiEvent::Failed(message) => {
                self.login_pending = false;
                self.items.push(Item::Error(message));
            }
        }
        Vec::new()
    }

    /// La llamada con ese id (la más reciente).
    fn tool_mut(&mut self, call_id: &str) -> Option<&mut ToolItem> {
        self.items.iter_mut().rev().find_map(|item| match item {
            Item::Tool(tool) if tool.call_id == call_id => Some(tool),
            _ => None,
        })
    }

    /// ¿Hay una herramienta corriendo ahora mismo?
    pub fn tool_running(&self) -> bool {
        self.items
            .iter()
            .any(|item| matches!(item, Item::Tool(tool) if tool.state == ToolState::Running))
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
        if self.permission.is_some()
            && let Some(effects) = self.on_permission_key(key)
        {
            return effects;
        }
        if self.security_prompt.is_some()
            && let Some(effects) = self.on_security_key(key)
        {
            return effects;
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

    /// Las teclas mientras se espera un permiso. `None`: la tecla no es del
    /// diálogo (subir y bajar la conversación, el panel) y sigue su curso.
    fn on_permission_key(&mut self, key: KeyEvent) -> Option<Vec<Effect>> {
        let prompt = self.permission.as_mut()?;
        let choices = prompt.choices();
        let ctrl = key.modifiers.contains(KeyModifiers::CONTROL);
        let reply = match key.code {
            KeyCode::Esc => return Some(vec![Effect::Send(Command::Cancel)]),
            KeyCode::Char('c') if ctrl => return Some(vec![Effect::Send(Command::Cancel)]),
            KeyCode::Char('b') if ctrl => return None,
            KeyCode::PageUp | KeyCode::PageDown => return None,
            KeyCode::Up => {
                prompt.selected = prompt.selected.saturating_sub(1);
                return Some(Vec::new());
            }
            KeyCode::Down | KeyCode::Tab => {
                prompt.selected = (prompt.selected + 1).min(choices.len() - 1);
                return Some(Vec::new());
            }
            KeyCode::Enter => choices.get(prompt.selected).map(|choice| choice.2),
            KeyCode::Char(c) if !ctrl => {
                let c = c.to_ascii_lowercase();
                let c = if c == 'y' { 's' } else { c };
                choices.iter().find(|choice| choice.0 == c).map(|choice| choice.2)
            }
            _ => None,
        };
        // Cualquier otra tecla se ignora: nada se aprueba por accidente.
        let Some(reply) = reply else { return Some(Vec::new()) };
        let request_id = prompt.request.id.clone();
        Some(vec![Effect::Send(Command::PermissionReply { request_id, reply })])
    }

    /// Las teclas de `/confiar` y `/exposicion`. Esc cierra sin cambiar
    /// nada; solo la opción elegida a propósito baja un estado.
    fn on_security_key(&mut self, key: KeyEvent) -> Option<Vec<Effect>> {
        let prompt = self.security_prompt.as_mut()?;
        let choices = prompt.choices();
        let ctrl = key.modifiers.contains(KeyModifiers::CONTROL);
        let chosen = match key.code {
            KeyCode::Esc => {
                self.security_prompt = None;
                return Some(Vec::new());
            }
            KeyCode::Char('c') if ctrl => {
                self.security_prompt = None;
                return Some(Vec::new());
            }
            KeyCode::Char('b') if ctrl => return None,
            KeyCode::PageUp | KeyCode::PageDown => return None,
            KeyCode::Up => {
                prompt.selected = prompt.selected.saturating_sub(1);
                return Some(Vec::new());
            }
            KeyCode::Down | KeyCode::Tab => {
                prompt.selected = (prompt.selected + 1).min(choices.len() - 1);
                return Some(Vec::new());
            }
            KeyCode::Enter => prompt.selected,
            KeyCode::Char(c) if !ctrl => {
                let c = c.to_ascii_lowercase();
                match choices.iter().position(|choice| choice.0 == c) {
                    Some(index) => index,
                    None => return Some(Vec::new()),
                }
            }
            _ => return Some(Vec::new()),
        };
        let upto_seq = prompt.state.last_seq;
        let effects = match (prompt.dialog, chosen) {
            (SecurityDialog::Trust, 1) => vec![Effect::Send(Command::Trust { upto_seq })],
            (SecurityDialog::Exposure, 1) => {
                // Restablecer pide una segunda confirmación, otra vez con
                // «no» por defecto.
                prompt.dialog = SecurityDialog::ConfirmReset;
                prompt.selected = 0;
                return Some(Vec::new());
            }
            (SecurityDialog::ConfirmReset, 1) => vec![Effect::Send(Command::ReviewExposure {
                upto_seq,
                reset: true,
                confirmed: true,
            })],
            _ => {
                self.security_prompt = None;
                self.notice("Sin cambios.");
                return Some(Vec::new());
            }
        };
        self.security_prompt = None;
        Some(effects)
    }

    /// Abre `/confiar` o `/exposicion` si hay algo que revisar.
    fn open_security(&mut self, dialog: SecurityDialog) {
        if self.is_busy() {
            return self.notice("Espera a que termine el turno para revisar la seguridad.");
        }
        let pending = match dialog {
            SecurityDialog::Trust => self.security.tainted,
            _ => self.security.exposed,
        };
        if !pending {
            return self.notice(match dialog {
                SecurityDialog::Trust => {
                    "No hay contenido externo sin confiar en esta conversación."
                }
                _ => "El modelo no vio datos sensibles en esta conversación.",
            });
        }
        self.security_prompt =
            Some(SecurityPrompt { dialog, state: self.security.clone(), selected: 0 });
    }

    fn on_picker_key(&mut self, key: KeyEvent) -> Vec<Effect> {
        let Some(picker) = &mut self.picker else { return Vec::new() };
        let ctrl = key.modifiers.contains(KeyModifiers::CONTROL);
        let last = picker.visible().len().saturating_sub(1);
        match key.code {
            KeyCode::Esc => self.picker = None,
            KeyCode::Char('c') if ctrl => self.picker = None,
            KeyCode::Up => picker.selected = picker.selected.saturating_sub(1),
            KeyCode::Down => picker.selected = (picker.selected + 1).min(last),
            KeyCode::PageUp => picker.selected = picker.selected.saturating_sub(10),
            KeyCode::PageDown => picker.selected = (picker.selected + 10).min(last),
            KeyCode::Backspace => {
                picker.query.pop();
                picker.selected = 0;
            }
            KeyCode::Char(c) if !ctrl => {
                picker.query.push(c);
                picker.selected = 0;
            }
            KeyCode::Enter => {
                let Some(&index) = picker.visible().get(picker.selected) else {
                    return Vec::new();
                };
                match self.picker.take().map(|picker| picker.kind) {
                    Some(PickerKind::Threads(threads)) => {
                        let thread_id = threads[index].id.clone();
                        return vec![Effect::Send(Command::OpenThread { thread_id })];
                    }
                    Some(PickerKind::Models(models)) => {
                        let model = models[index].clone();
                        return vec![
                            Effect::Send(Command::SetModel { model: model.clone() }),
                            Effect::SaveModel(model),
                        ];
                    }
                    None => {}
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
            "resume" => return vec![Effect::Send(Command::Resume)],
            "compact" => return vec![Effect::Send(Command::Compact)],
            "confiar" => self.open_security(SecurityDialog::Trust),
            "exposicion" | "exposición" => self.open_security(SecurityDialog::Exposure),
            "sessions" => return vec![Effect::Send(Command::ListThreads)],
            "sidebar" => self.toggle_sidebar(),
            "mode" => match PermissionMode::parse(argument) {
                Some(mode) => return vec![Effect::Send(Command::SetMode { mode })],
                None => self.notice(format!(
                    "Modo: {}. `/mode manual` pregunta antes de cada comando; `/mode auto` deja \
                     correr los comandos normales dentro de la carpeta. Borrar y lo peligroso \
                     preguntan siempre.",
                    self.mode.label()
                )),
            },
            // Sin argumento, la lista para elegir.
            "model" | "models" if argument.is_empty() => {
                self.notice("Buscando modelos…");
                return vec![Effect::LoadModels];
            }
            "login" if self.login_pending => {
                self.notice("Ya hay un código esperando: apruébalo en la web.");
            }
            "login" => match &self.account {
                Some(email) => {
                    let who =
                        if email.is_empty() { String::new() } else { format!(" como {email}") };
                    self.notice(format!("Ya entraste a May-O{who}. `/logout` para salir."));
                }
                None => {
                    self.notice("Pidiendo un código a May-O…");
                    return vec![Effect::Login];
                }
            },
            "logout" => return vec![Effect::Logout],
            "mouse" => {
                self.mouse = !self.mouse;
                self.notice(if self.mouse {
                    "Ratón activado: la rueda sube y baja. Para seleccionar texto usa \
                     Shift+arrastrar, o `/mouse` otra vez."
                } else {
                    "Ratón desactivado: selecciona y copia texto como siempre. Sube y baja con \
                     RePág y AvPág."
                });
                return vec![Effect::SetMouse(self.mouse)];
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
         RePág · AvPág              Sube y baja la conversación (rueda: /mouse)\n  \
         Ctrl+B                     Panel lateral\n  \
         Ctrl+W · Ctrl+U            Borra palabra · borra todo\n\n\
         Cuando mayo pide permiso\n  \
         s · Enter                  Sí, esta vez\n  \
         a                          Sí, y no preguntes más en esta sesión\n  \
         n                          No\n  \
         Esc                        Detiene el turno",
    );
    text
}

/// Qué hace una llamada guardada, en una línea (al reabrir una conversación
/// ya no está el resumen que dio la herramienta).
fn tool_label(name: &str, input: &Value) -> String {
    let field = |key: &str| input.get(key).and_then(Value::as_str).filter(|text| !text.is_empty());
    if let Some(command) = field("command") {
        return format!("$ {}", command.lines().next().unwrap_or_default());
    }
    match (field("pattern"), field("path")) {
        (Some(pattern), Some(path)) => format!("{name} «{pattern}» en {path}"),
        (Some(pattern), None) => format!("{name} «{pattern}»"),
        (None, Some(path)) => format!("{name} {path}"),
        (None, None) => name.to_owned(),
    }
}

/// La conversación guardada → lo que se dibuja, con cada herramienta
/// emparejada con su resultado.
fn items_from(messages: &[Message]) -> Vec<Item> {
    let mut items: Vec<Item> = Vec::new();
    let mut continuing = false;
    for message in messages {
        push_message(&mut items, message, &mut continuing);
        for part in &message.parts {
            match part {
                Part::ToolCall { id, name, input, .. } => items.push(Item::Tool(ToolItem {
                    call_id: id.clone(),
                    name: name.clone(),
                    label: tool_label(name, input),
                    // Sin resultado guardado: el turno se cortó antes.
                    state: ToolState::Done(ToolStatus::Cancelled),
                    result: String::new(),
                    output: String::new(),
                    duration_ms: 0,
                })),
                Part::ToolResult { call_id, output, is_error, .. } => {
                    let tool = items.iter_mut().rev().find_map(|item| match item {
                        Item::Tool(tool) if tool.call_id == *call_id => Some(tool),
                        _ => None,
                    });
                    if let Some(tool) = tool {
                        let status = if *is_error { ToolStatus::Error } else { ToolStatus::Ok };
                        tool.state = ToolState::Done(status);
                        if *is_error {
                            let text = match output {
                                Value::String(text) => text.clone(),
                                other => other.to_string(),
                            };
                            tool.result = text.lines().next().unwrap_or_default().to_owned();
                        }
                    }
                }
                _ => {}
            }
        }
    }
    items
}

/// Una nota del motor al modelo, en una línea para la persona.
fn notice_label(text: &str) -> String {
    let line = text.lines().next().unwrap_or_default();
    let label: String = line.chars().take(160).collect();
    if label.chars().count() < line.chars().count() { format!("{label}…") } else { label }
}

/// Agrega lo que se ve de un mensaje. La nota de continuación no se pinta y
/// la respuesta que la sigue se pega a la anterior: en pantalla, una respuesta
/// cortada y sus continuaciones se leen como una sola.
fn push_message(items: &mut Vec<Item>, message: &Message, continuing: &mut bool) {
    if message.is_continuation() {
        *continuing = true;
        return;
    }
    let item = item_from(message);
    if std::mem::take(continuing)
        && let Some(Item::Assistant { reasoning, text }) = &item
        && let Some(Item::Assistant { reasoning: before, text: written }) = items.last_mut()
    {
        before.push_str(reasoning);
        written.push_str(text);
        return;
    }
    items.extend(item);
}

fn item_from(message: &Message) -> Option<Item> {
    match message.role {
        // Lo escribió el motor, no la persona: se muestra como aviso.
        Role::User if message.is_notice() => {
            Some(Item::Notice(notice_label(&message.notice_text())))
        }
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
    fn permission_denied_no_cambia_nada_en_pantalla() {
        let mut app = app();
        let before = (app.items.clone(), app.live.clone(), app.is_busy());
        app.on_agent(AgentEvent::PermissionDenied {
            denial: mayo_protocol::PermissionDenial {
                call_id: "c".into(),
                tool: "fs_write".into(),
                reason: mayo_protocol::DenialReason::Forbidden,
                cause: mayo_protocol::DenialCause::Hardline,
                kind: None,
                config_key: None,
                rule: None,
                rules: Vec::new(),
                target: "/x".into(),
                message: "Nunca hago esto.".into(),
            },
        });
        assert_eq!((app.items.clone(), app.live.clone(), app.is_busy()), before);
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
        assert_eq!(names, vec!["sessions", "sidebar", "models", "resume", "exposicion", "mouse"]);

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
    fn login_desde_la_tui() {
        let mut app = app();
        app.model = None;
        assert_eq!(run_slash(&mut app, "/login"), vec![Effect::Login]);
        let effects = app.on_ui(UiEvent::LoginCode {
            user_code: "ABCD-EFGH".into(),
            url: "https://may-o.vercel.app/cli?code=ABCD-EFGH".into(),
        });
        assert!(effects.is_empty());
        assert!(matches!(app.items.last(), Some(Item::Notice(text))
            if text.contains("ABCD-EFGH") && text.contains("/cli?code=")));
        // Mientras espera, otro `/login` no pide otro código.
        assert!(run_slash(&mut app, "/login").is_empty());

        // Sin modelo, al entrar se abre la lista.
        assert_eq!(
            app.on_ui(UiEvent::LoggedIn { email: "ana@example.com".into() }),
            vec![Effect::LoadModels]
        );
        assert_eq!(app.account.as_deref(), Some("ana@example.com"));
        assert!(!app.login_pending);
        assert!(run_slash(&mut app, "/login").is_empty(), "ya entró");
        assert!(matches!(app.items.last(), Some(Item::Notice(text)) if text.contains("/logout")));

        assert_eq!(run_slash(&mut app, "/logout"), vec![Effect::Logout]);
        app.on_ui(UiEvent::LoggedOut);
        assert_eq!(app.account, None);

        app.on_ui(UiEvent::Failed("No entraste: el código venció.".into()));
        assert!(matches!(app.items.last(), Some(Item::Error(text)) if text.contains("venció")));
    }

    #[test]
    fn el_raton_se_suelta_para_seleccionar_texto() {
        let mut app = app();
        assert!(!app.mouse, "por defecto la terminal selecciona texto");
        assert_eq!(run_slash(&mut app, "/mouse"), vec![Effect::SetMouse(true)]);
        assert!(app.mouse);
        assert_eq!(run_slash(&mut app, "/mouse"), vec![Effect::SetMouse(false)]);
        assert!(matches!(app.items.last(), Some(Item::Notice(text)) if text.contains("copia")));
    }

    #[test]
    fn elegir_modelo_de_la_lista_filtrando() {
        let mut app = app();
        assert_eq!(run_slash(&mut app, "/models"), vec![Effect::LoadModels]);
        assert_eq!(run_slash(&mut app, "/model"), vec![Effect::LoadModels]);
        app.on_ui(UiEvent::Models(vec![
            "anthropic:claude-sonnet-5-5".into(),
            "google:gemini-3-pro".into(),
            "openai:gpt-5".into(),
        ]));
        type_text(&mut app, "gem pro");
        let picker = app.picker.as_ref().expect("lista abierta");
        assert_eq!(picker.visible(), vec![1]);
        assert_eq!(
            app.on_terminal(key(KeyCode::Enter)),
            vec![
                Effect::Send(Command::SetModel { model: "google:gemini-3-pro".into() }),
                Effect::SaveModel("google:gemini-3-pro".into()),
            ]
        );
        assert_eq!(app.picker, None);

        // Nada coincide: Enter no hace nada.
        app.on_ui(UiEvent::Models(vec!["openai:gpt-5".into()]));
        type_text(&mut app, "zzz");
        assert!(app.on_terminal(key(KeyCode::Enter)).is_empty());
        app.on_terminal(key(KeyCode::Esc));

        app.on_ui(UiEvent::Models(Vec::new()));
        assert_eq!(app.picker, None);
        assert!(matches!(app.items.last(), Some(Item::Notice(text)) if text.contains("/login")));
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

    // ---- herramientas y permisos -------------------------------------------

    use mayo_protocol::{PermissionClass, RiskLevel};
    use serde_json::json;

    pub(crate) fn request(remember: Option<&str>) -> PermissionRequest {
        PermissionRequest {
            id: "p1".into(),
            call_id: "c1".into(),
            tool: "sh_run".into(),
            summary: "$ npm install".into(),
            subject: "npm install".into(),
            input: json!({ "command": "npm install" }),
            class: PermissionClass::Execute,
            risk: RiskLevel::Medium,
            remember: remember.map(str::to_owned),
            rules: vec!["base".into()],
            network: None,
        }
    }

    pub(crate) fn tool_call(app: &mut App, call_id: &str, summary: &str) {
        app.on_agent(AgentEvent::ToolCall {
            call_id: call_id.into(),
            name: "sh_run".into(),
            input: json!({}),
            summary: summary.into(),
        });
    }

    fn tool(app: &App, call_id: &str) -> ToolItem {
        app.items
            .iter()
            .find_map(|item| match item {
                Item::Tool(tool) if tool.call_id == call_id => Some(tool.clone()),
                _ => None,
            })
            .expect("la herramienta está en la conversación")
    }

    fn reply(reply: PermissionReply) -> Vec<Effect> {
        vec![Effect::Send(Command::PermissionReply { request_id: "p1".into(), reply })]
    }

    #[test]
    fn una_herramienta_pasa_por_sus_estados() {
        let mut app = app();
        app.on_agent(AgentEvent::State { state: AgentState::Reasoning, detail: None });
        app.on_agent(AgentEvent::ToolCallPending { call_id: "c1".into(), name: "sh_run".into() });
        assert_eq!(app.pending_tool.as_deref(), Some("sh_run"));
        tool_call(&mut app, "c1", "$ cargo test");
        assert_eq!(app.pending_tool, None);
        assert_eq!(tool(&app, "c1").state, ToolState::Pending);

        app.on_agent(AgentEvent::ToolStarted { call_id: "c1".into() });
        assert!(app.tool_running());
        app.on_agent(AgentEvent::ToolOutput { call_id: "c1".into(), text: "compilando\n".into() });
        app.on_agent(AgentEvent::ToolOutput { call_id: "c1".into(), text: "ok\n".into() });
        assert_eq!(tool(&app, "c1").output, "compilando\nok\n");

        app.on_agent(AgentEvent::ToolFinished {
            call_id: "c1".into(),
            status: ToolStatus::Error,
            summary: "código 101".into(),
            duration_ms: 2300,
        });
        let done = tool(&app, "c1");
        assert_eq!(done.state, ToolState::Done(ToolStatus::Error));
        assert_eq!((done.result.as_str(), done.duration_ms), ("código 101", 2300));
        assert!(!app.tool_running());

        // La salida en vivo no crece sin límite.
        app.on_agent(AgentEvent::ToolOutput { call_id: "c1".into(), text: "x".repeat(9000) });
        assert_eq!(tool(&app, "c1").output.chars().count(), LIVE_OUTPUT_CHARS);
    }

    #[test]
    fn el_permiso_se_responde_con_una_tecla_o_eligiendo() {
        let mut app = app();
        tool_call(&mut app, "c1", "$ npm install");
        app.on_agent(AgentEvent::PermissionRequested { request: request(Some("npm install *")) });
        assert_eq!(tool(&app, "c1").state, ToolState::AwaitingPermission);

        assert_eq!(app.on_terminal(key(KeyCode::Char('s'))), reply(PermissionReply::Once));
        assert_eq!(app.on_terminal(key(KeyCode::Char('y'))), reply(PermissionReply::Once));
        assert_eq!(app.on_terminal(key(KeyCode::Char('A'))), reply(PermissionReply::Session));
        assert_eq!(app.on_terminal(key(KeyCode::Char('n'))), reply(PermissionReply::Deny));
        assert_eq!(app.on_terminal(key(KeyCode::Enter)), reply(PermissionReply::Once));
        app.on_terminal(key(KeyCode::Down));
        app.on_terminal(key(KeyCode::Down));
        app.on_terminal(key(KeyCode::Down));
        assert_eq!(app.on_terminal(key(KeyCode::Enter)), reply(PermissionReply::Deny));
        app.on_terminal(key(KeyCode::Up));
        assert_eq!(app.on_terminal(key(KeyCode::Enter)), reply(PermissionReply::Session));

        // Otra tecla no aprueba nada ni escribe en el compositor.
        assert_eq!(app.on_terminal(key(KeyCode::Char('x'))), vec![]);
        assert!(app.composer.is_empty());
        assert_eq!(app.on_terminal(key(KeyCode::Esc)), vec![Effect::Send(Command::Cancel)]);
        assert_eq!(app.on_terminal(ctrl('c')), vec![Effect::Send(Command::Cancel)]);

        // El resto de la interfaz sigue viva: se puede subir a leer.
        app.viewport = 10;
        app.on_terminal(key(KeyCode::PageUp));
        assert_eq!(app.scroll_back, 8);
        app.on_terminal(ctrl('b'));
        assert!(app.sidebar);

        app.on_agent(AgentEvent::PermissionResolved { request_id: "p1".into() });
        assert_eq!(app.permission, None);
        assert_eq!(tool(&app, "c1").state, ToolState::Pending);
    }

    #[test]
    fn lo_que_no_se_puede_recordar_no_ofrece_la_sesion() {
        let mut app = app();
        app.on_agent(AgentEvent::PermissionRequested { request: request(None) });
        let prompt = app.permission.clone().expect("abierto");
        let keys: Vec<char> = prompt.choices().iter().map(|choice| choice.0).collect();
        assert_eq!(keys, vec!['s', 'n']);
        assert_eq!(app.on_terminal(key(KeyCode::Char('a'))), vec![]);

        // Al acabar el turno no queda un diálogo colgado.
        app.on_agent(AgentEvent::TurnFinished {
            turn_id: "t".into(),
            reason: FinishReason::Cancelled,
        });
        assert_eq!(app.permission, None);
    }

    #[test]
    fn las_continuaciones_se_pintan_seguidas() {
        let cut = Message::assistant(vec![Part::Text { text: "Primera mi".into() }]);
        let note =
            Message::notice(format!("{} Sigue donde quedó.", mayo_protocol::CONTINUATION_TAG));
        let rest = Message::assistant(vec![
            Part::Reasoning { text: "sigo".into(), signature: None },
            Part::Text { text: "tad y fin.".into() },
        ]);
        let joined =
            Item::Assistant { reasoning: "sigo".into(), text: "Primera mitad y fin.".into() };

        // En vivo: sin aviso entre medias.
        let mut app = app();
        for message in [Message::user("cuenta"), cut.clone(), note.clone(), rest.clone()] {
            app.on_agent(AgentEvent::MessageCompleted { message });
        }
        assert_eq!(app.items, vec![Item::User("cuenta".into()), joined.clone()]);

        // Al reabrir, igual.
        let mut app = super::tests::app();
        app.on_agent(AgentEvent::ThreadOpened {
            thread_id: "t".into(),
            title: None,
            messages: vec![Message::user("cuenta"), cut.clone(), note, rest],
        });
        assert_eq!(app.items, vec![Item::User("cuenta".into()), joined]);

        // Otras notas del motor sí se ven, y no pegan respuestas.
        let mut app = super::tests::app();
        for message in [cut.clone(), Message::notice("[Comprobación] mira"), cut] {
            app.on_agent(AgentEvent::MessageCompleted { message });
        }
        assert_eq!(app.items.len(), 3);
    }

    #[test]
    fn una_respuesta_cortada_ofrece_resume() {
        let mut app = app();
        app.on_agent(AgentEvent::TurnFinished {
            turn_id: "t".into(),
            reason: FinishReason::Truncated,
        });
        assert!(matches!(
            app.items.last(),
            Some(Item::Notice(text)) if text.contains("tope de tokens") && text.contains("/resume")
        ));
    }

    fn run_slash(app: &mut App, text: &str) -> Vec<Effect> {
        type_text(app, text);
        app.on_terminal(key(KeyCode::Enter))
    }

    #[test]
    fn los_avisos_del_motor_se_muestran_aparte_de_lo_que_escribe_la_persona() {
        let mut app = app();
        assert_eq!(run_slash(&mut app, "/resume"), vec![Effect::Send(Command::Resume)]);
        assert_eq!(run_slash(&mut app, "/compact"), vec![Effect::Send(Command::Compact)]);

        app.on_agent(AgentEvent::Context { used_tokens: 150_000, window_tokens: 200_000 });
        assert_eq!(app.context, Some((150_000, 200_000)));
        app.on_agent(AgentEvent::Compacted {
            before_tokens: 150_000,
            after_tokens: 40_000,
            pruned_results: 3,
            summarized_messages: 12,
        });
        app.on_agent(AgentEvent::Resumable { detail: "El último turno se cortó.".into() });
        app.on_agent(AgentEvent::MessageCompleted {
            message: Message::notice("[Comprobación antes de terminar] Cambiaste a.rs.\nMás."),
        });
        let notices: Vec<&str> = app
            .items
            .iter()
            .filter_map(|item| match item {
                Item::Notice(text) => Some(text.as_str()),
                _ => None,
            })
            .collect();
        assert_eq!(notices.len(), 3);
        assert!(
            notices[0].contains("12 mensajes viejos resumidos, 3 resultados viejos recortados")
        );
        assert!(notices[0].contains("150000 → 40000"));
        assert!(notices[1].ends_with("Escribe `/resume` para continuarlo."));
        assert_eq!(notices[2], "[Comprobación antes de terminar] Cambiaste a.rs.");
        assert!(!app.items.iter().any(|item| matches!(item, Item::User(_))));

        // Los topes no añaden nada: el motor ya lo explicó con un error.
        let before = app.items.len();
        for reason in [FinishReason::ToolLimit, FinishReason::TimeLimit, FinishReason::Stalled] {
            app.on_agent(AgentEvent::TurnFinished { turn_id: "t".into(), reason });
        }
        assert_eq!(app.items.len(), before);
    }

    #[test]
    fn cambia_de_modo_con_un_comando() {
        let mut app = app();
        type_text(&mut app, "/mode auto");
        assert_eq!(
            app.on_terminal(key(KeyCode::Enter)),
            vec![Effect::Send(Command::SetMode { mode: PermissionMode::Auto })]
        );
        app.on_agent(AgentEvent::ModeChanged { mode: PermissionMode::Auto });
        assert_eq!(app.mode, PermissionMode::Auto);
        type_text(&mut app, "/mode");
        app.on_terminal(key(KeyCode::Enter));
        assert!(
            matches!(app.items.last(), Some(Item::Notice(text)) if text.starts_with("Modo: auto"))
        );
    }

    #[test]
    fn al_reabrir_una_conversacion_cada_herramienta_lleva_su_resultado() {
        let call = |id: &str, name: &str, input| Part::ToolCall {
            id: id.into(),
            name: name.into(),
            input,
            signature: None,
        };
        let result = |id: &str, output: &str, is_error| Part::ToolResult {
            call_id: id.into(),
            name: "x".into(),
            output: json!(output),
            is_error,
            external: None,
            sensitive: None,
        };
        let mut app = app();
        app.on_agent(AgentEvent::ThreadOpened {
            thread_id: "t".into(),
            title: None,
            messages: vec![
                Message::user("arregla el test"),
                Message::assistant(vec![
                    Part::Text { text: "Miro el archivo.".into() },
                    call("a", "fs_read", json!({ "path": "src/lib.rs" })),
                    call("b", "sh_run", json!({ "command": "cargo test\n# todo" })),
                    call("c", "fs_grep", json!({ "pattern": "fn main", "path": "src" })),
                ]),
                Message::tool_results(vec![
                    result("a", "     1\tfn x() {}", false),
                    result("b", "error[E0308]\nmás", true),
                ]),
            ],
        });
        let labels: Vec<(String, ToolState, String)> = app
            .items
            .iter()
            .filter_map(|item| match item {
                Item::Tool(tool) => Some((tool.label.clone(), tool.state, tool.result.clone())),
                _ => None,
            })
            .collect();
        assert_eq!(
            labels,
            vec![
                ("fs_read src/lib.rs".into(), ToolState::Done(ToolStatus::Ok), String::new()),
                ("$ cargo test".into(), ToolState::Done(ToolStatus::Error), "error[E0308]".into()),
                (
                    "fs_grep «fn main» en src".into(),
                    ToolState::Done(ToolStatus::Cancelled),
                    String::new()
                ),
            ]
        );
        assert_eq!(app.items.len(), 5, "pregunta, texto y tres herramientas");
    }

    // ---- seguridad (`docs/SEGURIDAD.md` §1.4) -----------------------------------

    pub(crate) fn security(tainted: bool, exposed: bool) -> SecuritySummary {
        let source = |source: &str, tool: &str, seq| mayo_protocol::SecuritySource {
            source: source.into(),
            tool: tool.into(),
            seq,
            at: 0,
        };
        SecuritySummary {
            tainted,
            tainted_source: tainted.then(|| "https://malo.example/a".to_owned()),
            external: if tainted {
                vec![
                    source("https://malo.example/a", "web_fetch", 3),
                    source("https://malo.example/a", "web_fetch", 5),
                    source("https://otro.example/b", "web_fetch", 7),
                ]
            } else {
                Vec::new()
            },
            exposed,
            exposed_source: exposed.then(|| ".env".to_owned()),
            sensitive: if exposed { vec![source(".env", "fs_read", 4)] } else { Vec::new() },
            visited_hosts: 2,
            egress: 3,
            exposed_egress: 1,
            last_seq: 9,
        }
    }

    #[test]
    fn los_avisos_de_seguridad_encienden_los_indicadores() {
        let mut app = app();
        app.on_agent(AgentEvent::Tainted { source: "https://malo.example/a".into() });
        assert!(app.security.tainted && !app.security.exposed);
        assert!(matches!(app.items.last(), Some(Item::Notice(text)) if text.contains("/confiar")));
        app.on_agent(AgentEvent::Exposed { source: ".env".into() });
        assert!(app.security.exposed);
        assert!(
            matches!(app.items.last(), Some(Item::Notice(text)) if text.contains("/exposicion"))
        );
        // El estado completo del motor manda.
        app.on_agent(AgentEvent::SecurityState { state: security(false, true) });
        assert_eq!(app.security, security(false, true));
    }

    #[test]
    fn confiar_pide_confirmar_y_por_defecto_no_cambia_nada() {
        let mut app = app();
        assert!(run_slash(&mut app, "/confiar").is_empty());
        assert!(
            matches!(app.items.last(), Some(Item::Notice(text)) if text.contains("No hay contenido externo"))
        );
        assert_eq!(app.security_prompt, None);

        app.on_agent(AgentEvent::SecurityState { state: security(true, true) });
        app.on_agent(AgentEvent::State { state: AgentState::Reasoning, detail: None });
        assert!(run_slash(&mut app, "/confiar").is_empty());
        assert_eq!(app.security_prompt, None, "no con un turno en curso");
        app.on_agent(AgentEvent::State { state: AgentState::Idle, detail: None });

        assert!(run_slash(&mut app, "/confiar").is_empty());
        let prompt = app.security_prompt.clone().expect("abierto");
        assert_eq!(prompt.dialog, SecurityDialog::Trust);
        assert_eq!(prompt.selected, 0, "«No» por defecto");
        let lines = prompt.lines().join("\n");
        assert!(lines.contains("3 resultados externos"), "{lines}");
        assert!(lines.contains("https://malo.example/a, https://otro.example/b"), "{lines}");
        assert!(lines.contains("/exposicion"), "avisa que exposed no cambia");
        // Enter sobre «No»: nada.
        assert!(app.on_terminal(key(KeyCode::Enter)).is_empty());
        assert_eq!(app.security_prompt, None);

        // Esc tampoco cambia nada; una tecla cualquiera no aprueba.
        run_slash(&mut app, "/confiar");
        assert!(app.on_terminal(key(KeyCode::Char('x'))).is_empty());
        assert!(app.security_prompt.is_some());
        assert!(app.on_terminal(key(KeyCode::Esc)).is_empty());
        assert_eq!(app.security_prompt, None);

        run_slash(&mut app, "/confiar");
        assert_eq!(
            app.on_terminal(key(KeyCode::Char('s'))),
            vec![Effect::Send(Command::Trust { upto_seq: 9 })]
        );
    }

    #[test]
    fn restablecer_la_exposicion_pide_una_segunda_confirmacion() {
        let mut app = app();
        assert!(run_slash(&mut app, "/exposicion").is_empty());
        assert_eq!(app.security_prompt, None, "nada que revisar");
        app.on_agent(AgentEvent::SecurityState { state: security(true, true) });

        run_slash(&mut app, "/exposicion");
        let prompt = app.security_prompt.clone().expect("abierto");
        assert_eq!(prompt.dialog, SecurityDialog::Exposure);
        assert!(prompt.lines().join("\n").contains(".env (fs_read)"));
        // «Restablecer» no manda nada todavía: pide confirmar.
        assert!(app.on_terminal(key(KeyCode::Char('r'))).is_empty());
        let confirm = app.security_prompt.clone().expect("sigue abierto");
        assert_eq!(confirm.dialog, SecurityDialog::ConfirmReset);
        assert_eq!(confirm.selected, 0, "otra vez «No» por defecto");
        assert!(app.on_terminal(key(KeyCode::Enter)).is_empty());
        assert_eq!(app.security_prompt, None);

        run_slash(&mut app, "/exposición");
        app.on_terminal(key(KeyCode::Down));
        assert!(app.on_terminal(key(KeyCode::Enter)).is_empty());
        assert_eq!(
            app.on_terminal(key(KeyCode::Char('s'))),
            vec![Effect::Send(Command::ReviewExposure {
                upto_seq: 9,
                reset: true,
                confirmed: true
            })]
        );
        // Abrir otra conversación cierra el diálogo.
        run_slash(&mut app, "/exposicion");
        app.on_agent(AgentEvent::ThreadOpened {
            thread_id: "t".into(),
            title: None,
            messages: vec![],
        });
        assert_eq!(app.security_prompt, None);
    }
}
