import { z } from "zod"

/*
 * El contrato entre el motor y cualquier cara (Work, voz, más adelante la TUI
 * y el servidor). El escritorio los convierte en partes `data-*` del stream
 * de UI (ver `toDataPart`).
 */

export const todoItemSchema = z.object({
  id: z.string().max(40),
  text: z.string().min(1).max(300),
  status: z.enum(["pending", "in_progress", "done"])
})

export type TodoItem = z.infer<typeof todoItemSchema>

export type AgentEvent =
  | {
      type: "session.status"
      status: "busy" | "retry" | "idle"
      detail?: string
      /** Reintento: cuándo es el próximo (ms desde ahora). */
      waitMs?: number
      attempt?: number
    }
  | { type: "todo.updated"; items: TodoItem[] }
  | {
      type: "profile.changed"
      profile: string
      reason: "auto" | "forced" | "plan"
    }
  | { type: "steer.delivered"; text: string }
  | { type: "session.compacted"; summary: string }
  | { type: "subagent.finished"; profile: string; summary: string }

/** Las partes `data-*` que la UI de Work sabe dibujar. */
export type AgentDataPart =
  | {
      type: "data-retry"
      data: { attempt: number; waitMs: number; detail: string }
      transient: true
    }
  | { type: "data-todo"; data: { items: TodoItem[] } }
  | { type: "data-profile"; data: { profile: string; reason: string } }
  | { type: "data-steer"; data: { text: string } }
  | { type: "data-compaction"; data: { summary: string } }

/** Un evento → la parte del stream de UI que lo muestra (o `null`). */
export function toDataPart(event: AgentEvent): AgentDataPart | null {
  switch (event.type) {
    case "session.status":
      if (event.status !== "retry") return null
      return {
        type: "data-retry",
        data: {
          attempt: event.attempt ?? 1,
          waitMs: event.waitMs ?? 0,
          detail: event.detail ?? ""
        },
        transient: true
      }
    case "todo.updated":
      return { type: "data-todo", data: { items: event.items } }
    case "profile.changed":
      return {
        type: "data-profile",
        data: { profile: event.profile, reason: event.reason }
      }
    case "steer.delivered":
      return { type: "data-steer", data: { text: event.text } }
    case "session.compacted":
      return { type: "data-compaction", data: { summary: event.summary } }
    default:
      return null
  }
}
