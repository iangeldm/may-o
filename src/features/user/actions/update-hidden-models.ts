"use server"

import { revalidatePath } from "next/cache"
import { SITE } from "@/config/site"
import { NO_SESSION, SAVE_ERROR, getSession } from "@/libs/supabase/session"
import type { ActionResult } from "@/types/action-result"

const { hiddenMax } = SITE.limits.models

/**
 * Guarda la lista completa de modelos ocultos. Fuera de la plantilla de
 * formularios: la llama cada switch, y la última lista en llegar gana.
 */
export async function updateHiddenModels(
  hidden: string[]
): Promise<ActionResult> {
  const valid =
    Array.isArray(hidden) &&
    hidden.every((id) => typeof id === "string" && id.length <= 300)
  if (!valid) return { error: "La lista de modelos no es válida." }

  const unique = [...new Set(hidden)]
  if (unique.length > hiddenMax) {
    return { error: `Puedes ocultar hasta ${hiddenMax} modelos.` }
  }

  const { supabase, user } = await getSession()
  if (!user) return { error: NO_SESSION }

  const { error } = await supabase
    .from("profiles")
    .update({
      hidden_models: unique,
      updated_at: new Date().toISOString()
    })
    .eq("id", user.id)
  if (error) return { error: SAVE_ERROR }

  revalidatePath(SITE.routes.chat, "layout")
  return {}
}
