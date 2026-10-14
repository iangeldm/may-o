import type { RequestAuth } from "@/types/auth"

/** Las herramientas que la persona permitió "siempre" (`tool_permissions`). */
export class ToolPermissionModel {
  /** Por nombre: "remember" o "<conexión>__<herramienta>". */
  static async allowed(auth: RequestAuth): Promise<Set<string>> {
    const { data } = await auth.supabase
      .from("tool_permissions")
      .select("tool")
      .eq("user_id", auth.user.id)
    return new Set((data ?? []).map((row) => row.tool))
  }

  /** Las permitidas, las más nuevas arriba. */
  static async list(auth: RequestAuth) {
    const { data } = await auth.supabase
      .from("tool_permissions")
      .select("tool, created_at")
      .eq("user_id", auth.user.id)
      .order("created_at", { ascending: false })

    return (data ?? []).map((row) => ({
      tool: row.tool,
      createdAt: row.created_at
    }))
  }

  static async allow(auth: RequestAuth, tool: string): Promise<boolean> {
    const { error } = await auth.supabase
      .from("tool_permissions")
      .upsert({ user_id: auth.user.id, tool }, { ignoreDuplicates: true })
    return !error
  }

  static async revoke(auth: RequestAuth, tool: string): Promise<boolean> {
    const { error } = await auth.supabase
      .from("tool_permissions")
      .delete()
      .eq("user_id", auth.user.id)
      .eq("tool", tool)
    return !error
  }
}
