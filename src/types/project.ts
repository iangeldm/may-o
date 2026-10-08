/** Un trozo de un documento del proyecto, encontrado para una pregunta. */
export interface ProjectChunk {
  fileName: string
  position: number
  content: string
}

export type ProjectFileStatus = "processing" | "ready" | "error"
