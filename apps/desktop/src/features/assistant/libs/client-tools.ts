import type { DesktopActionResult } from "@/features/desktop"
import { getDesktop } from "@/features/desktop"
import { DESKTOP_TOOLS, isDesktopToolName } from "./desktop-tools"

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
