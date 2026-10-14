// Copiado de may-o/src/features/plugins/types.ts (scripts/sync-shared.mjs). No editar aquí.
import type { Manifest } from "./libs/manifest"

/** "draft" = privado: solo su autor lo ve y lo usa. */
/** Qué se muestra: skills, conectores (servidores MCP) o extensiones. */
export type ExtensionsKind = "skills" | "connectors" | "extensions"

/** Lo que ya es tuyo o lo que hay para descubrir. */
export type ExtensionsScope = "mine" | "discover"

/** Lo que trae la vuelta de iniciar sesión en un conector (OAuth). */
export interface ConnectNotice {
  connected?: string
  error?: string
}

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
  /** Sus skills (para buscarlas y mostrarlas sueltas en Descubrir). */
  skills: { name: string; command: string | null; description: string }[]
  /** Sus servidores MCP; `needsKey` = pide clave al instalar. */
  servers: { name: string; url: string; needsKey: boolean }[]
  /** Cuándo se publicó (para ordenar por "Nuevas"). */
  publishedAt: string | null
}

export interface PluginDetail extends PluginSummary {
  manifest: Manifest
  reviewNote: string | null
  /** La versión que tiene instalada (puede ser más vieja). */
  installedVersion: string | null
  /** Última edición: la revisión aprueba solo la versión que se vio. */
  updatedAt: string
}
