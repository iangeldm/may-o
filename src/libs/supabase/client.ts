import { createBrowserClient } from "@supabase/ssr"
import type { Database } from "./database.types"

/*
 * El cliente de Supabase de la ventana. Lee la misma sesión que el servidor
 * (las cookies de @supabase/ssr). Solo se usa para mandar el token a May-O
 * Server (`src/libs/api.ts`): los datos se siguen leyendo con las actions.
 */

let client: ReturnType<typeof createBrowserClient<Database>> | null = null

export function getBrowserClient() {
  client ??= createBrowserClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!
  )
  return client
}
