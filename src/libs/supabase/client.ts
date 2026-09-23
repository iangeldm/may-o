import { createBrowserClient } from "@supabase/ssr"
import type { Database } from "./database.types"

/** Cliente de Supabase para el navegador. RLS decide qué filas puede ver. */
export function createClient() {
  return createBrowserClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!
  )
}
