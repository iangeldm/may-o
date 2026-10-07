import "server-only"
import { getSession } from "@/libs/supabase/session"
import { localWorkAvailable } from "./local-store"

/** De quién son los datos locales de Work (`null`: sin sesión o fuera del escritorio). */
export async function workUser(): Promise<string | null> {
  if (!localWorkAvailable()) return null
  const { user } = await getSession()
  return user?.id ?? null
}
