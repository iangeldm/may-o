import type { Manifest } from "./libs/manifest"

/** Una skill de la cuenta, como la muestra "Mías → Skills". */
export interface SkillItem {
  id: string
  name: string
  description: string
  command: string | null
  /** La extensión de donde viene; `null` si es suelta. */
  pluginId: string | null
}

/** "draft" = privado: solo su autor lo ve y lo usa. */
export type PluginStatus = "draft" | "pending" | "published" | "rejected"

/** Un plugin en la grilla del marketplace. */
export interface PluginSummary {
  id: string
  slug: string
  name: string
  description: string
  category: string
  icon: string
  version: string
  authorName: string
  official: boolean
  installs: number
  status: PluginStatus
  /** La persona ya lo tiene instalado. */
  installed: boolean
  /** Es suyo (lo publicó ella). */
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

/** Un plugin abierto: todo lo que trae, antes de instalar. */
export interface PluginDetail extends PluginSummary {
  manifest: Manifest
  reviewNote: string | null
  /** La versión que tiene instalada (puede ser más vieja). */
  installedVersion: string | null
  /** Última edición: la revisión aprueba solo la versión que se vio. */
  updatedAt: string
}
