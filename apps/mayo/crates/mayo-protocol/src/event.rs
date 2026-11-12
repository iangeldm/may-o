use serde::{Deserialize, Serialize};

use serde_json::Value;

use crate::message::Message;
use crate::model::Usage;
use crate::tool::{PermissionMode, PermissionRequest, ToolStatus};

/// En qué punto del ciclo está el agente. La cara lo muestra en la barra de
/// estado; el motor lo cambia en cada transición.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum AgentState {
    Idle,
    /// Reuniendo contexto antes de llamar al modelo.
    Discovering,
    Reasoning,
    AwaitingPermission,
    Executing,
    /// Esperando para reintentar tras un fallo pasajero.
    Retrying,
    /// Resumiendo lo viejo de la conversación para que quepa en el contexto.
    Compacting,
}

impl AgentState {
    pub fn is_busy(self) -> bool {
        self != AgentState::Idle
    }
}

/// Cómo terminó un turno.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum FinishReason {
    Completed,
    Cancelled,
    /// El modelo se quedó sin tokens de salida.
    Truncated,
    /// Se alcanzó el tope de pasos del turno (herramientas encadenadas).
    StepLimit,
    /// Se alcanzó el tope de llamadas a herramientas del turno.
    ToolLimit,
    /// Se alcanzó el tope de tiempo del turno.
    TimeLimit,
    /// El agente daba vueltas sin avanzar (o la persona negó varias acciones
    /// seguidas) y el motor paró.
    Stalled,
    Failed,
}

impl FinishReason {
    /// ¿El turno quedó a medias y se puede seguir con `Command::Resume`?
    pub fn is_resumable(&self) -> bool {
        matches!(
            self,
            FinishReason::StepLimit
                | FinishReason::ToolLimit
                | FinishReason::TimeLimit
                | FinishReason::Cancelled
                | FinishReason::Failed
                | FinishReason::Truncated
        )
    }
}

/// Una conversación guardada, para listarla.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct ThreadSummary {
    pub id: String,
    pub title: Option<String>,
    /// Milisegundos desde 1970.
    pub updated_at: i64,
}

/// Una fuente de contenido externo o sensible, para revisar en `/confiar` o
/// `/exposicion`.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct SecuritySource {
    /// Origen (`https://…`, `recall:<id>`) o ruta/comando sensible.
    pub source: String,
    /// La herramienta que lo trajo.
    pub tool: String,
    /// El mensaje donde quedó guardado.
    pub seq: i64,
    /// Milisegundos desde 1970.
    pub at: i64,
}

/// El estado de seguridad de la conversación, resumido para la cara
/// (`docs/FASE5.md` §1.4). Lo manda el motor al abrirla y tras cada cambio.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct SecuritySummary {
    /// El modelo vio contenido externo: todo lo que cambia algo pregunta.
    pub tainted: bool,
    /// El origen del primer contenido externo de esta época.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub tainted_source: Option<String>,
    /// Los resultados externos desde el último `/confiar`.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub external: Vec<SecuritySource>,
    /// El modelo vio algo potencialmente sensible.
    pub exposed: bool,
    /// La primera ruta o comando sensible de esta época.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub exposed_source: Option<String>,
    /// Las fuentes sensibles desde la última revisión de `/exposicion`.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub sensitive: Vec<SecuritySource>,
    /// Destinos distintos visitados (`thread_hosts`).
    pub visited_hosts: u32,
    /// Peticiones que salieron (`thread_egress`).
    pub egress: u32,
    /// De esas, las que salieron con `exposed` encendido.
    pub exposed_egress: u32,
    /// El último mensaje guardado cuando se calculó: `Trust` y
    /// `ReviewExposure` lo devuelven para no aprobar algo que la persona no vio.
    pub last_seq: i64,
}

/// Todo lo que el motor cuenta a una cara. Nada cambia sin un evento.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(tag = "type", rename_all = "snake_case")]
pub enum AgentEvent {
    /// La conversación activa (al arrancar, al crear una nueva o al abrir otra).
    ThreadOpened {
        thread_id: String,
        title: Option<String>,
        messages: Vec<Message>,
    },
    /// Respuesta a `ListThreads`: las más recientes primero.
    Threads {
        threads: Vec<ThreadSummary>,
    },
    ModelChanged {
        model: String,
    },
    State {
        state: AgentState,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        detail: Option<String>,
    },
    ModeChanged {
        mode: PermissionMode,
    },
    TurnStarted {
        turn_id: String,
    },
    /// Empieza una llamada al modelo dentro del turno (1 = la primera).
    StepStarted {
        step: u32,
    },
    /// El modelo empezó a escribir una llamada (aún sin argumentos).
    ToolCallPending {
        call_id: String,
        name: String,
    },
    /// El modelo pidió una herramienta. `summary` dice qué hará.
    ToolCall {
        call_id: String,
        name: String,
        input: Value,
        summary: String,
    },
    /// Hace falta que la persona decida. Llega con el estado `AwaitingPermission`.
    PermissionRequested {
        request: PermissionRequest,
    },
    /// La petición ya no espera respuesta (respondida o turno detenido).
    PermissionResolved {
        request_id: String,
    },
    ToolStarted {
        call_id: String,
    },
    /// Salida en vivo (un comando que va escribiendo).
    ToolOutput {
        call_id: String,
        text: String,
    },
    ToolFinished {
        call_id: String,
        status: ToolStatus,
        /// El resultado en una línea («120 líneas», «código 1»).
        summary: String,
        duration_ms: u64,
    },
    TextDelta {
        text: String,
    },
    ReasoningDelta {
        text: String,
    },
    /// Un fallo pasajero: se reintenta en `wait_ms`.
    Retry {
        attempt: u32,
        wait_ms: u64,
        detail: String,
    },
    /// Cuánto ocupa la conversación en el contexto del modelo (estimado).
    Context {
        used_tokens: u64,
        window_tokens: u64,
    },
    /// La conversación se compactó para caber: lo viejo se recortó o se
    /// resumió. Lo guardado en disco no se pierde.
    Compacted {
        before_tokens: u64,
        after_tokens: u64,
        /// Resultados viejos de herramientas que se recortaron.
        pruned_results: u32,
        /// Mensajes que pasaron a un resumen (0 si solo se recortó).
        summarized_messages: u32,
    },
    /// La conversación abierta quedó a medias (un turno interrumpido):
    /// `Command::Resume` la continúa.
    Resumable {
        detail: String,
    },
    /// La conversación quedó contaminada: el modelo vio contenido externo.
    Tainted {
        source: String,
    },
    /// La conversación quedó expuesta: el modelo vio algo sensible.
    Exposed {
        source: String,
    },
    /// El estado de seguridad completo: al abrir la conversación y tras
    /// `/confiar` o `/exposicion`.
    SecurityState {
        state: SecuritySummary,
    },
    /// Algo que la persona debe saber y no es un error (un aviso del motor).
    Notice {
        text: String,
    },
    /// Consumo de la última llamada y acumulado de la conversación.
    Usage {
        last: Usage,
        total: Usage,
    },
    /// El mensaje del asistente, completo y ya guardado.
    MessageCompleted {
        message: Message,
    },
    TurnFinished {
        turn_id: String,
        reason: FinishReason,
    },
    Error {
        message: String,
    },
}
