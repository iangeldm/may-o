import { type ToolSet, tool } from "ai"
import { readFile } from "node:fs/promises"
import path from "node:path"
import "server-only"
import type { z } from "zod"
import { DESKTOP_TOOLS } from "./desktop-tools"

// Las que el agente del PC (sys_info, fs_find) ya hace mejor.
const OVERLAP = new Set(["pc_system_info", "pc_search_files"])
const SCREEN = /^screen-[a-z0-9]+\.jpg$/
// Las que devuelven una captura para que el modelo la vea.
const LOOKS = new Set(["pc_look", "browser_screenshot"])

/**
 * Las herramientas del computador para /api/work (asistente de voz y Work).
 * Sin `execute`: las ejecuta la página (IPC → electron/actions.ts) y devuelve
 * el resultado. `withoutOverlap` quita las que el agente ya cubre.
 */
export function desktopTools({
  withoutOverlap = false
}: { withoutOverlap?: boolean } = {}): ToolSet {
  return Object.fromEntries(
    Object.entries(DESKTOP_TOOLS)
      .filter(([name]) => !withoutOverlap || !OVERLAP.has(name))
      .map(([name, spec]) => [
        name,
        tool({
          description: spec.description,
          // Cada una tiene su esquema; aquí basta con que sea un objeto.
          inputSchema: spec.input as z.ZodType<Record<string, unknown>>,
          needsApproval: spec.approval,
          ...(LOOKS.has(name) && { toModelOutput: lookOutput })
        })
      ])
  )
}

/**
 * pc_look: Electron guarda la captura en <userData>/screens y el historial
 * solo lleva su nombre; aquí se le pasa la imagen al modelo. Las viejas ya se
 * borraron (solo quedan las últimas).
 */
async function lookOutput({ output }: { output: unknown }) {
  const name = (output as { screenshot?: unknown } | null)?.screenshot
  const dir = process.env.MAYO_USER_DATA
  let data: string | null = null
  if (dir && typeof name === "string" && SCREEN.test(name)) {
    data = await readFile(path.join(dir, "screens", name))
      .then((file) => file.toString("base64"))
      .catch(() => null)
  }
  return data
    ? {
        type: "content" as const,
        value: [
          { type: "text" as const, text: "Captura de la pantalla:" },
          {
            type: "file" as const,
            mediaType: "image/jpeg",
            data: { type: "data" as const, data }
          }
        ]
      }
    : { type: "text" as const, value: "Esa captura ya no está disponible." }
}
