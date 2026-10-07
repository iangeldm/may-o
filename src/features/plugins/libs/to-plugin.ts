// Copiado de may-o/src/features/plugins/libs/to-plugin.ts (scripts/sync-shared.mjs). No editar aquí.
import { SITE } from "@/config/site"
import { usesKey } from "@/libs/mcp/types"
import type { Json } from "@/libs/supabase/database.types"
import type { PluginDetail, PluginStatus, PluginSummary } from "../types"
import type { Manifest } from "./manifest"

/** Las columnas de `plugins` que usan las actions. */
export const PLUGIN_COLUMNS =
  "id, slug, name, description, category, icon, version, author_id, author_name, official, installs, status, manifest, review_note, published_at, updated_at"

interface PluginRow {
  id: string
  slug: string
  name: string
  description: string
  category: string
  icon: string
  version: string
  author_id: string | null
  author_name: string
  official: boolean
  installs: number
  status: string
  manifest: Json
  review_note: string | null
  published_at: string | null
  updated_at: string
}

/** Una fila de la base de datos → la tarjeta del marketplace. */
export function toPluginSummary(
  row: PluginRow,
  userId: string,
  installedVersion: string | null
): PluginSummary {
  const manifest = row.manifest as unknown as Manifest

  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    description: row.description,
    category: row.category,
    icon: row.icon,
    version: row.version,
    // Listo para mostrar: las oficiales son de la marca; sin nombre, "Anónimo".
    authorName: row.official ? SITE.brand.name : row.author_name || "Anónimo",
    official: row.official,
    installs: row.installs,
    status: row.status as PluginStatus,
    installed: installedVersion !== null,
    mine: row.author_id === userId,
    skillCount: manifest.skills?.length ?? 0,
    serverCount: manifest.mcp?.length ?? 0,
    skills: (manifest.skills ?? []).map((skill) => ({
      name: skill.name,
      command: skill.command ?? null,
      description: skill.description ?? ""
    })),
    servers: (manifest.mcp ?? []).map((server) => ({
      name: server.name,
      url: server.url,
      needsKey: usesKey(server.auth)
    })),
    publishedAt: row.published_at
  }
}

/** Lo mismo con todo lo que trae (para su página y la revisión). */
export function toPluginDetail(
  row: PluginRow,
  userId: string,
  installedVersion: string | null
): PluginDetail {
  return {
    ...toPluginSummary(row, userId, installedVersion),
    manifest: row.manifest as unknown as Manifest,
    reviewNote: row.review_note,
    installedVersion,
    updatedAt: row.updated_at
  }
}

/** Cómo se verá la tarjeta de un manifiesto que aún no se guarda (editor). */
export function previewSummary(manifest: Manifest): PluginSummary {
  return toPluginSummary(
    {
      id: "preview",
      slug: manifest.slug,
      name: manifest.name,
      description: manifest.description,
      category: manifest.category,
      icon: manifest.icon,
      version: manifest.version,
      author_id: "preview",
      author_name: "Tú",
      official: false,
      installs: 0,
      status: "draft",
      manifest: manifest as unknown as Json,
      review_note: null,
      published_at: null,
      updated_at: ""
    },
    "preview",
    null
  )
}
