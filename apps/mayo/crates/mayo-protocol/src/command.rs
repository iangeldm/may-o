use serde::{Deserialize, Serialize};

use crate::tool::{PermissionMode, PermissionReply};

/// Lo que una cara le pide al motor.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "type", rename_all = "snake_case")]
pub enum Command {
    /// Un mensaje de la persona: empieza un turno.
    Submit {
        text: String,
    },
    /// Detiene el turno en curso (lo ya escrito se guarda).
    Cancel,
    /// Cambia el modelo ("proveedor:modelo") desde el próximo turno.
    SetModel {
        model: String,
    },
    /// Empieza una conversación nueva en la misma carpeta.
    NewThread,
    /// Abre una conversación guardada.
    OpenThread {
        thread_id: String,
    },
    /// La respuesta a un `PermissionRequested`.
    PermissionReply {
        request_id: String,
        reply: PermissionReply,
    },
    /// Cuánto pregunta el agente desde ahora.
    SetMode {
        mode: PermissionMode,
    },
    /// Continúa un turno que quedó a medias (tope de pasos, corte, fallo),
    /// sin un mensaje nuevo de la persona.
    Resume,
    /// Compacta ya la conversación (sin esperar a que se llene el contexto).
    Compact,
    /// Pide las conversaciones guardadas de esta carpeta (llega `Threads`).
    ListThreads,
    Shutdown,
}
