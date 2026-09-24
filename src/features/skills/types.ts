/** Una skill: instrucciones reutilizables que la IA carga cuando las necesita. */
export interface Skill {
  id: string
  name: string
  /** Cuándo usarla (la IA la lee para decidir). */
  description: string
  instructions: string
  /** Atajo "/comando" sin la barra; `null` si no tiene. */
  command: string | null
  /** Disponible en todas las conversaciones. */
  enabled: boolean
  /** La extensión (plugin) de donde viene; `null` si es suelta. */
  pluginId: string | null
  /** Viene de una extensión. */
  fromPlugin: boolean
}

/** Lo que muestra el menú "/" del cuadro de texto. */
export interface SkillCommand {
  id: string
  command: string
  name: string
  description: string
}
