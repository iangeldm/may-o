import { getUser, supabase } from "./client"

// Los mismos mensajes que la web (may-o/src/libs/supabase/session.ts).

export const NO_SESSION = "Tu sesión terminó. Vuelve a iniciar sesión."
export const SAVE_ERROR = "No pudimos guardar los cambios. Intenta de nuevo."

/** El cliente y el usuario de la sesión, como `getSession()` de la web. */
export async function getSession() {
  return { supabase, user: await getUser() }
}
