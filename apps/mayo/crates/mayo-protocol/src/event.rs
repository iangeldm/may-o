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
    Failed,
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
