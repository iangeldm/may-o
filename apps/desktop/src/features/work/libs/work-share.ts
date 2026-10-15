import { redact } from "@may-o/agent"
import { getToolOrDynamicToolName, isToolUIPart } from "ai"
import "server-only"
import { SITE } from "@/config/site"
import type { ChatMessage } from "@/features/chat"
import { describeWorkTool } from "./work-labels"

/*
 * La copia de una conversación de Work que se sube al compartirla: lo que
 * cualquiera con el enlace puede leer. Queda el texto, el razonamiento, los
 * artefactos y cada paso del agente como una frase ("Editó page.tsx",
 * "Ejecutó `pnpm test`"), sin lo que devolvió. Fuera: adjuntos, lo que
 * leyeron o devolvieron las herramientas y las partes internas (`data-*`).
 * Las claves que se vean en el texto o en un comando se tapan con `redact`.
 * May-O Server vuelve a validar la forma (`WorkShareBody`).
 */

type Part = ChatMessage["parts"][number]

/** Una parte de la copia (lo único que acepta el servidor). */
export type SharedPart =
  | { type: "text" | "reasoning"; text: string }
  | { type: "step-start" }
  | {
      type: "tool-shared_step"
      toolCallId: string
      state: "output-available" | "output-error" | "output-denied"
      input: { label: string }
      errorText?: string
    }
  | {
      type: "tool-artifact"
      toolCallId: string
      state: "output-available"
      input: { type: "html" | "markdown"; title: string; content: string }
    }

export interface SharedMessage {
  id: string
  role: "user" | "assistant"
  parts: SharedPart[]
  metadata?: { model?: string; createdAt?: string }
}

// Pasos que no dicen nada a quien lee (se omiten).
const HIDDEN_STEPS = new Set(["invalid", "tool_search", "tool_describe"])

// Las frases de las herramientas que no son del PC (las del PC salen de
// `describeWorkTool`). Copia corta de `describeToolCall` (tools), que es de
// la página y lleva iconos.
const STEP_LABELS: Record<string, string> = {
  web_search: "Buscó en internet",
  read_url: "Leyó una página",
  load_skill: "Cargó una skill",
  read_skill_file: "Leyó una guía de una skill",
  memory: "Actualizó su memoria",
  session_search: "Buscó en conversaciones pasadas",
  todo: "Actualizó la lista de tareas",
  task: "Le pidió algo a un subagente",
  plan_exit: "Presentó el plan",
  clarify: "Te hizo una pregunta",
  skill_manage: "Guardó una skill",
  job_manage: "Manejó los trabajos programados"
}

const { labelLength, titleLength } = SITE.limits.workShare

/** La copia que se sube: solo mensajes con algo que mostrar. */
export function shareCopy(messages: ChatMessage[]): SharedMessage[] {
  return messages.flatMap((message) => {
    if (message.role === "system") return []
    const parts = message.parts.flatMap(sharedPart)
    if (!parts.some((part) => part.type !== "step-start")) return []

    const { model, createdAt } = message.metadata ?? {}
    return [
      {
        id: message.id,
        role: message.role,
        parts,
        metadata: {
          ...(model ? { model } : {}),
          ...(createdAt ? { createdAt } : {})
        }
      }
    ]
  })
}

function sharedPart(part: Part): SharedPart[] {
  if (part.type === "text" || part.type === "reasoning") {
    return part.text.trim()
      ? [{ type: part.type, text: redact(part.text) }]
      : []
  }
  if (part.type === "step-start") return [part]
  if (!isToolUIPart(part)) return []

  const name = getToolOrDynamicToolName(part)
  if (name === "artifact") return artifactPart(part)
  if (HIDDEN_STEPS.has(name)) return []

  const state = stepState(part)
  if (!state) return []
  const label = redact(stepLabel(name, part.input)).slice(0, labelLength)
  return [
    {
      type: "tool-shared_step",
      toolCallId: part.toolCallId,
      state,
      input: { label },
      ...(state === "output-error" ? { errorText: "Este paso falló." } : {})
    }
  ]
}

function artifactPart(part: Part): SharedPart[] {
  if (!isToolUIPart(part) || part.state !== "output-available") return []
  const input = (part.input ?? {}) as Partial<
    Record<"type" | "title" | "content", string>
  >
  if (!input.content) return []
  return [
    {
      type: "tool-artifact",
      toolCallId: part.toolCallId,
      state: "output-available",
      input: {
        type: input.type === "markdown" ? "markdown" : "html",
        title: (input.title?.trim() || "Sin título").slice(0, titleLength),
        content: input.content
      }
    }
  ]
}

/** Solo los pasos terminados (uno a medias o esperando permiso no se cuenta). */
function stepState(part: Part) {
  if (!isToolUIPart(part)) return null
  if (part.state === "output-available") return "output-available"
  if (part.state === "output-error") return "output-error"
  if (
    part.state === "output-denied" ||
    (part.state === "approval-responded" && !part.approval.approved)
  ) {
    return "output-denied"
  }
  return null
}

function stepLabel(name: string, input: unknown): string {
  const work = describeWorkTool(name, (input ?? {}) as Record<string, unknown>)
  if (work) return work.label
  if (STEP_LABELS[name]) return STEP_LABELS[name]
  // Un conector: "<conexión>__<herramienta>".
  const [connection, ...tool] = name.split("__")
  return tool.length > 0
    ? `Usó ${connection} · ${tool.join("__")}`
    : `Usó ${name}`
}
