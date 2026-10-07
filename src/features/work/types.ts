import type { PermissionMode } from "@/features/chat"

/*
 * Work y la voz guardan todo en este equipo (<userData>/work/<usuario>/), no
 * en la base de datos: los proyectos (una carpeta), sus conversaciones y lo
 * que se le pide a «Mayo».
 */

/** La conversación de la voz: siempre existe y no es de ningún proyecto. */
export const VOICE_THREAD_ID = "voz"

/** Un proyecto de Work: un nombre y la carpeta donde trabaja el agente. */
export interface WorkProject {
  id: string
  name: string
  /** Ruta absoluta de este equipo. */
  folder: string
  createdAt: string
}

/** Una conversación de Work (o la de la voz, sin proyecto). */
export interface WorkThread {
  id: string
  /** `null` solo en la de la voz. */
  projectId: string | null
  title: string
  permissionMode: PermissionMode
  pinned: boolean
  createdAt: string
  updatedAt: string
}

/** Lo que dibuja el sidebar de Work. */
export interface WorkIndex {
  projects: WorkProject[]
  threads: WorkThread[]
}

/** Un cambio que se puede deshacer, tal como se le muestra a la persona. */
export interface UndoPreview {
  /** Lo que vuelve a como estaba ("Restaura app.ts", "Quita Facturas"). */
  changes: string[]
  /** Lo que no se puede deshacer (comandos, archivos muy pesados). */
  notes: string[]
}
