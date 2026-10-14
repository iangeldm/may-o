import { getToolOrDynamicToolName, isToolUIPart } from "ai"
import type { ChatMessage } from "@/features/chat/types"

/*
 * Igual que may-o-desktop/src/features/remote/libs/remote-message.ts.
 *
 * El último mensaje de la conversación convertido a
 * lo que entiende `mayo serve` en POST /v1/threads/:id/messages: `{ text }`
 * para una pregunta, o `{ approvals, answers }` cuando el último mensaje es la
 * respuesta pausada con tus permisos o tus respuestas (clarify, plan).
 */

export interface RemoteTurnBody {
  text?: string
  approvals?: { approvalId: string; approved: boolean; reason?: string }[]
  answers?: { toolCallId: string; output: unknown }[]
}

const QUESTIONS = new Set(["clarify", "plan_exit"])

/** El cuerpo para el servidor, o el motivo para un 400. */
export function toRemoteTurn(
  message: ChatMessage,
  options: { trigger: string; edit?: boolean }
): { body: RemoteTurnBody } | { error: string } {
  if (options.trigger === "regenerate-message" || options.edit) {
    return {
      error:
        "En tu servidor aún no se puede regenerar ni editar: escribe de nuevo."
    }
  }
  if (message.role === "user") {
    if (message.parts.some((part) => part.type === "file")) {
      return { error: "Tu servidor aún no recibe archivos: manda solo texto." }
    }
    const text = message.parts
      .flatMap((part) => (part.type === "text" ? [part.text] : []))
      .join("\n")
      .trim()
    if (!text) return { error: "El mensaje está vacío." }
    return { body: { text } }
  }

  // La respuesta pausada: lo que respondiste en su último paso.
  const step = message.parts.slice(
    message.parts.findLastIndex((part) => part.type === "step-start") + 1
  )
  const approvals: NonNullable<RemoteTurnBody["approvals"]> = []
  const answers: NonNullable<RemoteTurnBody["answers"]> = []
  for (const part of step) {
    if (!isToolUIPart(part)) continue
    if (part.state === "approval-responded") {
      approvals.push({
        approvalId: part.approval.id,
        approved: part.approval.approved,
        ...(part.approval.reason && { reason: part.approval.reason })
      })
    }
    const tool = getToolOrDynamicToolName(part)
    if (part.state === "output-available" && QUESTIONS.has(tool)) {
      answers.push({
        toolCallId: part.toolCallId,
        output: tool === "plan_exit" ? toRemotePlan(part.output) : part.output
      })
    }
  }
  if (approvals.length === 0 && answers.length === 0) {
    return { error: "No hay nada que responder." }
  }
  return {
    body: {
      ...(approvals.length > 0 && { approvals }),
      ...(answers.length > 0 && { answers })
    }
  }
}

/** El plan: la ventana dice «revise»; el servidor, «changes». */
function toRemotePlan(output: unknown) {
  const plan = (output ?? {}) as { choice?: string; feedback?: string }
  return {
    choice: plan.choice === "revise" ? "changes" : plan.choice,
    ...(plan.feedback && { feedback: plan.feedback })
  }
}
