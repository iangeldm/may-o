import type { UIMessage } from "ai"
import type { DesktopActionResult } from "@/features/desktop"
import { getDesktop } from "@/features/desktop"
import { type DesktopCall, desktopCallsToRun } from "./desktop-approval"
import { DESKTOP_TOOLS, isDesktopToolName } from "./desktop-tools"

const REFUSED =
  "Esta acción necesita la aprobación de la persona y no se le preguntó; no se hizo."

/** Las herramientas que no corren en el servidor sino en este computador. */
export function isDesktopTool(name: string): boolean {
  return isDesktopToolName(name)
}

/** Valida la entrada y la pasa al proceso principal (electron/actions.ts). */
export async function runDesktopTool(
  name: string,
  input: unknown
): Promise<DesktopActionResult> {
  const desktop = getDesktop()
  if (!desktop || !isDesktopToolName(name)) {
    return {
      ok: false,
      error: "Esta acción solo existe en May-O para escritorio."
    }
  }
  const parsed = DESKTOP_TOOLS[name].input.safeParse(input ?? {})
  if (!parsed.success)
    return { ok: false, error: "Datos no válidos para la acción." }
  try {
    return await desktop.runAction(name, parsed.data)
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "La acción falló."
    }
  }
}

/**
 * Ejecuta, en orden, las acciones del computador de estas partes que ya se
 * pueden ejecutar (`desktopCallsToRun`) y entrega cada resultado. `started`
 * evita correr dos veces la misma llamada (fin de respuesta y «sí» a la vez).
 */
export async function runReadyDesktopCalls(
  parts: UIMessage["parts"],
  started: Set<string>,
  report: (call: DesktopCall, result: DesktopActionResult) => void
): Promise<void> {
  for (const call of desktopCallsToRun(parts, started)) {
    started.add(call.toolCallId)
    const result: DesktopActionResult =
      call.step === "refuse"
        ? { ok: false, error: REFUSED }
        : await runDesktopTool(call.toolName, call.input)
    report(call, result)
  }
}
