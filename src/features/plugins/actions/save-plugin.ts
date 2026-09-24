"use server"

import { revalidatePath } from "next/cache"
import { SITE } from "@/config/site"
import type { Json } from "@/libs/supabase/database.types"
import type { createClient } from "@/libs/supabase/server"
import { NO_SESSION, SAVE_ERROR, getSession } from "@/libs/supabase/session"
import type { ActionResult } from "@/types/action-result"
import { installManifest, removeInstalled } from "../libs/install"
import { type Manifest, parseManifest } from "../libs/manifest"

// Palabras que ya son páginas de Extensiones.
const RESERVED_SLUGS = ["new", "review", "publish"]
// Postgres responde así cuando el slug ya existe.
const DUPLICATE = "23505"

type Supabase = Awaited<ReturnType<typeof createClient>>

/**
 * Guarda una extensión propia (nueva con `pluginId` = `null`) como privada y
 * la deja funcionando en la cuenta de su autor. `secrets` trae la clave del
 * autor para cada servidor MCP (por nombre); vacía conserva la que ya tenía.
 * Si estaba publicada, vuelve a privada hasta que se publique de nuevo.
 */
export async function savePlugin(
  pluginId: string | null,
  text: string,
  secrets: Record<string, string>
): Promise<ActionResult & { slug?: string }> {
  // 1. Leer y validar el manifiesto.
  if (text.length > SITE.limits.plugins.manifestChars) {
    return { error: "El manifiesto es demasiado largo." }
  }
  const parsed = parseManifest(text)
  if ("errors" in parsed) {
    return { error: `Revisa la extensión: ${parsed.errors[0]}` }
  }
  const { manifest } = parsed
  if (RESERVED_SLUGS.includes(manifest.slug)) {
    return { error: `“${manifest.slug}” está reservado; usa otro slug.` }
  }

  const { supabase, user } = await getSession()
  if (!user) return { error: NO_SESSION }

  // 2. Al editar, la extensión tiene que ser suya.
  if (pluginId) {
    const { data: own } = await supabase
      .from("plugins")
      .select("id")
      .eq("id", pluginId)
      .eq("author_id", user.id)
      .maybeSingle()
    if (!own) return { error: "Esa extensión no es tuya o ya no existe." }
  }

  // 3. Guardarla como borrador.
  const row = {
    slug: manifest.slug,
    name: manifest.name,
    description: manifest.description,
    category: manifest.category,
    icon: manifest.icon,
    version: manifest.version,
    manifest: manifest as unknown as Json,
    author_name: await authorName(supabase, user.id),
    status: "draft",
    review_note: null,
    updated_at: new Date().toISOString()
  }
  const saved = pluginId
    ? await supabase
        .from("plugins")
        .update(row)
        .eq("id", pluginId)
        .select("id")
        .single()
    : await supabase.from("plugins").insert(row).select("id").single()

  if (saved.error?.code === DUPLICATE) {
    return { error: `El slug “${manifest.slug}” ya es de otra extensión.` }
  }
  if (saved.error) return { error: SAVE_ERROR }

  // 4. Reinstalarla en la cuenta del autor para que funcione ya.
  const warnings = await reinstallForAuthor(
    supabase,
    user.id,
    saved.data.id,
    manifest,
    secrets
  )
  revalidatePath(SITE.routes.extensions, "layout")

  if (warnings.length > 0) {
    return { warning: `Guardado. ${warnings.join(" ")}`, slug: manifest.slug }
  }
  return { message: "Guardado. Ya funciona en tu cuenta.", slug: manifest.slug }
}

/** Cómo firma el autor: "@usuario" o, si no eligió uno, su nombre. */
async function authorName(supabase: Supabase, userId: string) {
  const { data: profile } = await supabase
    .from("profiles")
    .select("full_name, username")
    .eq("id", userId)
    .single()
  if (profile?.username) return `@${profile.username}`
  return profile?.full_name ?? ""
}

/**
 * Quita lo que la versión anterior instaló y vuelve a instalar. Las claves
 * que ya tenía el autor se conservan si no escribió otras. Devuelve los avisos.
 */
async function reinstallForAuthor(
  supabase: Supabase,
  userId: string,
  pluginId: string,
  manifest: Manifest,
  secrets: Record<string, string>
): Promise<string[]> {
  const { data: current } = await supabase
    .from("mcp_connections")
    .select("name, secret")
    .eq("user_id", userId)
    .eq("plugin_id", pluginId)

  const keys: Record<string, string> = {}
  for (const connection of current ?? [])
    keys[connection.name] = connection.secret
  for (const [name, secret] of Object.entries(secrets)) {
    if (secret.trim()) keys[name] = secret.trim()
  }

  await removeInstalled(supabase, userId, pluginId)
  try {
    const result = await installManifest(
      supabase,
      userId,
      pluginId,
      manifest,
      keys
    )
    return result.warnings
  } catch {
    return ["Se guardó, pero no pudimos activarlo en tu cuenta."]
  }
}
