/** Una skill que se puede elegir para el proyecto. */
export interface ProjectSkill {
  id: string
  name: string
  command: string | null
}

/** Un proyecto por su nombre (sidebar y selectores). */
export interface ProjectRef {
  id: string
  name: string
}

/** Un proyecto en la lista: lo justo para su tarjeta. */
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

/** Una conversación del proyecto (su página las lista). */
export interface ProjectChat {
  id: string
  title: string
  updatedAt: string
}

/** Un trozo de documento encontrado para una pregunta. */
export interface ProjectChunk {
  fileName: string
  position: number
  content: string
}
