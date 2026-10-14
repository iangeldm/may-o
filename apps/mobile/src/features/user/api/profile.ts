import { api, apiError } from "@/libs/api"
import type { ActionResult } from "@/types/action-result"
import type { Profile } from "@/types/profile"

/*
 * El perfil y lo que se cambia en Configuración: las mismas rutas de May-O
 * Server que usan la web y el escritorio, con los mismos mensajes.
 */

/** Sin claves: de cada proveedor solo sus últimos 4 caracteres. */
export function getProfile(): Promise<Profile | null> {
  return api.get<Profile>("/profile").catch(() => null)
}

/** Tu nombre (se ve en el menú y la IA lo usa si no elegiste apodo). */
export async function updateName(fullName: string): Promise<ActionResult> {
  return api.patch<ActionResult>("/profile/name", { fullName }).catch(apiError)
}

/** Se guarda sin @ y en minúsculas. */
export async function updateUsername(username: string): Promise<ActionResult> {
  return api
    .patch<ActionResult>("/profile/username", { username })
    .catch(apiError)
}

/**
 * Guarda la clave de un proveedor. Solo se escribe: la app nunca la vuelve a
 * leer. Los locales piden su dirección y la clave es opcional.
 */
export async function saveProviderKey(
  providerId: string,
  input: { apiKey: string; baseUrl: string }
): Promise<ActionResult> {
  return api
    .put<ActionResult>(`/provider-keys/${providerId}`, input)
    .catch(apiError)
}

/** Quita la clave de un proveedor. */
export async function removeProviderKey(
  providerId: string
): Promise<ActionResult> {
  return api
    .delete<ActionResult>(`/provider-keys/${providerId}`)
    .catch(apiError)
}
