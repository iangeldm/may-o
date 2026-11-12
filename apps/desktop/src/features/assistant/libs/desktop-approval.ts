import { type UIMessage, getToolOrDynamicToolName, isToolUIPart } from "ai"
import {
  DESKTOP_TOOLS,
  type DesktopToolName,
  isDesktopToolName
} from "./desktop-tools"

/*
 * Cuándo la página puede ejecutar una acción del computador. El AI SDK llama a
 * `onToolCall` al llegar la llamada, ANTES de la petición de permiso: por eso
 * nada se ejecuta ahí. Se mira el estado de la parte cuando ya se sabe: al
 * terminar la respuesta (sin permiso pedido) o tras el «sí» de la persona.
 */

/**
 * Preguntan también en modo Auto: apagan, borran, cierran ventanas, pagan o
 * envían en una página, o entran en el Chrome de la persona con sus sesiones.
 */
export const ALWAYS_ASK: ReadonlySet<DesktopToolName> = new Set([
  "pc_power",
  "pc_empty_recycle_bin",
  "pc_close_window",
  "browser_click",
  "browser_click_point",
  "browser_dialog",
  "browser_connect"
])

/** Lo que dice la tabla de la herramienta para esta entrada. */
export function desktopNeedsApproval(
  name: DesktopToolName,
  input: unknown
): boolean {
  const approval: unknown = DESKTOP_TOOLS[name].approval
  if (typeof approval !== "function") return approval === true
  const args = input !== null && typeof input === "object" ? input : {}
  return (approval as (input: object) => boolean)(args)
}

/** Pide permiso aunque el modo sea Auto. */
export function alwaysAsks(name: string, input: unknown): boolean {
  return (
    isDesktopToolName(name) &&
    ALWAYS_ASK.has(name) &&
    desktopNeedsApproval(name, input)
  )
}

/**
 * `run`: ejecutar ya. `refuse`: llegó sin pedir permiso algo que siempre lo
 * pide (no se ejecuta). `wait`: falta la respuesta de la persona. `skip`: ya
 * tiene resultado, se negó o no es del computador.
 */
export type DesktopCallStep = "run" | "refuse" | "wait" | "skip"

type Part = UIMessage["parts"][number]

export function desktopCallStep(part: Part): DesktopCallStep {
  if (!isToolUIPart(part)) return "skip"
  const name = getToolOrDynamicToolName(part)
  if (!isDesktopToolName(name)) return "skip"
  switch (part.state) {
    case "input-available":
      return alwaysAsks(name, part.input) ? "refuse" : "run"
    case "approval-requested":
      return "wait"
    case "approval-responded":
      return part.approval.approved ? "run" : "skip"
    default:
      return "skip"
  }
}

export interface DesktopCall {
  toolName: DesktopToolName
  toolCallId: string
  input: unknown
  step: "run" | "refuse"
}

/** Las acciones de estas partes que toca ejecutar (o rechazar), sin repetir. */
export function desktopCallsToRun(
  parts: readonly Part[],
  started: ReadonlySet<string>
): DesktopCall[] {
  return parts.flatMap((part) => {
    const step = desktopCallStep(part)
    if (step !== "run" && step !== "refuse") return []
    if (!isToolUIPart(part) || started.has(part.toolCallId)) return []
    const name = getToolOrDynamicToolName(part)
    if (!isDesktopToolName(name)) return []
    return [
      { toolName: name, toolCallId: part.toolCallId, input: part.input, step }
    ]
  })
}

/**
 * ¿Hay una acción aprobada que todavía no corrió? Mientras la haya, la
 * conversación no se reenvía: el servidor recibiría un «sí» sin resultado.
 */
export function awaitsDesktopRun(messages: readonly UIMessage[]): boolean {
  const last = messages.at(-1)
  if (last?.role !== "assistant") return false
  return last.parts.some(
    (part) =>
      isToolUIPart(part) &&
      part.state === "approval-responded" &&
      part.approval.approved &&
      isDesktopToolName(getToolOrDynamicToolName(part))
  )
}

/** La misma parte con el «sí» puesto (para ejecutarla justo después de aprobar). */
export function approvedPart(part: Part): Part {
  if (!isToolUIPart(part) || part.state !== "approval-requested") return part
  return {
    ...part,
    state: "approval-responded",
    approval: { ...part.approval, approved: true }
  } as Part
}
