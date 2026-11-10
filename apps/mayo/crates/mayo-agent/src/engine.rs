use std::collections::VecDeque;
use std::sync::Arc;
use std::time::Duration;

use futures_util::StreamExt;
use mayo_protocol::{
    AgentEvent, AgentState, Command, FinishReason, Message, ModelEvent, StopReason, ThreadSummary,
    Usage,
};
use mayo_providers::{ModelRequest, ProviderError, Resolved, SharedProvider};
use mayo_store::{Store, StoreError};
use tokio::sync::mpsc;
use tokio::task::JoinHandle;

use crate::collect::Collector;
use crate::prompt::{Environment, system_prompt};
use crate::retry::RetryPolicy;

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
        store,
        resolver,
        options,
        commands: command_rx,
        events: event_tx,
        thread: None,
        history: Vec::new(),
        total: Usage::default(),
        queue: VecDeque::new(),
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
}

/// Qué interrumpe un turno.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum Interrupt {
    Cancel,
    Shutdown,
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
        let request = ModelRequest {
            model: resolved.model.clone(),
            system: Some(system_prompt(&self.environment)),
            messages: self.history.clone(),
            tools: Vec::new(),
            max_output_tokens: self.options.max_output_tokens,
        };

        let mut attempt = 1;
        let outcome = loop {
            self.state(AgentState::Reasoning).await;
            match self.attempt(&resolved.provider, request.clone()).await {
                Attempt::Failed(error, collector) if !collector.has_output() => {
                    let Some(wait) = self.options.retry.wait(attempt, &error) else {
                        break Attempt::Failed(error, collector);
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
                        break Attempt::Interrupted(interrupt, collector);
                    }
                    attempt += 1;
                }
                other => break other,
            }
        };

        match outcome {
            Attempt::Done(collector) => {
                let truncated = collector.stop == Some(StopReason::MaxTokens);
                self.keep(&thread, collector).await?;
                let reason =
                    if truncated { FinishReason::Truncated } else { FinishReason::Completed };
                Ok((reason, None))
            }
            Attempt::Interrupted(interrupt, collector) => {
                // Lo ya escrito se guarda: la persona lo vio.
                self.keep(&thread, collector).await?;
                Ok((FinishReason::Cancelled, Some(interrupt)))
            }
            Attempt::Failed(error, collector) => {
                self.keep(&thread, collector).await?;
                Err(error.to_string())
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

    /// Guarda la respuesta (aunque sea parcial) y la anuncia.
    async fn keep(&mut self, thread: &str, collector: Collector) -> Result<(), String> {
        if !collector.has_output() {
            return Ok(());
        }
        let usage = collector.usage;
        let message = collector.into_message();
        self.store
            .append_message(thread, &message, (!usage.is_empty()).then_some(&usage))
            .map_err(|error| error.to_string())?;
        self.history.push(message.clone());
        self.total.add(&usage);
        self.emit(AgentEvent::Usage { last: usage, total: self.total }).await;
        self.emit(AgentEvent::MessageCompleted { message }).await;
        Ok(())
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
    }

    fn start_with(
        store: Arc<Store>,
        scripts: Vec<Script>,
        model: Option<&str>,
        continue_last: bool,
    ) -> Harness {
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
        let handle = spawn(
            store.clone(),
            Arc::new(resolver),
            EngineOptions {
                project_dir: "/proyecto".into(),
                model: model.map(str::to_owned),
                max_output_tokens: None,
                continue_last,
                retry: RetryPolicy::default(),
            },
        );
        Harness { handle, provider, store }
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
                self.store.last_thread("/proyecto").expect("lee").expect("hay conversación");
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
}
