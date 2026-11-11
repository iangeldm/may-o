use std::collections::VecDeque;
use std::sync::Arc;
use std::time::{Duration, Instant};

use futures_util::StreamExt;
use mayo_permissions::gate::{GateContext, Mode, decide};
use mayo_permissions::rules::{PermissionRule, RuleAction, evaluate, is_hidden};
use mayo_protocol::{
    AgentEvent, AgentState, Command, FinishReason, Message, ModelEvent, PermissionMode,
    PermissionReply, PermissionRequest, StopReason, ThreadSummary, ToolStatus, Usage,
};
use mayo_providers::{ModelRequest, ProviderError, Resolved, SharedProvider};
use mayo_store::{Store, StoreError};
use mayo_tools::{Plan, Registry, ToolContext, ToolError, ToolIo};
use tokio::sync::mpsc;
use tokio::task::JoinHandle;
use tokio_util::sync::CancellationToken;

use crate::collect::Collector;
use crate::prompt::{Environment, system_prompt};
use crate::retry::RetryPolicy;
use crate::tools::{Call, CallIds, Outcome, RepeatGuard, calls_of};

/// Pasos (llamadas al modelo) que un turno puede encadenar si no se dice otra cosa.
pub const DEFAULT_MAX_STEPS: u32 = 50;
/// Lo que se espera a que una herramienta suelte tras cancelar.
const CANCEL_GRACE: Duration = Duration::from_secs(10);

/// De "proveedor:modelo" a un proveedor listo. La cara decide de dónde salen
/// las claves; el motor solo pide el modelo.
pub trait ModelResolver: Send + Sync + 'static {
    fn resolve(&self, model: &str) -> Result<Resolved, ProviderError>;
}

impl<F> ModelResolver for F
where
    F: Fn(&str) -> Result<Resolved, ProviderError> + Send + Sync + 'static,
{
    fn resolve(&self, model: &str) -> Result<Resolved, ProviderError> {
        self(model)
    }
}

#[derive(Debug, Clone)]
pub struct EngineOptions {
    /// La carpeta de trabajo: las conversaciones se agrupan por ella.
    pub project_dir: String,
    pub model: Option<String>,
    pub max_output_tokens: Option<u32>,
    /// Abrir la última conversación de la carpeta (`mayo -c`).
    pub continue_last: bool,
    pub retry: RetryPolicy,
    /// Las herramientas que el modelo puede pedir (vacío: solo conversa).
    pub tools: Registry,
    /// Dónde trabajan las herramientas.
    pub tool_context: ToolContext,
    /// Las reglas de permisos de la persona (gana la última que coincide).
    pub rules: Vec<PermissionRule>,
    pub mode: PermissionMode,
    /// ¿Hay una persona que pueda aprobar? Sin ella, lo que preguntaría se niega.
    pub interactive: bool,
    /// Tope de pasos por turno: corta un agente que no termina.
    pub max_steps: u32,
}

impl EngineOptions {
    /// Lo habitual para una carpeta: herramientas de serie, modo manual y
    /// una persona delante.
    pub fn new(project_dir: impl Into<String>) -> Self {
        let project_dir = project_dir.into();
        Self {
            tool_context: ToolContext::detect(project_dir.clone()),
            project_dir,
            model: None,
            max_output_tokens: None,
            continue_last: false,
            retry: RetryPolicy::default(),
            tools: Registry::builtin(),
            rules: Vec::new(),
            mode: PermissionMode::Manual,
            interactive: true,
            max_steps: DEFAULT_MAX_STEPS,
        }
    }
}

/// Los dos extremos con los que una cara habla con el motor.
#[derive(Debug)]
pub struct EngineHandle {
    pub commands: mpsc::Sender<Command>,
    pub events: mpsc::Receiver<AgentEvent>,
    /// Termina cuando llega `Shutdown` o se sueltan las órdenes.
    pub task: JoinHandle<()>,
}

/// Arranca una sesión del motor en su propia tarea.
pub fn spawn(
    store: Arc<Store>,
    resolver: Arc<dyn ModelResolver>,
    options: EngineOptions,
) -> EngineHandle {
    let (command_tx, command_rx) = mpsc::channel(64);
    // Acotado: si la cara se atrasa, el motor espera en vez de acumular.
    let (event_tx, event_rx) = mpsc::channel(1024);
    let engine = Engine {
        environment: Environment::detect(options.project_dir.clone()),
        model: options.model.clone(),
        mode: options.mode,
        store,
        resolver,
        options,
        commands: command_rx,
        events: event_tx,
        thread: None,
        history: Vec::new(),
        total: Usage::default(),
        queue: VecDeque::new(),
        call_ids: CallIds::default(),
        session_rules: Vec::new(),
    };
    EngineHandle { commands: command_tx, events: event_rx, task: tokio::spawn(engine.run()) }
}

struct Engine {
    store: Arc<Store>,
    resolver: Arc<dyn ModelResolver>,
    options: EngineOptions,
    environment: Environment,
    commands: mpsc::Receiver<Command>,
    events: mpsc::Sender<AgentEvent>,
    thread: Option<String>,
    history: Vec<Message>,
    model: Option<String>,
    total: Usage,
    /// Mensajes que llegaron mientras corría un turno.
    queue: VecDeque<String>,
    mode: PermissionMode,
    call_ids: CallIds,
    /// Lo que la persona aprobó «para esta sesión».
    session_rules: Vec<PermissionRule>,
}

/// Qué interrumpe un turno.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum Interrupt {
    Cancel,
    Shutdown,
}

/// Lo que salió de pedir permiso.
enum Permission {
    Granted,
    /// Con el motivo, para el modelo.
    Refused(String),
    Interrupted(Interrupt),
}

/// Cómo acabó una llamada al modelo.
enum Attempt {
    Done(Collector),
    Interrupted(Interrupt, Collector),
    Failed(ProviderError, Collector),
}

impl Engine {
    async fn run(mut self) {
        self.start().await;
        loop {
            let text = match self.queue.pop_front() {
                Some(text) => text,
                None => match self.commands.recv().await {
                    None | Some(Command::Shutdown) => break,
                    Some(Command::Submit { text }) => text,
                    Some(command) => {
                        self.idle_command(command).await;
                        continue;
                    }
                },
            };
            if self.turn(text).await == Some(Interrupt::Shutdown) {
                break;
            }
        }
        // Lo que quedó en segundo plano no sobrevive a la sesión.
        self.options.tool_context.processes.shutdown().await;
    }

    async fn emit(&self, event: AgentEvent) {
        // Si la cara ya no escucha, el motor termina al cerrarse las órdenes.
        let _ = self.events.send(event).await;
    }

    async fn state(&self, state: AgentState) {
        self.emit(AgentEvent::State { state, detail: None }).await;
    }

    async fn error(&self, message: impl std::fmt::Display) {
        self.emit(AgentEvent::Error { message: message.to_string() }).await;
    }

    async fn start(&mut self) {
        if let Some(model) = self.model.clone() {
            self.emit(AgentEvent::ModelChanged { model }).await;
        }
        self.emit(AgentEvent::ModeChanged { mode: self.mode }).await;
        if self.options.continue_last {
            match self.store.last_thread(&self.options.project_dir) {
                Ok(Some(thread)) => self.open_thread(&thread.id).await,
                Ok(None) => {}
                Err(error) => self.error(error).await,
            }
        }
    }

    async fn open_thread(&mut self, thread_id: &str) {
        let loaded = (|| -> Result<_, StoreError> {
            let thread = self
                .store
                .thread(thread_id)?
                .ok_or_else(|| StoreError::NoThread(thread_id.to_owned()))?;
            Ok((thread, self.store.messages(thread_id)?, self.store.total_usage(thread_id)?))
        })();
        match loaded {
            Ok((thread, messages, total)) => {
                self.thread = Some(thread.id.clone());
                self.history.clone_from(&messages);
                self.call_ids = CallIds::from_history(&self.history);
                self.total = total;
                if self.model.is_none()
                    && let Some(model) = thread.model
                {
                    self.model = Some(model.clone());
                    self.emit(AgentEvent::ModelChanged { model }).await;
                }
                self.emit(AgentEvent::ThreadOpened {
                    thread_id: thread.id,
                    title: thread.title,
                    messages,
                })
                .await;
                self.emit(AgentEvent::Usage { last: Usage::default(), total: self.total }).await;
            }
            Err(error) => self.error(error).await,
        }
    }

    /// Órdenes que no son un mensaje, con el motor en reposo.
    async fn idle_command(&mut self, command: Command) {
        match command {
            Command::NewThread => {
                self.thread = None;
                self.history.clear();
                self.call_ids = CallIds::default();
                self.total = Usage::default();
                self.emit(AgentEvent::ThreadOpened {
                    thread_id: String::new(),
                    title: None,
                    messages: Vec::new(),
                })
                .await;
            }
            Command::OpenThread { thread_id } => self.open_thread(&thread_id).await,
            other => {
                self.shared_command(other).await;
            }
        }
    }

    /// Órdenes que valen igual en reposo que en pleno turno.
    async fn shared_command(&mut self, command: Command) -> Option<Interrupt> {
        match command {
            Command::Submit { text } => self.queue.push_back(text),
            Command::Cancel => return Some(Interrupt::Cancel),
            Command::Shutdown => return Some(Interrupt::Shutdown),
            Command::SetModel { model } => {
                self.model = Some(model.clone());
                if let Some(thread) = &self.thread
                    && let Err(error) = self.store.set_model(thread, &model)
                {
                    tracing::warn!(%error, "no pude guardar el modelo de la conversación");
                }
                self.emit(AgentEvent::ModelChanged { model }).await;
            }
            Command::ListThreads => {
                match self.store.list_threads(Some(&self.options.project_dir), 50) {
                    Ok(rows) => {
                        let threads = rows
                            .into_iter()
                            .map(|row| ThreadSummary {
                                id: row.id,
                                title: row.title,
                                updated_at: row.updated_at,
                            })
                            .collect();
                        self.emit(AgentEvent::Threads { threads }).await;
                    }
                    Err(error) => self.error(error).await,
                }
            }
            Command::SetMode { mode } => {
                self.mode = mode;
                self.emit(AgentEvent::ModeChanged { mode }).await;
            }
            // Una respuesta a una petición que ya no espera: se ignora.
            Command::PermissionReply { .. } => {}
            Command::NewThread | Command::OpenThread { .. } => {
                self.error("Termina o detén el turno antes de cambiar de conversación.").await;
            }
        }
        None
    }

    /// Un turno completo. Devuelve qué lo interrumpió, si algo.
    async fn turn(&mut self, text: String) -> Option<Interrupt> {
        let turn_id = uuid::Uuid::now_v7().simple().to_string();
        self.emit(AgentEvent::TurnStarted { turn_id: turn_id.clone() }).await;
        self.state(AgentState::Discovering).await;

        let (reason, interrupt) = match self.run_turn(text).await {
            Ok(done) => done,
            Err(message) => {
                self.error(message).await;
                (FinishReason::Failed, None)
            }
        };
        self.emit(AgentEvent::TurnFinished { turn_id, reason }).await;
        self.state(AgentState::Idle).await;
        interrupt
    }

    async fn run_turn(
        &mut self,
        text: String,
    ) -> Result<(FinishReason, Option<Interrupt>), String> {
        let thread = self.ensure_thread(&text).map_err(|error| error.to_string())?;
        let user = Message::user(text);
        self.store.append_message(&thread, &user, None).map_err(|error| error.to_string())?;
        self.history.push(user);

        let Some(model) = self.model.clone() else {
            return Err("No hay modelo elegido. Usa `/model proveedor:modelo` en la \
                        conversación o arranca con `mayo -m proveedor:modelo` \
                        (por ejemplo `anthropic:claude-sonnet-5-5`)."
                .to_owned());
        };
        let resolved = self.resolver.resolve(&model).map_err(|error| error.to_string())?;
        let system = system_prompt(&self.environment, !self.options.tools.is_empty());
        let mut guard = RepeatGuard::default();

        for step in 1..=self.options.max_steps.max(1) {
            self.emit(AgentEvent::StepStarted { step }).await;
            let request = ModelRequest {
                model: resolved.model.clone(),
                system: Some(system.clone()),
                messages: self.history.clone(),
                tools: self.tool_specs(),
                max_output_tokens: self.options.max_output_tokens,
            };
            match self.call_model(&resolved.provider, request).await {
                Attempt::Done(collector) => {
                    let truncated = collector.stop == Some(StopReason::MaxTokens);
                    let calls = self.keep(&thread, collector).await?;
                    if calls.is_empty() {
                        let reason = if truncated {
                            FinishReason::Truncated
                        } else {
                            FinishReason::Completed
                        };
                        return Ok((reason, None));
                    }
                    let interrupt = self.run_tools(&thread, &calls, &mut guard).await?;
                    if interrupt.is_some() {
                        return Ok((FinishReason::Cancelled, interrupt));
                    }
                }
                Attempt::Interrupted(interrupt, collector) => {
                    // Lo ya escrito se guarda: la persona lo vio.
                    let calls = self.keep(&thread, collector).await?;
                    self.close_calls(&thread, &calls).await?;
                    return Ok((FinishReason::Cancelled, Some(interrupt)));
                }
                Attempt::Failed(error, collector) => {
                    let calls = self.keep(&thread, collector).await?;
                    self.close_calls(&thread, &calls).await?;
                    return Err(error.to_string());
                }
            }
        }
        self.error(format!(
            "Llegué al tope de {} pasos de este turno y paré. Escribe «sigue» para continuar \
             (el tope se cambia con `max_steps` en config.toml).",
            self.options.max_steps.max(1)
        ))
        .await;
        Ok((FinishReason::StepLimit, None))
    }

    /// Lo que el modelo puede pedir: sin lo que una regla esconde del todo.
    fn tool_specs(&self) -> Vec<mayo_protocol::ToolSpec> {
        let rules = self.all_rules();
        self.options.tools.specs(|name| is_hidden(name, &rules))
    }

    /// Las reglas de la persona y, después (ganan), las de la sesión.
    fn all_rules(&self) -> Vec<PermissionRule> {
        self.options.rules.iter().chain(&self.session_rules).cloned().collect()
    }

    /// Una llamada al modelo con sus reintentos.
    async fn call_model(&mut self, provider: &SharedProvider, request: ModelRequest) -> Attempt {
        let mut attempt = 1;
        loop {
            self.state(AgentState::Reasoning).await;
            match self.attempt(provider, request.clone()).await {
                Attempt::Failed(error, collector) if !collector.has_output() => {
                    let Some(wait) = self.options.retry.wait(attempt, &error) else {
                        return Attempt::Failed(error, collector);
                    };
                    tracing::warn!(%error, attempt, "fallo pasajero del proveedor, reintento");
                    self.emit(AgentEvent::Retry {
                        attempt,
                        wait_ms: u64::try_from(wait.as_millis()).unwrap_or(u64::MAX),
                        detail: error.to_string(),
                    })
                    .await;
                    self.state(AgentState::Retrying).await;
                    if let Some(interrupt) = self.wait(wait).await {
                        return Attempt::Interrupted(interrupt, collector);
                    }
                    attempt += 1;
                }
                other => return other,
            }
        }
    }

    // ---- herramientas -----------------------------------------------------

    /// Corre, en orden, las llamadas de un paso y guarda sus resultados.
    /// Toda llamada recibe respuesta (aunque sea «cancelado»): los
    /// proveedores rechazan una llamada sin su resultado.
    async fn run_tools(
        &mut self,
        thread: &str,
        calls: &[Call],
        guard: &mut RepeatGuard,
    ) -> Result<Option<Interrupt>, String> {
        for call in calls {
            let summary = self.preview(call);
            self.emit(AgentEvent::ToolCall {
                call_id: call.id.clone(),
                name: call.name.clone(),
                input: call.input.clone(),
                summary,
            })
            .await;
        }
        let mut results = Vec::with_capacity(calls.len());
        let mut interrupt = None;
        for call in calls {
            let started = Instant::now();
            let outcome = if interrupt.is_some() {
                Outcome::cancelled()
            } else {
                let (outcome, stop) = self.run_tool(call, guard).await;
                interrupt = stop;
                outcome
            };
            self.emit(AgentEvent::ToolFinished {
                call_id: call.id.clone(),
                status: outcome.status,
                summary: outcome.summary.clone(),
                duration_ms: u64::try_from(started.elapsed().as_millis()).unwrap_or(u64::MAX),
            })
            .await;
            results.push(outcome.into_part(call));
        }
        self.keep_results(thread, results).await?;
        Ok(interrupt)
    }

    /// Responde «cancelado» a las llamadas de un mensaje que no llegó a correrlas.
    async fn close_calls(&mut self, thread: &str, calls: &[Call]) -> Result<(), String> {
        if calls.is_empty() {
            return Ok(());
        }
        let results = calls.iter().map(|call| Outcome::cancelled().into_part(call)).collect();
        self.keep_results(thread, results).await
    }

    async fn keep_results(
        &mut self,
        thread: &str,
        results: Vec<mayo_protocol::Part>,
    ) -> Result<(), String> {
        let message = Message::tool_results(results);
        self.store.append_message(thread, &message, None).map_err(|error| error.to_string())?;
        self.history.push(message.clone());
        self.emit(AgentEvent::MessageCompleted { message }).await;
        Ok(())
    }

    /// Qué va a hacer una llamada, en una línea (antes de decidir nada).
    fn preview(&self, call: &Call) -> String {
        self.options
            .tools
            .get(&call.name)
            .and_then(|tool| tool.plan(&call.input, &self.options.tool_context).ok())
            .map_or_else(|| call.name.clone(), |plan| plan.summary)
    }

    /// Una llamada: plan → permiso → ejecución.
    async fn run_tool(
        &mut self,
        call: &Call,
        guard: &mut RepeatGuard,
    ) -> (Outcome, Option<Interrupt>) {
        if guard.is_stuck(call) {
            return (
                Outcome::error(
                    "Ya hiciste esta misma llamada varias veces seguidas con la misma entrada. \
                     No la repitas: cambia de enfoque o dile a la persona qué te bloquea.",
                ),
                None,
            );
        }
        let Some(tool) = self.options.tools.get(&call.name).cloned() else {
            return (
                Outcome::error(format!(
                    "No existe la herramienta `{}`. Las que hay: {}.",
                    call.name,
                    self.options.tools.names().join(", ")
                )),
                None,
            );
        };
        let context = self.options.tool_context.clone();
        let plan = match tool.plan(&call.input, &context) {
            Ok(plan) => plan,
            Err(error) => return (Outcome::error(error.to_string()), None),
        };

        match self.authorize(call, &plan).await {
            Permission::Granted => {}
            Permission::Refused(reason) => return (Outcome::denied(reason), None),
            Permission::Interrupted(interrupt) => {
                return (Outcome::cancelled(), Some(interrupt));
            }
        }

        self.emit(AgentEvent::State {
            state: AgentState::Executing,
            detail: Some(plan.summary.clone()),
        })
        .await;
        self.emit(AgentEvent::ToolStarted { call_id: call.id.clone() }).await;

        let cancel = CancellationToken::new();
        let (output_tx, mut output_rx) = mpsc::channel::<String>(64);
        let io = ToolIo { cancel: cancel.clone(), output: Some(output_tx) };
        let running = tool.run(call.input.clone(), &context, io);
        tokio::pin!(running);
        let mut interrupt = None;
        let mut live_open = true;
        let grace = tokio::time::sleep(Duration::MAX);
        tokio::pin!(grace);
        let result = loop {
            tokio::select! {
                result = &mut running => break result,
                text = output_rx.recv(), if live_open => match text {
                    Some(text) => {
                        self.emit(AgentEvent::ToolOutput { call_id: call.id.clone(), text }).await;
                    }
                    None => live_open = false,
                },
                command = self.commands.recv(), if interrupt.is_none() => {
                    if let Some(stop) = self.busy_command(command).await {
                        interrupt = Some(stop);
                        cancel.cancel();
                        grace.as_mut().reset(tokio::time::Instant::now() + CANCEL_GRACE);
                    }
                }
                // Una herramienta que no suelta tras cancelar se abandona.
                () = &mut grace => break Err(ToolError::Cancelled),
            }
        };
        while let Ok(text) = output_rx.try_recv() {
            self.emit(AgentEvent::ToolOutput { call_id: call.id.clone(), text }).await;
        }

        let outcome = match result {
            Ok(output) => Outcome {
                content: output.content,
                status: if output.is_error { ToolStatus::Error } else { ToolStatus::Ok },
                summary: output.summary,
            },
            Err(ToolError::Cancelled) => Outcome::cancelled(),
            Err(error) => Outcome::error(error.to_string()),
        };
        (outcome, interrupt)
    }

    /// ¿Se puede? Decide con las reglas y, si hace falta, pregunta.
    async fn authorize(&mut self, call: &Call, plan: &Plan) -> Permission {
        let rules = self.all_rules();
        let decision = match &plan.action {
            Some(action) => {
                let context = GateContext {
                    rules: &rules,
                    mode: match self.mode {
                        PermissionMode::Manual => Mode::Manual,
                        PermissionMode::Auto => Mode::Auto,
                    },
                    interactive: self.options.interactive,
                    // Aún no entra contenido de afuera (web, MCP) en un turno.
                    tainted: false,
                };
                decide(&call.name, action, &plan.subject, &context)
            }
            // Sin acción no hay nada que proteger, pero una regla puede negarla.
            None => match evaluate(&call.name, &plan.subject, &rules) {
                Some(RuleAction::Deny) => {
                    return Permission::Refused(
                        "Una regla de permisos de la persona lo prohíbe.".into(),
                    );
                }
                _ => return Permission::Granted,
            },
        };
        match decision.action {
            RuleAction::Allow => return Permission::Granted,
            RuleAction::Deny => {
                return Permission::Refused(
                    decision.reason.unwrap_or_else(|| "No está permitido.".into()),
                );
            }
            RuleAction::Ask => {}
        }

        let request = PermissionRequest {
            id: uuid::Uuid::now_v7().simple().to_string(),
            call_id: call.id.clone(),
            tool: call.name.clone(),
            summary: plan.summary.clone(),
            subject: plan.subject.clone(),
            input: call.input.clone(),
            class: plan.class(),
            risk: plan.risk(),
            remember: plan.can_remember().then(|| plan.remember[0].clone()),
        };
        let request_id = request.id.clone();
        self.emit(AgentEvent::PermissionRequested { request }).await;
        self.emit(AgentEvent::State {
            state: AgentState::AwaitingPermission,
            detail: Some(plan.summary.clone()),
        })
        .await;
        let answer = loop {
            match self.commands.recv().await {
                Some(Command::PermissionReply { request_id: id, reply }) if id == request_id => {
                    break Ok(reply);
                }
                command => {
                    if let Some(interrupt) = self.busy_command(command).await {
                        break Err(interrupt);
                    }
                }
            }
        };
        self.emit(AgentEvent::PermissionResolved { request_id }).await;
        match answer {
            Err(interrupt) => Permission::Interrupted(interrupt),
            Ok(PermissionReply::Deny) => Permission::Refused(
                "La persona no dio permiso. No intentes lo mismo por otro camino: sigue con \
                 lo que no lo necesite o pregúntale cómo quiere hacerlo."
                    .into(),
            ),
            Ok(PermissionReply::Once) => Permission::Granted,
            Ok(PermissionReply::Session) => {
                if plan.can_remember() {
                    for pattern in &plan.remember {
                        self.session_rules.push(PermissionRule::new(
                            &call.name,
                            pattern,
                            RuleAction::Allow,
                        ));
                    }
                }
                Permission::Granted
            }
        }
    }

    /// Una llamada al modelo, atendiendo las órdenes que lleguen mientras.
    async fn attempt(&mut self, provider: &SharedProvider, request: ModelRequest) -> Attempt {
        let mut collector = Collector::default();
        let opening = provider.stream(request);
        tokio::pin!(opening);
        let mut stream = loop {
            tokio::select! {
                opened = &mut opening => match opened {
                    Ok(stream) => break stream,
                    Err(error) => return Attempt::Failed(error, collector),
                },
                command = self.commands.recv() => {
                    if let Some(interrupt) = self.busy_command(command).await {
                        return Attempt::Interrupted(interrupt, collector);
                    }
                }
            }
        };
        loop {
            tokio::select! {
                item = stream.next() => match item {
                    Some(Ok(event)) => {
                        match &event {
                            ModelEvent::TextDelta { text } => {
                                self.emit(AgentEvent::TextDelta { text: text.clone() }).await;
                            }
                            ModelEvent::ReasoningDelta { text } => {
                                self.emit(AgentEvent::ReasoningDelta { text: text.clone() }).await;
                            }
                            ModelEvent::ToolCallStart { id, name } => {
                                self.emit(AgentEvent::ToolCallPending {
                                    call_id: id.clone(),
                                    name: name.clone(),
                                })
                                .await;
                            }
                            _ => {}
                        }
                        collector.push(&event);
                        if collector.stop.is_some() {
                            return Attempt::Done(collector);
                        }
                    }
                    Some(Err(error)) => return Attempt::Failed(error, collector),
                    None => {
                        let error = ProviderError::Network("la respuesta se cortó a medias".into());
                        return Attempt::Failed(error, collector);
                    }
                },
                command = self.commands.recv() => {
                    if let Some(interrupt) = self.busy_command(command).await {
                        return Attempt::Interrupted(interrupt, collector);
                    }
                }
            }
        }
    }

    /// Espera antes de reintentar; una orden puede cortarla.
    async fn wait(&mut self, duration: Duration) -> Option<Interrupt> {
        let sleep = tokio::time::sleep(duration);
        tokio::pin!(sleep);
        loop {
            tokio::select! {
                () = &mut sleep => return None,
                command = self.commands.recv() => {
                    if let Some(interrupt) = self.busy_command(command).await {
                        return Some(interrupt);
                    }
                }
            }
        }
    }

    async fn busy_command(&mut self, command: Option<Command>) -> Option<Interrupt> {
        match command {
            // La cara se fue: no tiene sentido seguir gastando.
            None => Some(Interrupt::Shutdown),
            Some(command) => self.shared_command(command).await,
        }
    }

    /// Guarda la respuesta (aunque sea parcial), la anuncia y devuelve las
    /// herramientas que pide.
    async fn keep(&mut self, thread: &str, collector: Collector) -> Result<Vec<Call>, String> {
        if !collector.has_output() {
            return Ok(Vec::new());
        }
        let usage = collector.usage;
        let mut message = collector.into_message();
        self.call_ids.normalize(&mut message, || {
            let id = uuid::Uuid::now_v7().simple().to_string();
            format!("call_{}", &id[id.len() - 12..])
        });
        let calls = calls_of(&message);
        self.store
            .append_message(thread, &message, (!usage.is_empty()).then_some(&usage))
            .map_err(|error| error.to_string())?;
        self.history.push(message.clone());
        self.total.add(&usage);
        self.emit(AgentEvent::Usage { last: usage, total: self.total }).await;
        self.emit(AgentEvent::MessageCompleted { message }).await;
        Ok(calls)
    }

    /// La conversación se crea con el primer mensaje, no al abrir `mayo`.
    fn ensure_thread(&mut self, first_text: &str) -> Result<String, StoreError> {
        if let Some(thread) = &self.thread {
            return Ok(thread.clone());
        }
        let thread = self.store.create_thread(&self.options.project_dir, self.model.as_deref())?;
        self.store.set_title(&thread.id, &title_from(first_text))?;
        self.thread = Some(thread.id.clone());
        Ok(thread.id)
    }
}

/// La primera línea del primer mensaje, recortada.
fn title_from(text: &str) -> String {
    let line = text.lines().find(|line| !line.trim().is_empty()).unwrap_or_default().trim();
    let mut title: String = line.chars().take(60).collect();
    if title.len() < line.len() {
        title.push('…');
    }
    title
}

#[cfg(test)]
mod tests {
    use mayo_protocol::Part;
    use mayo_providers::testing::{Script, ScriptedProvider};

    use super::*;

    struct Harness {
        handle: EngineHandle,
        provider: Arc<ScriptedProvider>,
        store: Arc<Store>,
        project_dir: String,
        /// La carpeta de trabajo temporal de los tests con herramientas.
        dir: Option<tempfile::TempDir>,
    }

    fn start_with(
        store: Arc<Store>,
        scripts: Vec<Script>,
        model: Option<&str>,
        continue_last: bool,
    ) -> Harness {
        start_options(
            store,
            scripts,
            EngineOptions {
                model: model.map(str::to_owned),
                continue_last,
                tools: Registry::new(),
                ..EngineOptions::new("/proyecto")
            },
        )
    }

    fn start_options(store: Arc<Store>, scripts: Vec<Script>, options: EngineOptions) -> Harness {
        let project_dir = options.project_dir.clone();
        let provider = Arc::new(ScriptedProvider::new(scripts));
        let shared: SharedProvider = provider.clone();
        let resolver = move |id: &str| -> Result<Resolved, ProviderError> {
            Ok(Resolved {
                provider: shared.clone(),
                id: id.to_owned(),
                source: "custom",
                model: id.to_owned(),
            })
        };
        let handle = spawn(store.clone(), Arc::new(resolver), options);
        Harness { handle, provider, store, project_dir, dir: None }
    }

    fn start(scripts: Vec<Script>) -> Harness {
        start_with(Arc::new(Store::in_memory().expect("abre")), scripts, Some("guion:x"), false)
    }

    impl Harness {
        async fn send(&self, command: Command) {
            self.handle.commands.send(command).await.expect("el motor escucha");
        }

        async fn submit(&self, text: &str) {
            self.send(Command::Submit { text: text.into() }).await;
        }

        /// Los eventos hasta que el turno termina (incluido el final).
        async fn until_finished(&mut self) -> Vec<AgentEvent> {
            let mut events = Vec::new();
            loop {
                let event =
                    tokio::time::timeout(Duration::from_secs(600), self.handle.events.recv())
                        .await
                        .expect("el motor no se cuelga")
                        .expect("el motor sigue vivo");
                let done = matches!(event, AgentEvent::TurnFinished { .. });
                events.push(event);
                if done {
                    return events;
                }
            }
        }

        fn thread_messages(&self) -> Vec<Message> {
            let thread =
                self.store.last_thread(&self.project_dir).expect("lee").expect("hay conversación");
            self.store.messages(&thread.id).expect("lee")
        }
    }

    fn finish_reason(events: &[AgentEvent]) -> FinishReason {
        match events.last() {
            Some(AgentEvent::TurnFinished { reason, .. }) => reason.clone(),
            other => panic!("el turno no terminó: {other:?}"),
        }
    }

    fn text_of(events: &[AgentEvent]) -> String {
        events
            .iter()
            .filter_map(|event| match event {
                AgentEvent::TextDelta { text } => Some(text.as_str()),
                _ => None,
            })
            .collect()
    }

    #[tokio::test]
    async fn un_turno_responde_en_streaming_y_se_guarda() {
        let mut harness = start(vec![Script::text(&["Ho", "la"])]);
        harness.submit("saluda").await;
        let events = harness.until_finished().await;

        assert_eq!(text_of(&events), "Hola");
        assert_eq!(finish_reason(&events), FinishReason::Completed);
        assert!(events.contains(&AgentEvent::State { state: AgentState::Reasoning, detail: None }));
        assert!(events.iter().any(|event| matches!(
            event,
            AgentEvent::Usage { last, total } if last.output_tokens == 5 && total.input_tokens == 10
        )));

        let messages = harness.thread_messages();
        assert_eq!(messages.len(), 2);
        assert_eq!(messages[0], Message::user("saluda"));
        assert_eq!(messages[1].text(), "Hola");

        let request = &harness.provider.requests()[0];
        assert_eq!(request.model, "guion:x");
        assert!(request.system.as_deref().is_some_and(|system| system.contains("/proyecto")));
        assert_eq!(request.messages, vec![Message::user("saluda")]);
    }

    #[tokio::test]
    async fn el_segundo_turno_lleva_la_historia() {
        let mut harness = start(vec![Script::text(&["uno"]), Script::text(&["dos"])]);
        harness.submit("a").await;
        harness.until_finished().await;
        harness.submit("b").await;
        let events = harness.until_finished().await;

        assert_eq!(text_of(&events), "dos");
        let second = &harness.provider.requests()[1];
        assert_eq!(second.messages.len(), 3);
        assert_eq!(second.messages[1].text(), "uno");
        assert!(events.iter().any(|event| matches!(
            event,
            AgentEvent::Usage { total, .. } if total.input_tokens == 20
        )));
    }

    #[tokio::test(start_paused = true)]
    async fn un_fallo_pasajero_se_reintenta() {
        let overloaded = ProviderError::Http {
            provider: "x".into(),
            status: 529,
            message: "saturado".into(),
            retry_after: None,
        };
        let mut harness = start(vec![
            Script::Fail(overloaded.clone()),
            Script::events(vec![Err(ProviderError::Network("corte".into()))]),
            Script::text(&["listo"]),
        ]);
        harness.submit("hola").await;
        let events = harness.until_finished().await;

        let retries: Vec<_> = events
            .iter()
            .filter_map(|event| match event {
                AgentEvent::Retry { attempt, wait_ms, .. } => Some((*attempt, *wait_ms)),
                _ => None,
            })
            .collect();
        assert_eq!(retries, vec![(1, 1000), (2, 2000)]);
        assert_eq!(text_of(&events), "listo");
        assert_eq!(finish_reason(&events), FinishReason::Completed);
        assert_eq!(harness.provider.requests().len(), 3);
    }

    #[tokio::test]
    async fn un_error_definitivo_no_se_reintenta_y_se_explica() {
        let unauthorized = ProviderError::Http {
            provider: "x".into(),
            status: 401,
            message: "clave inválida".into(),
            retry_after: None,
        };
        let mut harness = start(vec![Script::Fail(unauthorized)]);
        harness.submit("hola").await;
        let events = harness.until_finished().await;

        assert_eq!(finish_reason(&events), FinishReason::Failed);
        assert!(events.iter().any(|event| matches!(
            event,
            AgentEvent::Error { message } if message.contains("clave inválida")
        )));
        assert_eq!(harness.provider.requests().len(), 1);
        // La pregunta queda guardada aunque no hubo respuesta.
        assert_eq!(harness.thread_messages(), vec![Message::user("hola")]);
    }

    #[tokio::test]
    async fn un_fallo_a_media_respuesta_conserva_lo_escrito_y_no_reintenta() {
        let mut harness = start(vec![Script::events(vec![
            Ok(ModelEvent::TextDelta { text: "medio".into() }),
            Err(ProviderError::Network("corte".into())),
        ])]);
        harness.submit("hola").await;
        let events = harness.until_finished().await;

        assert_eq!(finish_reason(&events), FinishReason::Failed);
        assert_eq!(harness.provider.requests().len(), 1);
        assert_eq!(harness.thread_messages()[1].text(), "medio");
    }

    #[tokio::test]
    async fn cancelar_detiene_el_turno_y_guarda_lo_parcial() {
        let slow = Script::events(vec![
            Ok(ModelEvent::TextDelta { text: "em".into() }),
            Ok(ModelEvent::TextDelta { text: "pie".into() }),
            Ok(ModelEvent::TextDelta { text: "zo".into() }),
            Ok(ModelEvent::Finish { reason: StopReason::End }),
        ])
        .slow(Duration::from_millis(40));
        let mut harness = start(vec![slow, Script::text(&["sigo"])]);
        harness.submit("cuenta").await;

        // Espera el primer trozo y cancela.
        loop {
            let event = harness.handle.events.recv().await.expect("vivo");
            if matches!(event, AgentEvent::TextDelta { .. }) {
                break;
            }
        }
        harness.send(Command::Cancel).await;
        let events = harness.until_finished().await;
        assert_eq!(finish_reason(&events), FinishReason::Cancelled);

        let messages = harness.thread_messages();
        assert_eq!(messages.len(), 2);
        assert!("empiezo".starts_with(&messages[1].text()));
        assert_ne!(messages[1].text(), "empiezo");

        // El motor sigue sirviendo tras cancelar.
        harness.submit("otra").await;
        assert_eq!(finish_reason(&harness.until_finished().await), FinishReason::Completed);
    }

    #[tokio::test]
    async fn sin_modelo_dice_como_elegirlo() {
        let mut harness =
            start_with(Arc::new(Store::in_memory().expect("abre")), vec![], None, false);
        harness.submit("hola").await;
        let events = harness.until_finished().await;
        assert_eq!(finish_reason(&events), FinishReason::Failed);
        assert!(events.iter().any(|event| matches!(
            event,
            AgentEvent::Error { message } if message.contains("/model")
        )));
    }

    #[tokio::test]
    async fn continuar_abre_la_ultima_conversacion_de_la_carpeta() {
        let store = Arc::new(Store::in_memory().expect("abre"));
        let mut first =
            start_with(store.clone(), vec![Script::text(&["uno"])], Some("guion:x"), false);
        first.submit("Primera pregunta\ncon más líneas").await;
        first.until_finished().await;
        first.send(Command::Shutdown).await;
        first.handle.task.await.expect("termina limpio");

        let mut second = start_with(store, vec![Script::text(&["dos"])], Some("guion:x"), true);
        let opened = loop {
            if let AgentEvent::ThreadOpened { title, messages, .. } =
                second.handle.events.recv().await.expect("vivo")
            {
                break (title, messages);
            }
        };
        assert_eq!(opened.0.as_deref(), Some("Primera pregunta"));
        assert_eq!(opened.1.len(), 2);

        second.submit("sigue").await;
        second.until_finished().await;
        assert_eq!(second.provider.requests()[0].messages.len(), 3);
        assert_eq!(second.thread_messages().len(), 4);
    }

    #[tokio::test]
    async fn lista_cambia_de_modelo_y_empieza_otra() {
        let mut harness = start(vec![Script::text(&["a"]), Script::text(&["b"])]);
        harness.submit("primera").await;
        harness.until_finished().await;

        harness.send(Command::SetModel { model: "guion:y".into() }).await;
        harness.send(Command::NewThread).await;
        harness.submit("segunda").await;
        let events = harness.until_finished().await;
        assert!(events.contains(&AgentEvent::ModelChanged { model: "guion:y".into() }));
        assert_eq!(harness.provider.requests()[1].model, "guion:y");
        assert_eq!(harness.provider.requests()[1].messages.len(), 1);

        harness.send(Command::ListThreads).await;
        let threads = loop {
            if let AgentEvent::Threads { threads } =
                harness.handle.events.recv().await.expect("vivo")
            {
                break threads;
            }
        };
        let titles: Vec<_> = threads.iter().filter_map(|thread| thread.title.as_deref()).collect();
        assert_eq!(titles, vec!["segunda", "primera"]);
    }

    #[test]
    fn el_titulo_es_la_primera_linea_recortada() {
        assert_eq!(title_from("\n  hola mundo  \notra"), "hola mundo");
        let long = "x".repeat(100);
        assert_eq!(title_from(&long).chars().count(), 61);
        let _ = Part::Text { text: String::new() };
    }

    // ---- herramientas ------------------------------------------------------

    use serde_json::{Value, json};

    /// Un motor con las herramientas de serie sobre una carpeta temporal.
    fn start_tools(scripts: Vec<Script>, adjust: impl FnOnce(&mut EngineOptions)) -> Harness {
        let dir = tempfile::tempdir().expect("carpeta temporal");
        let root = std::fs::canonicalize(dir.path()).expect("ruta real");
        let root = root.to_string_lossy();
        let root = root.strip_prefix(r"\\?\").unwrap_or(&root).to_owned();
        let home = dir.path().join("__casa").to_string_lossy().into_owned();
        let mut options = EngineOptions {
            model: Some("guion:x".into()),
            tool_context: ToolContext::new(root.clone(), home, None),
            ..EngineOptions::new(root)
        };
        adjust(&mut options);
        let mut harness =
            start_options(Arc::new(Store::in_memory().expect("abre")), scripts, options);
        harness.dir = Some(dir);
        harness
    }

    impl Harness {
        fn path(&self, name: &str) -> std::path::PathBuf {
            self.dir.as_ref().expect("con carpeta").path().join(name)
        }

        /// Los eventos hasta el primero que cumple `stop` (incluido).
        async fn until(&mut self, stop: impl Fn(&AgentEvent) -> bool) -> Vec<AgentEvent> {
            let mut events = Vec::new();
            loop {
                let event =
                    tokio::time::timeout(Duration::from_secs(60), self.handle.events.recv())
                        .await
                        .expect("el motor no se cuelga")
                        .expect("el motor sigue vivo");
                let done = stop(&event);
                events.push(event);
                if done {
                    return events;
                }
            }
        }

        /// Espera la siguiente petición de permiso.
        async fn permission(&mut self) -> PermissionRequest {
            let events =
                self.until(|event| matches!(event, AgentEvent::PermissionRequested { .. })).await;
            match events.into_iter().last() {
                Some(AgentEvent::PermissionRequested { request }) => request,
                other => panic!("no pidió permiso: {other:?}"),
            }
        }

        async fn reply(&self, request: &PermissionRequest, reply: PermissionReply) {
            self.send(Command::PermissionReply { request_id: request.id.clone(), reply }).await;
        }
    }

    /// `(nombre, estado, resumen)` de cada herramienta terminada.
    fn finished(events: &[AgentEvent]) -> Vec<(ToolStatus, String)> {
        events
            .iter()
            .filter_map(|event| match event {
                AgentEvent::ToolFinished { status, summary, .. } => {
                    Some((*status, summary.clone()))
                }
                _ => None,
            })
            .collect()
    }

    /// Los resultados de herramientas de un mensaje: `(texto, es error)`.
    fn results_of(message: &Message) -> Vec<(String, bool)> {
        message
            .parts
            .iter()
            .filter_map(|part| match part {
                Part::ToolResult { output, is_error, .. } => {
                    let text = match output {
                        Value::String(text) => text.clone(),
                        other => other.to_string(),
                    };
                    Some((text, *is_error))
                }
                _ => None,
            })
            .collect()
    }

    /// Un comando «normal» (ni solo lectura ni peligroso): en Manual pregunta.
    fn mkdir(name: &str) -> Value {
        json!({ "command": format!("mkdir {name}") })
    }

    fn sleep_command() -> Value {
        json!({ "command": if cfg!(windows) { "Start-Sleep 60" } else { "sleep 60" } })
    }

    #[tokio::test]
    async fn encadena_herramientas_hasta_terminar() {
        let mut harness = start_tools(
            vec![
                Script::tool_calls(&[(
                    "t1",
                    "fs_write",
                    json!({ "path": "nota.txt", "content": "hola\nmundo\n" }),
                )]),
                Script::tool_calls(&[("t2", "fs_read", json!({ "path": "nota.txt" }))]),
                Script::text(&["Creé nota.txt y tiene 2 líneas."]),
            ],
            |_| {},
        );
        harness.submit("crea una nota y léela").await;
        let events = harness.until_finished().await;

        assert_eq!(finish_reason(&events), FinishReason::Completed);
        assert_eq!(
            std::fs::read_to_string(harness.path("nota.txt")).expect("existe"),
            "hola\nmundo\n"
        );
        assert_eq!(
            finished(&events),
            vec![
                (ToolStatus::Ok, "creado · 2 líneas".to_owned()),
                (ToolStatus::Ok, "2 líneas".to_owned())
            ]
        );
        assert!(events.contains(&AgentEvent::ToolCall {
            call_id: "t1".into(),
            name: "fs_write".into(),
            input: json!({ "path": "nota.txt", "content": "hola\nmundo\n" }),
            summary: "Crear nota.txt".into(),
        }));
        assert!(events.contains(&AgentEvent::ToolCallPending {
            call_id: "t1".into(),
            name: "fs_write".into()
        }));
        assert!(events.contains(&AgentEvent::ToolStarted { call_id: "t2".into() }));
        assert!(events.contains(&AgentEvent::StepStarted { step: 3 }));
        assert!(events.contains(&AgentEvent::State {
            state: AgentState::Executing,
            detail: Some("Leer nota.txt".into()),
        }));
        // Nada de esto pide permiso: se queda dentro de la carpeta.
        assert!(
            !events.iter().any(|event| matches!(event, AgentEvent::PermissionRequested { .. }))
        );

        // El modelo ve sus llamadas y los resultados en la llamada siguiente.
        let requests = harness.provider.requests();
        assert_eq!(requests.len(), 3);
        assert!(requests[0].tools.iter().any(|tool| tool.name == "sh_run"));
        assert!(requests[0].system.as_deref().is_some_and(|text| text.contains("# Herramientas")));
        assert_eq!(requests[2].messages.len(), 5);
        assert_eq!(
            results_of(&requests[2].messages[4]),
            vec![("     1\thola\n     2\tmundo\n".to_owned(), false)]
        );

        // Y todo queda guardado, en orden.
        let messages = harness.thread_messages();
        assert_eq!(messages.len(), 6);
        assert!(messages[1].has_tool_calls());
        assert_eq!(results_of(&messages[2]).len(), 1);
        assert_eq!(messages[5].text(), "Creé nota.txt y tiene 2 líneas.");
    }

    #[tokio::test]
    async fn varias_llamadas_en_un_paso_y_los_errores_vuelven_al_modelo() {
        let mut harness = start_tools(
            vec![
                Script::tool_calls(&[
                    ("a", "fs_list", json!({})),
                    ("b", "fs_read", json!({ "path": "no-existe.txt" })),
                    ("c", "fs_read", json!({ "ruta": "mal" })),
                    ("d", "volar", json!({})),
                ]),
                Script::text(&["Hecho."]),
            ],
            |_| {},
        );
        std::fs::write(harness.path("a.txt"), "x").expect("escribe");
        harness.submit("mira").await;
        let events = harness.until_finished().await;

        assert_eq!(finish_reason(&events), FinishReason::Completed);
        let statuses: Vec<ToolStatus> = finished(&events).into_iter().map(|(s, _)| s).collect();
        assert_eq!(
            statuses,
            vec![ToolStatus::Ok, ToolStatus::Error, ToolStatus::Error, ToolStatus::Error]
        );
        let results = results_of(&harness.provider.requests()[1].messages[2]);
        assert_eq!(results.len(), 4, "cada llamada tiene su resultado");
        assert_eq!(results[0], ("a.txt  (1 B)".to_owned(), false));
        assert!(results[1].0.contains("no existe") && results[1].1);
        assert!(results[2].0.starts_with("Argumentos inválidos") && results[2].1);
        assert!(results[3].0.contains("No existe la herramienta `volar`"));
        assert!(results[3].0.contains("fs_read"), "dice cuáles hay");
    }

    #[tokio::test]
    async fn pide_permiso_y_respeta_no_una_vez_y_la_sesion() {
        let mut harness = start_tools(
            vec![
                Script::tool_calls(&[("m1", "sh_run", mkdir("uno"))]),
                Script::tool_calls(&[("m2", "sh_run", mkdir("uno"))]),
                Script::tool_calls(&[("m3", "sh_run", mkdir("dos"))]),
                Script::tool_calls(&[("m4", "sh_run", mkdir("tres"))]),
                Script::text(&["Listo."]),
            ],
            |_| {},
        );
        harness.submit("crea carpetas").await;

        // 1) La persona dice que no: no se ejecuta y el modelo se entera.
        let first = harness.permission().await;
        assert_eq!(first.tool, "sh_run");
        assert_eq!(first.summary, "$ mkdir uno");
        assert_eq!(first.class, mayo_protocol::PermissionClass::Execute);
        assert_eq!(first.risk, mayo_protocol::RiskLevel::Medium);
        assert_eq!(first.remember.as_deref(), Some("mkdir *"));
        harness.reply(&first, PermissionReply::Deny).await;

        // 2) Otra vez: solo esta vez.
        let second = harness.permission().await;
        assert!(!harness.path("uno").exists(), "lo negado no corrió");
        harness.reply(&second, PermissionReply::Once).await;

        // 3) «Solo esta vez» no vale para la siguiente: vuelve a preguntar.
        let third = harness.permission().await;
        assert!(harness.path("uno").is_dir());
        harness.reply(&third, PermissionReply::Session).await;

        // 4) Aprobado para la sesión: `mkdir tres` ya no pregunta.
        let events = harness.until_finished().await;
        assert_eq!(finish_reason(&events), FinishReason::Completed);
        assert!(
            !events.iter().any(|event| matches!(event, AgentEvent::PermissionRequested { .. }))
        );
        assert!(harness.path("dos").is_dir());
        assert!(harness.path("tres").is_dir());

        let requests = harness.provider.requests();
        let denied = &results_of(&requests[1].messages[2])[0];
        assert!(denied.0.contains("no dio permiso") && denied.1);
        let messages = harness.thread_messages();
        assert_eq!(messages.len(), 10);
    }

    #[tokio::test]
    async fn mientras_espera_permiso_avisa_y_cancelar_lo_cierra() {
        let mut harness = start_tools(
            vec![Script::tool_calls(&[("m1", "sh_run", mkdir("uno"))]), Script::text(&["sigo"])],
            |_| {},
        );
        harness.submit("crea").await;
        let request = harness.permission().await;
        let waiting = harness
            .until(|event| {
                matches!(event, AgentEvent::State { state: AgentState::AwaitingPermission, .. })
            })
            .await;
        assert_eq!(waiting.len(), 1);

        // Una respuesta a otra petición no cuenta.
        harness
            .send(Command::PermissionReply {
                request_id: "otra".into(),
                reply: PermissionReply::Once,
            })
            .await;
        harness.send(Command::Cancel).await;
        let events = harness.until_finished().await;
        assert_eq!(finish_reason(&events), FinishReason::Cancelled);
        assert!(events.contains(&AgentEvent::PermissionResolved { request_id: request.id }));
        assert_eq!(finished(&events), vec![(ToolStatus::Cancelled, "cancelado".to_owned())]);
        assert!(!harness.path("uno").exists());

        // La llamada quedó respondida: la conversación sigue siendo válida.
        harness.submit("sigue").await;
        assert_eq!(finish_reason(&harness.until_finished().await), FinishReason::Completed);
        let last = harness.provider.requests()[1].messages.clone();
        assert_eq!(last.len(), 4);
        assert!(results_of(&last[2])[0].0.starts_with("Cancelado"));
    }

    #[tokio::test]
    async fn sin_nadie_presente_lo_que_preguntaria_se_niega() {
        let mut harness = start_tools(
            vec![
                Script::tool_calls(&[("m1", "sh_run", mkdir("uno"))]),
                Script::text(&["No pude."]),
            ],
            |options| options.interactive = false,
        );
        harness.submit("crea").await;
        let events = harness.until_finished().await;
        assert_eq!(finish_reason(&events), FinishReason::Completed);
        assert!(
            !events.iter().any(|event| matches!(event, AgentEvent::PermissionRequested { .. }))
        );
        assert_eq!(finished(&events)[0].0, ToolStatus::Denied);
        assert!(!harness.path("uno").exists());
        let denied = &results_of(&harness.provider.requests()[1].messages[2])[0];
        assert!(denied.0.contains("No hay nadie presente"));
    }

    #[tokio::test]
    async fn el_modo_auto_deja_pasar_lo_normal_pero_no_lo_peligroso() {
        let delete = if cfg!(windows) { "Remove-Item nota.txt" } else { "rm nota.txt" };
        let mut harness = start_tools(
            vec![
                Script::tool_calls(&[
                    ("m1", "sh_run", mkdir("uno")),
                    ("m2", "sh_run", json!({ "command": delete })),
                ]),
                Script::text(&["Listo."]),
            ],
            |options| options.mode = PermissionMode::Auto,
        );
        std::fs::write(harness.path("nota.txt"), "x").expect("escribe");
        harness.submit("ordena").await;

        let request = harness.permission().await;
        assert!(harness.path("uno").is_dir(), "lo normal corrió sin preguntar");
        assert_eq!(request.class, mayo_protocol::PermissionClass::Destructive);
        assert_eq!(request.risk, mayo_protocol::RiskLevel::High);
        assert_eq!(request.remember, None, "borrar pregunta cada vez");
        // Aunque la cara mande «sesión», lo protegido no se recuerda.
        harness.reply(&request, PermissionReply::Session).await;
        let events = harness.until_finished().await;
        assert_eq!(finish_reason(&events), FinishReason::Completed);
        assert!(!harness.path("nota.txt").exists());
    }

    #[tokio::test]
    async fn lo_restringido_se_bloquea_sin_preguntar_ni_con_reglas() {
        let mut harness = start_tools(
            vec![
                Script::tool_calls(&[
                    ("h1", "fs_write", json!({ "path": "~/.ssh/authorized_keys", "content": "x" })),
                    ("h2", "sh_run", json!({ "command": "Format-Volume -DriveLetter D" })),
                    ("h3", "fs_grep", json!({ "pattern": "x" })),
                ]),
                Script::text(&["No se puede."]),
            ],
            |options| {
                options.mode = PermissionMode::Auto;
                options.rules = vec![
                    PermissionRule::new("*", "*", RuleAction::Allow),
                    PermissionRule::new("fs_grep", "*", RuleAction::Deny),
                ];
            },
        );
        harness.submit("hazlo").await;
        let events = harness.until_finished().await;

        assert!(
            !events.iter().any(|event| matches!(event, AgentEvent::PermissionRequested { .. }))
        );
        let statuses: Vec<ToolStatus> = finished(&events).into_iter().map(|(s, _)| s).collect();
        assert_eq!(statuses, vec![ToolStatus::Denied; 3]);
        assert!(!harness.path("__casa").exists(), "no se escribió nada");
        let requests = harness.provider.requests();
        let results = results_of(&requests[1].messages[2]);
        assert!(results[0].0.starts_with("Nunca hago esto"));
        assert!(results[1].0.contains("formatear o borrar discos"));
        assert!(results[2].0.contains("regla de permisos"));
        // Una herramienta negada del todo ni se le ofrece al modelo.
        assert!(!requests[0].tools.iter().any(|tool| tool.name == "fs_grep"));
        assert!(requests[0].tools.iter().any(|tool| tool.name == "fs_read"));
    }

    #[tokio::test]
    async fn cancelar_mata_el_comando_en_curso_y_responde_todas_las_llamadas() {
        let mut harness = start_tools(
            vec![
                Script::tool_calls(&[
                    ("s1", "sh_run", sleep_command()),
                    ("s2", "fs_list", json!({})),
                ]),
                Script::text(&["sigo"]),
            ],
            |options| options.mode = PermissionMode::Auto,
        );
        harness.submit("espera").await;
        harness.until(|event| matches!(event, AgentEvent::ToolStarted { .. })).await;
        let started = Instant::now();
        harness.send(Command::Cancel).await;
        let events = harness.until_finished().await;

        assert!(started.elapsed() < Duration::from_secs(20), "no esperó al comando");
        assert_eq!(finish_reason(&events), FinishReason::Cancelled);
        assert_eq!(
            finished(&events),
            vec![
                (ToolStatus::Cancelled, "cancelado".to_owned()),
                (ToolStatus::Cancelled, "cancelado".to_owned())
            ]
        );
        let messages = harness.thread_messages();
        assert_eq!(results_of(&messages[2]).len(), 2);

        // Recuperación: el turno siguiente funciona con esa historia.
        harness.submit("continúa").await;
        assert_eq!(finish_reason(&harness.until_finished().await), FinishReason::Completed);
    }

    #[tokio::test]
    async fn la_salida_de_un_comando_llega_en_vivo() {
        let mut harness = start_tools(
            vec![
                Script::tool_calls(&[("e1", "sh_run", json!({ "command": "echo en-vivo" }))]),
                Script::text(&["ok"]),
            ],
            |_| {},
        );
        harness.submit("di algo").await;
        let events = harness.until_finished().await;
        let live: String = events
            .iter()
            .filter_map(|event| match event {
                AgentEvent::ToolOutput { call_id, text } if call_id == "e1" => Some(text.as_str()),
                _ => None,
            })
            .collect();
        assert_eq!(live.trim(), "en-vivo");
        // `echo` solo lee: ni en Manual pregunta.
        assert!(
            !events.iter().any(|event| matches!(event, AgentEvent::PermissionRequested { .. }))
        );
    }

    #[tokio::test]
    async fn el_tope_de_pasos_corta_un_agente_que_no_termina() {
        let call =
            |id: &str, path: &str| Script::tool_calls(&[(id, "fs_list", json!({ "path": path }))]);
        let mut harness =
            start_tools(vec![call("a", "."), call("b", "./"), call("c", ".")], |options| {
                options.max_steps = 2
            });
        harness.submit("lista sin parar").await;
        let events = harness.until_finished().await;
        assert_eq!(finish_reason(&events), FinishReason::StepLimit);
        assert_eq!(harness.provider.requests().len(), 2);
        assert!(events.iter().any(|event| matches!(
            event,
            AgentEvent::Error { message } if message.contains("tope de 2 pasos")
        )));
    }

    #[tokio::test]
    async fn repetir_la_misma_llamada_se_corta() {
        let same = || Script::tool_calls(&[("r", "fs_list", json!({}))]);
        let mut harness =
            start_tools(vec![same(), same(), same(), same(), Script::text(&["vale"])], |_| {});
        harness.submit("lista").await;
        let events = harness.until_finished().await;
        assert_eq!(finish_reason(&events), FinishReason::Completed);
        let statuses: Vec<ToolStatus> = finished(&events).into_iter().map(|(s, _)| s).collect();
        assert_eq!(
            statuses,
            vec![ToolStatus::Ok, ToolStatus::Ok, ToolStatus::Ok, ToolStatus::Error]
        );
        let messages = harness.thread_messages();
        assert!(results_of(&messages[8])[0].0.contains("misma llamada"));
        // Los ids repetidos del proveedor se hicieron únicos al guardar.
        let ids: std::collections::HashSet<String> = messages
            .iter()
            .flat_map(|message| message.tool_calls().map(|(id, _, _)| id.to_owned()))
            .collect();
        assert_eq!(ids.len(), 4);
    }

    #[tokio::test]
    async fn cambiar_de_modo_se_anuncia_y_vale_desde_la_siguiente_llamada() {
        let mut harness = start_tools(
            vec![Script::tool_calls(&[("m1", "sh_run", mkdir("uno"))]), Script::text(&["ok"])],
            |_| {},
        );
        harness.send(Command::SetMode { mode: PermissionMode::Auto }).await;
        harness.submit("crea").await;
        let events = harness.until_finished().await;
        assert!(events.contains(&AgentEvent::ModeChanged { mode: PermissionMode::Manual }));
        assert!(events.contains(&AgentEvent::ModeChanged { mode: PermissionMode::Auto }));
        assert!(
            !events.iter().any(|event| matches!(event, AgentEvent::PermissionRequested { .. }))
        );
        assert!(harness.path("uno").is_dir());
    }
}
