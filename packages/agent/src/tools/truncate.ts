// Idea de opencode (tool/truncate.ts) y hermes-agent (tools/tool_result_storage.py), ambos MIT.
import { mkdirSync, writeFileSync } from "node:fs"
import path from "node:path"
import { AGENT_CONFIG } from "../config"

/*
 * Una salida grande no se corta y se pierde: se guarda entera en
 * <dataDir>/spill/<id>.txt y el modelo recibe una vista (40% del inicio, 60%
 * del final) con la ruta para leerla por partes o buscar en ella. Además hay
 * un tope por turno entre todas las herramientas.
 */

const LIMITS = AGENT_CONFIG.truncate

export interface TurnBudget {
  /** Caracteres que ya vio el modelo en este turno. */
  used: number
}

export function createTurnBudget(): TurnBudget {
  return { used: 0 }
}

export function spillDir(dataDir: string) {
  return path.join(dataDir, "spill")
}

/**
 * La salida tal cual si cabe; si no, guardada en disco y con una vista.
 * Las salidas que no son texto (imágenes de pc_look) pasan sin tocar.
 */
export function fitOutput(
  output: unknown,
  { dataDir, budget }: { dataDir: string; budget: TurnBudget }
): unknown {
  if (output === undefined || output === null) return output
  if (hasBinary(output)) return output
  const text = typeof output === "string" ? output : stringify(output)
  const lines = text.split("\n").length
  const room = Math.max(4000, LIMITS.turnChars - budget.used)
  const max = Math.min(LIMITS.maxBytes, room)

  if (text.length <= max && lines <= LIMITS.maxLines) {
    budget.used += text.length
    return output
  }

  const id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
  const file = path.join(spillDir(dataDir), `${id}.txt`)
  mkdirSync(path.dirname(file), { recursive: true })
  writeFileSync(file, text, "utf8")

  const view = preview(text, Math.min(max, 12_000))
  budget.used += view.length
  return {
    salida_guardada: file,
    total: `${text.length.toLocaleString("es-CO")} caracteres, ${lines.toLocaleString("es-CO")} líneas`,
    vista: view,
    nota: "La salida completa está en ese archivo: léela con fs_read (offset/limit) o busca con fs_grep. No repitas el comando."
  }
}

function preview(text: string, size: number) {
  const head = Math.floor(size * 0.4)
  const tail = size - head
  return `${text.slice(0, head)}\n…[${(text.length - size).toLocaleString("es-CO")} caracteres omitidos]…\n${text.slice(-tail)}`
}

function stringify(value: unknown) {
  try {
    return JSON.stringify(value, null, 1) ?? ""
  } catch {
    return String(value)
  }
}

/** Capturas de pantalla y otros binarios: los maneja `toModelOutput`. */
function hasBinary(value: unknown) {
  if (typeof value !== "object" || value === null) return false
  const record = value as Record<string, unknown>
  return (
    "screenshot" in record ||
    "image" in record ||
    record.type === "image" ||
    record.type === "media"
  )
}
