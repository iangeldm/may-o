// Copiado de may-o/src/features/projects/types.ts (scripts/sync-shared.mjs). No editar aquí.
export interface ProjectSummary {
  id: string
  name: string
  description: string
  chatCount: number
  fileCount: number
  updatedAt: string
}

/** Un proyecto abierto: instrucciones y memoria incluidas. */
export interface Project {
  id: string
  name: string
  description: string
  instructions: string
  /** Lo que May-O recuerda de las conversaciones del proyecto (Markdown). */
  memory: string
  memoryUpdatedAt: string | null
  updatedAt: string
}

export type ProjectFileStatus = "processing" | "ready" | "error"

/** Un documento del proyecto y en qué va su lectura. */
export interface ProjectFile {
  id: string
  name: string
  size: number
  status: ProjectFileStatus
  error: string | null
  chunkCount: number
  createdAt: string
}

export interface ProjectChat {
  id: string
  title: string
  updatedAt: string
}

export interface ProjectChunk {
  fileName: string
  position: number
  content: string
}
