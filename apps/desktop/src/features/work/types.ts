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

/** Qué pasaría al volver a un mensaje tuyo. */
export interface RewindPreview {
  /** Mensajes que se quitan (ese y los que siguen). */
  messages: number
  /** Cómo vuelven los archivos: foto de git, puntos de restauración o nada. */
  mode: "git" | "checkpoints" | "none"
  changes: string[]
  notes: string[]
}

/** Un archivo con cambios sin commit (panel de revisión). */
export interface ReviewFile {
  /** Relativa a la carpeta, con `/`. */
  path: string
  status:
    "modified" | "added" | "deleted" | "renamed" | "untracked" | "conflict"
  /** De dónde viene (renombrado). */
  from?: string
  /** `null`: binario o sin dato. */
  additions: number | null
  deletions: number | null
}

export interface ReviewList {
  files: ReviewFile[]
  /** Hay más de los que se muestran. */
  truncated: boolean
  /** El repo no tiene commits: todo es nuevo. */
  initial: boolean
}

/** Un bloque del diff; `id` cambia si el bloque cambia. */
export interface ReviewHunk {
  id: string
  header: string
  /** Con su prefijo: " ", "+", "-" o "\". */
  lines: string[]
}

export interface ReviewDiff {
  path: string
  status: ReviewFile["status"]
  binary: boolean
  hunks: ReviewHunk[]
}

/** Una entrada del árbol del proyecto. */
export interface TreeEntry {
  name: string
  /** Relativa a la carpeta, con `/`. */
  path: string
  dir: boolean
}

/** La rama y los cambios sin commit de la carpeta de un proyecto. */
export interface WorkGitStatus {
  /** `null`: HEAD suelta (se muestra `commit`). */
  branch: string | null
  /** Hash corto de HEAD (`null` sin commits). */
  commit: string | null
  /** Commits por subir y por bajar respecto a la rama remota. */
  ahead: number
  behind: number
  /** Archivos cambiados, incluidos los nuevos. */
  files: number
  /** Líneas agregadas y quitadas respecto a HEAD (los nuevos suman). */
  added: number
  removed: number
}

/**
 * El git worktree de una conversación: el agente trabaja en una carpeta
 * aparte con su propia rama, no en la del proyecto.
 */
export interface WorkWorktree {
  folder: string
  /** `mayo/<nombre>`. */
  branch: string
  /** El commit del que salió. */
  base: string
  /** La carpeta del proyecto. */
  repo: string
}

/**
 * Dónde mira la UI de una conversación (revisión, rama): el proyecto y la
 * conversación, que puede tener su worktree (`null`: una nueva).
 */
export interface WorkPlace {
  projectId: string
  threadId: string | null
}

/** Lo que traería un worktree a la carpeta del proyecto. */
export interface WorktreeChanges {
  files: string[]
  /** Commits hechos en su rama. */
  commits: number
}

/** Una conversación de Work (o la de la voz, sin proyecto). */
export interface WorkThread {
  id: string
  /** `null` solo en la de la voz. */
  projectId: string | null
  title: string
  permissionMode: PermissionMode
  pinned: boolean
  /** Perfil del agente elegido (codigo, asistente, estudio, plan); `null` = automático. */
  profile: string | null
  /** `null`: trabaja en la carpeta del proyecto. */
  worktree: WorkWorktree | null
  createdAt: string
  updatedAt: string
}

/** Lo que dibuja el sidebar de Work. */
/** El enlace público de una conversación de Work y cuándo se subió su copia. */
export interface WorkShareLink {
  shareId: string
  updatedAt: string
}

export interface WorkIndex {
  projects: WorkProject[]
  threads: WorkThread[]
}

export type { UndoPreview } from "@may-o/agent/protocol"

/** Algo que hizo el agente, tal como lo muestra la página Actividad. */
export interface WorkActivityEvent {
  id: number
  threadId: string
  threadTitle: string
  turnId: string
  /** file.edit, file.create, command, snapshot, revert… */
  kind: string
  detail: string
  undoable: boolean
  createdAt: string
  /** Una foto del repo a la que ya se volvió. */
  reverted: boolean
}

/** Un trabajo programado, para la página Actividad. */
export interface WorkJobSummary {
  id: string
  title: string
  when: string
  enabled: boolean
  nextRun: string | null
  lastRun: string | null
  lastStatus: string | null
  deliver: "notify" | "voice" | "none"
  threadId: string | null
}

export interface WorkActivity {
  events: WorkActivityEvent[]
  jobs: WorkJobSummary[]
}

/** Lo que el agente sabe en este equipo (Configuración → Asistente). */
export interface AgentKnowledge {
  /** <userData>/AGENTS.md: instrucciones para todas las conversaciones. */
  instructions: string
  memory: { MEMORY: string[]; USER: string[] }
  usage: { file: "MEMORY" | "USER"; percent: number }[]
  skills: { name: string; description: string; byAgent: boolean }[]
}
