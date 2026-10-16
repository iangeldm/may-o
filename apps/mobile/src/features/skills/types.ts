// Copiado de may-o/src/features/skills/types.ts (scripts/sync-shared.mjs). No editar aquí.
/** Una skill: instrucciones reutilizables que la IA carga cuando las necesita. */
export interface Skill {
  id: string
  name: string
  /** Cuándo usarla (la IA la lee para decidir). */
  description: string
  /** Atajo "/comando" sin la barra; `null` si no tiene. */
  command: string | null
  /** La extensión (plugin) de donde viene; `null` si es suelta. */
  pluginId: string | null
  /** Guías, plantillas y ejemplos que trae (servidores viejos no lo mandan). */
  fileCount?: number
  /** De dónde se bajó si vino del Skills Hub (dueño/repo/ruta o URL). */
  hubRef?: string | null
}

export interface SkillCommand {
  id: string
  command: string
  name: string
  description: string
}

/** Lo que dijo la revisión de una skill del hub. */
export type HubVerdict = "segura" | "precaución" | "peligrosa"

/** Una skill del Skills Hub guardada en tu cuenta. */
export interface HubSkillRow {
  id: string
  name: string
  /** De dónde se bajó (dueño/repo/ruta o URL) y su página. */
  ref: string
  url: string
  commit?: string
  verdict: HubVerdict
  license?: string
  updatedAt: string
}

/** Una skill encontrada en un repo, antes de revisarla. */
export interface HubCandidateRow {
  name: string
  /** Lo que se pasa a «Revisar» (dueño/repo/ruta). */
  source: string
}

/** Lo que dijo la revisión antes de instalar; se instala solo eso (`commit` + `digest`). */
export interface HubReview {
  name: string
  description: string
  source: string
  ref: string
  url: string
  commit?: string
  digest: string
  license?: string
  verdict: HubVerdict
  findings: {
    level: "info" | "precaución" | "peligrosa"
    file: string
    message: string
  }[]
  files: string[]
  skipped: { path: string; reason: string }[]
  /** Qué hay ya con ese nombre: una del hub (se actualiza) u otra tuya. */
  existing: "hub" | "propia" | null
  changes?: { added: string[]; changed: string[]; removed: string[] }
  /** Ya instalada con este mismo contenido. */
  upToDate: boolean
}
