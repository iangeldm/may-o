import { createClient } from "@supabase/supabase-js"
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

/** El cliente de Supabase de una petición (lo reciben los models). */
export type Supabase = ReturnType<typeof createUserClient>
