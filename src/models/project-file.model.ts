import { SITE } from "@/config/site"
import { BaseModel } from "./base.model"

const BUCKET = SITE.storage.projectFilesBucket

// Trozos que se insertan por pedido a la base de datos.
const INSERT_BATCH = 100

/** Un trozo listo para guardar, con su vector si hubo embeddings. */
export interface ChunkRow {
  position: number
  content: string
  embedding: string | null
  embeddingModel: string | null
}

/** Los documentos de los proyectos (`project_files`, `project_chunks` y su bucket). */
export class ProjectFileModel extends BaseModel {
  async count(projectId: string): Promise<number> {
    const { count } = await this.db
      .from("project_files")
      .select("id", { count: "exact", head: true })
      .eq("project_id", projectId)
      .eq("user_id", this.userId)
    return count ?? 0
  }

  /** Sube el archivo al bucket; `false` si falló. */
  async uploadFile(
    storagePath: string,
    file: Blob,
    contentType: string
  ): Promise<boolean> {
    const { error } = await this.db.storage
      .from(BUCKET)
      .upload(storagePath, file, { contentType })
    return !error
  }

  async download(storagePath: string): Promise<Blob | null> {
    const { data } = await this.db.storage.from(BUCKET).download(storagePath)
    return data
  }

  async insert(input: {
    id: string
    projectId: string
    name: string
    mime: string
    size: number
    storagePath: string
  }): Promise<boolean> {
    const { error } = await this.db.from("project_files").insert({
      id: input.id,
      project_id: input.projectId,
      name: input.name,
      mime: input.mime,
      size: input.size,
      storage_path: input.storagePath
    })
    return !error
  }

  /** `false` si una tanda no se pudo guardar. */
  async insertChunks(
    projectId: string,
    fileId: string,
    chunks: ChunkRow[]
  ): Promise<boolean> {
    const rows = chunks.map((chunk) => ({
      file_id: fileId,
      project_id: projectId,
      user_id: this.userId,
      position: chunk.position,
      content: chunk.content,
      embedding: chunk.embedding,
      embedding_model: chunk.embeddingModel
    }))
    for (let start = 0; start < rows.length; start += INSERT_BATCH) {
      const { error } = await this.db
        .from("project_chunks")
        .insert(rows.slice(start, start + INSERT_BATCH))
      if (error) return false
    }
    return true
  }

  async markReady(fileId: string, chunkCount: number): Promise<void> {
    await this.db
      .from("project_files")
      .update({ status: "ready", chunk_count: chunkCount, error: null })
      .eq("id", fileId)
      .eq("user_id", this.userId)
  }

  async markError(fileId: string, error: string): Promise<void> {
    await this.db
      .from("project_files")
      .update({ status: "error", error })
      .eq("id", fileId)
      .eq("user_id", this.userId)
  }
}
