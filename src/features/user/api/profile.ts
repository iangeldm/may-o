import { SITE } from "@/config/site"
import { availableProviders } from "@/libs/ai/providers"
import { apiJson } from "@/libs/api"
import { NO_SESSION, SAVE_ERROR, getSession } from "@/libs/supabase/session"
import type { ActionResult } from "@/types/action-result"
import type { Profile } from "@/types/profile"

/*
 * El perfil y lo que se cambia en Configuración (may-o/src/features/user/
 * actions/update-*.ts y *-provider-key.ts), con los mismos mensajes.
 */

/**
 * El perfil llega de la web (/api/profile): así las claves nunca salen del
 * servidor (solo sus últimos 4 caracteres).
 */
export function getProfile(): Promise<Profile | null> {
  return apiJson<Profile>("/api/profile")
}

/** Tu nombre (se ve en el menú y la IA lo usa si no elegiste apodo). */
export async function updateName(raw: string): Promise<ActionResult> {
  const fullName = raw.trim()
  const fields = { fullName }
  if (!fullName) return { error: "Escribe tu nombre.", fields }
  if (fullName.length > SITE.limits.account.nameMaxLength) {
    return { error: "El nombre es demasiado largo.", fields }
  }

  const { supabase, user } = await getSession()
  if (!user) return { error: NO_SESSION }

  const { error } = await supabase
    .from("profiles")
    .update({ full_name: fullName, updated_at: new Date().toISOString() })
    .eq("id", user.id)
  if (error) return { error: SAVE_ERROR, fields }
  return { message: "Nombre guardado." }
}

/** Se guarda sin @ y en minúsculas. El código 23505 = otra persona ya lo usa. */
export async function updateUsername(input: string): Promise<ActionResult> {
  const raw = input.trim()
  const fields = { username: raw }

  if (!raw.startsWith("@")) {
    return {
      error: "El nombre de usuario empieza con @, p. ej. @ana_dev.",
      fields
    }
  }
  const username = raw.slice(1).toLowerCase()
  const { usernameMinLength: min, usernameMaxLength: max } = SITE.limits.account
  if (!new RegExp(`^[a-z0-9_]{${min},${max}}$`).test(username)) {
    return {
      error: `Usa de ${min} a ${max} letras, números o _ (sin espacios ni tildes).`,
      fields
    }
  }

  const { supabase, user } = await getSession()
  if (!user) return { error: NO_SESSION }

  const { error } = await supabase
    .from("profiles")
    .update({ username, updated_at: new Date().toISOString() })
    .eq("id", user.id)
  if (error?.code === "23505") {
    return { error: `@${username} ya está en uso.`, fields }
  }
  if (error) return { error: SAVE_ERROR }
  return { message: `Ahora eres @${username}.` }
}

/**
 * Guarda la clave de un proveedor. Solo se escribe: la app nunca la vuelve a
 * leer. Los locales piden su dirección y la clave es opcional.
 */
export async function saveProviderKey(
  providerId: string,
  input: { apiKey: string; baseUrl: string }
): Promise<ActionResult> {
  const provider = availableProviders().find(
    (item) => item.id === providerId && item.kind !== "browser"
  )
  if (!provider) return { error: "Ese proveedor no está disponible." }

  const apiKey = input.apiKey.trim()
  const baseUrl = input.baseUrl.trim()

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
  return { message: `${provider.name} conectado.` }
}

/** Quita la clave de un proveedor. */
export async function removeProviderKey(
  providerId: string
): Promise<ActionResult> {
  const { supabase, user } = await getSession()
  if (!user) return { error: NO_SESSION }

  const { error } = await supabase
    .from("provider_keys")
    .delete()
    .eq("user_id", user.id)
    .eq("provider", providerId)
  if (error) return { error: SAVE_ERROR }
  return { message: "Proveedor desconectado." }
}
