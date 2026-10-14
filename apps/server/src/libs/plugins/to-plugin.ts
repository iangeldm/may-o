import { SITE } from "@/config/site"
import { usesKey } from "@/libs/mcp/types"
import type { Json } from "@/types/database.types"
import type { Manifest } from "./manifest"

/*
 * Copia de may-o-desktop/src/features/plugins/libs/to-plugin.ts (y sus tipos
 * de features/plugins/types.ts).
 */

export type PluginStatus = "draft" | "pending" | "published" | "rejected"

export interface PluginSummary {
  id: string
  slug: string
  name: string
  description: string
  category: string
  icon: string
  version: string
  /** Listo para mostrar: la marca si es oficial, "Anónimo" si no tiene. */
  authorName: string
  official: boolean
  installs: number
  status: PluginStatus
  installed: boolean
  mine: boolean
  skillCount: number
  serverCount: number
  skills: { name: string; command: string | null; description: string }[]
  servers: { name: string; url: string; needsKey: boolean }[]
  publishedAt: string | null
}

export interface PluginDetail extends PluginSummary {
  manifest: Manifest
  reviewNote: string | null
  installedVersion: string | null
  updatedAt: string
}

/** Las columnas de `plugins` que usan las actions. */
export const PLUGIN_COLUMNS =
  "id, slug, name, description, category, icon, version, author_id, author_name, official, installs, status, manifest, review_note, published_at, updated_at"

export interface PluginRow {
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
