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
