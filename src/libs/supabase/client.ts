import { type SupportedStorage, createClient } from "@supabase/supabase-js"
import { ENV } from "@/config/env"
import type { Database } from "@/types/database.types"

/**
 * Un cliente de Supabase con el token de quien llama: cada consulta pasa por
 * RLS como si fuera esa persona. Nunca se usa una clave de servicio. Sin
 * sesión guardada ni renovación: el token llega en cada petición.
 */
export function createUserClient(token: string) {
  return createClient<Database>(
    ENV.SUPABASE_URL,
    ENV.SUPABASE_PUBLISHABLE_KEY,
    {
      global: { headers: { Authorization: `Bearer ${token}` } },
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false
      }
    }
  )
}

/** Para "Entrar con Google": PKCE con un almacenamiento de una sola petición. */
interface PkceOptions {
  flowType: "pkce"
  storage: SupportedStorage
  storageKey: string
}

/**
 * Un cliente sin sesión: lo público (una conversación compartida: la función
 * `get_shared_chat` entrega solo la de ese enlace) y la sesión (iniciar,
 * renovar). Con `pkce`, guarda el verificador de Google en ese almacenamiento.
 */
export function createAnonClient(pkce?: PkceOptions) {
  return createClient<Database>(
    ENV.SUPABASE_URL,
    ENV.SUPABASE_PUBLISHABLE_KEY,
    {
      auth: {
        // Con PKCE debe "guardar" para tener el verificador (solo en memoria).
        persistSession: Boolean(pkce),
        autoRefreshToken: false,
        detectSessionInUrl: false,
        ...pkce
      }
    }
  )
}

/** El cliente de Supabase de una petición (lo reciben los models). */
export type Supabase = ReturnType<typeof createUserClient>
