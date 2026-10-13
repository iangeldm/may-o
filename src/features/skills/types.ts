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
}

export interface SkillCommand {
  id: string
  command: string
  name: string
  description: string
}
