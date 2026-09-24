"use server"

import { revalidatePath } from "next/cache"
import { SITE } from "@/config/site"
import { NO_SESSION, getSession } from "@/libs/supabase/session"
import type { ActionResult } from "@/types/action-result"
import { installManifest, removeInstalled } from "../libs/install"
import { manifestSchema } from "../libs/manifest"

/**
 * Instala (o actualiza) un plugin publicado. `secrets` trae la clave de cada
 * servidor MCP que la pide, por su nombre. Actualizar = quitar la versión
 * anterior e instalar la nueva.
 */
export async function installPlugin(
  pluginId: string,
  secrets: Record<string, string>
): Promise<ActionResult> {
  const { supabase, user } = await getSession()
  if (!user) return { error: NO_SESSION }

  const { data: plugin } = await supabase
    .from("plugins")
    .select("id, name, manifest, status")
    .eq("id", pluginId)
    .eq("status", "published")
    .maybeSingle()
  if (!plugin) return { error: "Esa extensión no está publicada." }

  // Se valida otra vez: la fila pudo cambiar sin pasar por el editor.
  const parsed = manifestSchema.safeParse(plugin.manifest)
  if (!parsed.success) {
    return { error: "Esta extensión tiene un manifiesto no válido." }
  }
  const manifest = parsed.data
  const missing = manifest.mcp.find(
    (server) => server.auth !== "none" && !secrets[server.name]?.trim()
  )
  if (missing) {
    return { error: `Falta la clave de ${missing.name}.` }
  }

  await removeInstalled(supabase, user.id, pluginId)

  try {
    const { warnings } = await installManifest(
      supabase,
      user.id,
      pluginId,
      manifest,
      secrets
    )
    revalidatePath(SITE.routes.extensions, "layout")

    if (warnings.length > 0) {
      return { warning: `Instalado. ${warnings.join(" ")}` }
    }
    return { message: `“${plugin.name}” quedó instalada.` }
  } catch (error) {
    return {
      error: error instanceof Error ? error.message : "No pudimos instalarlo."
    }
  }
}
