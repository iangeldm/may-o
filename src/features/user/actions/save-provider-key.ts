"use server"

import { revalidatePath } from "next/cache"
import { SITE } from "@/config/site"
import { availableProviders } from "@/libs/ai/providers"
import { NO_SESSION, SAVE_ERROR, getSession } from "@/libs/supabase/session"
import type { ActionResult } from "@/types/action-result"

/**
 * Guarda o reemplaza la clave de un proveedor (`providerId` llega con `.bind`).
 * Los locales piden su dirección; en ellos la clave es opcional.
 */
export async function saveProviderKey(
  providerId: string,
  _previous: ActionResult,
  formData: FormData
): Promise<ActionResult> {
  const provider = availableProviders().find((item) => item.id === providerId)
  if (!provider) return { error: "Ese proveedor no está disponible." }

  const apiKey = String(formData.get("apiKey") ?? "").trim()
  const baseUrl = String(formData.get("baseUrl") ?? "").trim()

  if (provider.kind === "local") {
    if (!/^https?:\/\/[^\s]+$/.test(baseUrl)) {
      return {
        error:
          "Escribe la dirección del servidor, p. ej. http://localhost:11434/v1"
      }
    }
  } else if (!apiKey) {
    return { error: `Pega tu clave de ${provider.name}.` }
  }
  if (provider.id === "openrouter" && !apiKey.startsWith("sk-or-")) {
    return { error: "La clave de OpenRouter empieza por sk-or-." }
  }

  const { supabase, user } = await getSession()
  if (!user) return { error: NO_SESSION }

  const { error } = await supabase.from("provider_keys").upsert(
    {
      user_id: user.id,
      provider: provider.id,
      api_key: apiKey,
      base_url: provider.kind === "local" ? baseUrl.replace(/\/$/, "") : null,
      updated_at: new Date().toISOString()
    },
    { onConflict: "user_id,provider" }
  )
  if (error) return { error: SAVE_ERROR }

  revalidatePath(SITE.routes.chat, "layout")
  return { message: `${provider.name} conectado.` }
}
