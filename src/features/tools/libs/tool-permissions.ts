import "server-only"
import { createClient } from "@/libs/supabase/server"

/**
 * Las herramientas que la persona dejó permitidas "siempre" desde el chat
 * (por su nombre: "remember" o "<conexión>__<herramienta>").
 */
export async function loadAllowedTools(): Promise<Set<string>> {
  const supabase = await createClient()
  const { data } = await supabase.from("tool_permissions").select("tool")
  return new Set((data ?? []).map((row) => row.tool))
}
