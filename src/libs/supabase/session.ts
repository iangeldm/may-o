import "server-only"
import { createClient } from "./server"

// El cliente de Supabase y el usuario de quien llama. Lo usan todas las actions.

export const NO_SESSION = "Tu sesión terminó. Vuelve a iniciar sesión."
export const SAVE_ERROR = "No pudimos guardar los cambios. Intenta de nuevo."

/** `user` es `null` si no hay sesión. */
export async function getSession() {
  const supabase = await createClient()
  const {
    data: { user }
  } = await supabase.auth.getUser()
  return { supabase, user }
}
