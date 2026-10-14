import { PLUGIN_COLUMNS, type PluginRow } from "@/libs/plugins/to-plugin"
import type { RequestAuth } from "@/types/auth"
import type { Json } from "@/types/database.types"

/** Lo que se guarda de una extensión al editarla. */
export interface PluginWrite {
  slug: string
  name: string
  description: string
  category: string
  icon: string
  version: string
  manifest: Json
  author_name: string
  status: string
  review_note: string | null
  updated_at: string
}

/*
 * Las extensiones (`plugins`) y las instaladas por quien llama
 * (`plugin_installs`). RLS decide cuáles ve cada quien (publicadas, propias o
 * todas si es admin).
 */
export class PluginModel {
  static async list(auth: RequestAuth): Promise<PluginRow[]> {
    const { data } = await auth.supabase.from("plugins").select(PLUGIN_COLUMNS)
    return data ?? []
  }

  static async findBySlug(
    auth: RequestAuth,
    slug: string
  ): Promise<PluginRow | null> {
    const { data } = await auth.supabase
      .from("plugins")
      .select(PLUGIN_COLUMNS)
      .eq("slug", slug)
      .maybeSingle()
    return data
  }

  /** Las que esperan revisión, de la más vieja a la más nueva. */
  static async listPending(auth: RequestAuth): Promise<PluginRow[]> {
    const { data } = await auth.supabase
      .from("plugins")
      .select(PLUGIN_COLUMNS)
      .eq("status", "pending")
      .order("updated_at")
    return data ?? []
  }

  /** Una publicada (para instalarla). */
  static async findPublished(auth: RequestAuth, id: string) {
    const { data } = await auth.supabase
      .from("plugins")
      .select("id, name, manifest, status")
      .eq("id", id)
      .eq("status", "published")
      .maybeSingle()
    return data
  }

  static async isMine(auth: RequestAuth, id: string): Promise<boolean> {
    const { data } = await auth.supabase
      .from("plugins")
      .select("id")
      .eq("id", id)
      .eq("author_id", auth.user.id)
      .maybeSingle()
    return Boolean(data)
  }

  /** El id guardado o el código de error de Postgres ("23505" = slug repetido). */
  static async save(
    auth: RequestAuth,
    id: string | null,
    row: PluginWrite
  ): Promise<{ id: string } | { error: string }> {
    const saved = id
      ? await auth.supabase
          .from("plugins")
          .update(row)
          .eq("id", id)
          .select("id")
          .single()
      : await auth.supabase.from("plugins").insert(row).select("id").single()
    if (saved.error) return { error: saved.error.code || "error" }
    return { id: saved.data.id }
  }

  /** Pasa a revisión una propia (borrador o rechazada). `null` si falló. */
  static async submit(auth: RequestAuth, id: string): Promise<number | null> {
    const { data, error } = await auth.supabase
      .from("plugins")
      .update({
        status: "pending",
        review_note: null,
        updated_at: new Date().toISOString()
      })
      .eq("id", id)
      .eq("author_id", auth.user.id)
      .in("status", ["draft", "rejected"])
      .select("id")
    return error ? null : data.length
  }

  /**
   * Publica o rechaza la versión que se revisó (`reviewedAt`). Devuelve
   * cuántas cambió (0 = cambió mientras tanto), `null` si falló.
   */
  static async review(
    auth: RequestAuth,
    id: string,
    reviewedAt: string,
    decision: "published" | "rejected",
    note: string | null
  ): Promise<number | null> {
    const now = new Date().toISOString()
    const { data, error } = await auth.supabase
      .from("plugins")
      .update({
        status: decision,
        review_note: note,
        updated_at: now,
        ...(decision === "published" ? { published_at: now } : {})
      })
      .eq("id", id)
      .eq("status", "pending")
      .eq("updated_at", reviewedAt)
      .select("id")
    return error ? null : data.length
  }

  static async delete(auth: RequestAuth, id: string): Promise<boolean> {
    const { error } = await auth.supabase
      .from("plugins")
      .delete()
      .eq("id", id)
      .eq("author_id", auth.user.id)
    return !error
  }

  /** La versión instalada de cada extensión, por id. */
  static async installedVersions(
    auth: RequestAuth
  ): Promise<Map<string, string>> {
    const { data } = await auth.supabase
      .from("plugin_installs")
      .select("plugin_id, version")
      .eq("user_id", auth.user.id)
    return new Map((data ?? []).map((row) => [row.plugin_id, row.version]))
  }

  static async installedVersion(
    auth: RequestAuth,
    pluginId: string
  ): Promise<string | null> {
    const { data } = await auth.supabase
      .from("plugin_installs")
      .select("version")
      .eq("user_id", auth.user.id)
      .eq("plugin_id", pluginId)
      .maybeSingle()
    return data?.version ?? null
  }

  /** Registra la instalación; lanza si falló. */
  static async markInstalled(
    auth: RequestAuth,
    pluginId: string,
    version: string
  ): Promise<void> {
    const { error } = await auth.supabase
      .from("plugin_installs")
      .insert({ plugin_id: pluginId, version })
    if (error) throw error
  }

  static async unmarkInstalled(
    auth: RequestAuth,
    pluginId: string
  ): Promise<boolean> {
    const { error } = await auth.supabase
      .from("plugin_installs")
      .delete()
      .eq("user_id", auth.user.id)
      .eq("plugin_id", pluginId)
    return !error
  }
}
