"use server"

import { revalidatePath } from "next/cache"
import { SITE } from "@/config/site"
import { checkConnection } from "@/libs/mcp/check-connection"
import { NO_SESSION, getSession } from "@/libs/supabase/session"
import type { ActionResult } from "@/types/action-result"

/** Vuelve a probar una conexión y actualiza sus herramientas. */
export async function testConnection(
  connectionId: string
): Promise<ActionResult> {
  const { user } = await getSession()
  if (!user) return { error: NO_SESSION }

  const check = await checkConnection(connectionId)
  revalidatePath(SITE.routes.extensions, "layout")

  if ("error" in check) return { error: check.error }
  return {
    message:
      check.count === 1
        ? "Responde: 1 herramienta."
        : `Responde: ${check.count} herramientas.`
  }
}
