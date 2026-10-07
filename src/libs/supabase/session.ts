import "server-only"
import { createClient, getBearerToken } from "./server"

// El cliente de Supabase y el usuario de quien llama. Lo usan todas las actions.

export const NO_SESSION = "Tu sesión terminó. Vuelve a iniciar sesión."
export const SAVE_ERROR = "No pudimos guardar los cambios. Intenta de nuevo."

/** `user` es `null` si no hay sesión (ni cookie ni token de la app). */
export async function getSession() {
  const supabase = await createClient()
  // Con token no hay sesión guardada: Supabase valida el token directamente.
  const token = await getBearerToken()
  const {
    data: { user }
  } = await supabase.auth.getUser(token ?? undefined)
  return { supabase, user }
}
