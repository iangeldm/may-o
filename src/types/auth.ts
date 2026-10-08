import type { User } from "@supabase/supabase-js"
import type { Supabase } from "@/libs/supabase/client"

/** Quién llama: lo deja `requireUser` en cada petición privada. */
export interface RequestAuth {
  user: User
  /** Cliente con el token de esa persona (respeta RLS). */
  supabase: Supabase
}
