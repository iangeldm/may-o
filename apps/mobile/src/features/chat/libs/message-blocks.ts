// Copiado de may-o/src/features/chat/libs/message-blocks.ts (scripts/sync-shared.mjs). No editar aquí.
import {
  type DynamicToolUIPart,
  type FileUIPart,
  type ToolUIPart,
  isToolUIPart
} from "ai"
import type { ChatMessage } from "../types"
import { isArtifactCall } from "./artifacts"

type Part = ChatMessage["parts"][number]
export type ToolPart = ToolUIPart | DynamicToolUIPart

/** Un paso del hilo: lo que pensó, una herramienta o los archivos que leyó. */
export type TrailStep =
  | { kind: "reasoning"; text: string }
  | { kind: "tool"; part: ToolPart }
  | { kind: "files"; files: FileUIPart[] }

/** Lo que se dibuja de una respuesta: hilos de trabajo y las demás partes. */
export type MessageBlock =
  | { kind: "trail"; steps: TrailStep[] }
  | { kind: "part"; part: Part; index: number }

/**
 * Agrupa las partes seguidas de razonamiento y herramientas en un hilo. Los
 * archivos de la pregunta abren el primero (se leyeron antes que nada).
 */
export function messageBlocks(
  parts: Part[],
  files: FileUIPart[]
): MessageBlock[] {
  const blocks: MessageBlock[] = []

  parts.forEach((part, index) => {
    // Los separadores de pasos y el texto vacío no cortan el hilo.
    if (part.type === "step-start") return
    if (part.type === "text" && !part.text.trim()) return
    if (!isTrailPart(part)) {
      blocks.push({ kind: "part", part, index })
      return
    }
    const step = trailStep(part)
    const last = blocks.at(-1)
    if (!step) return
    if (last?.kind === "trail") last.steps.push(step)
    else blocks.push({ kind: "trail", steps: [step] })
  })

  if (files.length > 0) {
    const first = blocks[0]
    if (first?.kind === "trail") first.steps.unshift({ kind: "files", files })
    else blocks.unshift({ kind: "trail", steps: [{ kind: "files", files }] })
  }
  return blocks
}

// El razonamiento y las herramientas van en el hilo; el texto, los artefactos y
// los permisos pendientes se ven fuera.
function isTrailPart(part: Part): boolean {
  if (part.type === "reasoning") return true
  return (
    isToolUIPart(part) &&
    !isArtifactCall(part) &&
    part.state !== "approval-requested"
  )
}

// Una parte del hilo como paso; `null` si no dice nada (razonamiento vacío).
function trailStep(part: Part): TrailStep | null {
  if (part.type === "reasoning") {
    return part.text.trim() ? { kind: "reasoning", text: part.text } : null
  }
  return isToolUIPart(part) ? { kind: "tool", part } : null
}
