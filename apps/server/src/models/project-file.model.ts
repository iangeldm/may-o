import { SITE } from "@/config/site"
import type { RequestAuth } from "@/types/auth"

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
export class ProjectFileModel {
  static async count(auth: RequestAuth, projectId: string): Promise<number> {
    const { count } = await auth.supabase
      .from("project_files")
      .select("id", { count: "exact", head: true })
      .eq("project_id", projectId)
      .eq("user_id", auth.user.id)
    return count ?? 0
  }

  /** Sube el archivo al bucket; `false` si falló. */
  static async uploadFile(
    auth: RequestAuth,
    storagePath: string,
    file: Blob,
    contentType: string
  ): Promise<boolean> {
    const { error } = await auth.supabase.storage
      .from(BUCKET)
      .upload(storagePath, file, { contentType })
    return !error
  }

  static async download(
    auth: RequestAuth,
    storagePath: string
  ): Promise<Blob | null> {
    const { data } = await auth.supabase.storage
      .from(BUCKET)
      .download(storagePath)
    return data
  }

  static async insert(
    auth: RequestAuth,
    input: {
      id: string
      projectId: string
      name: string
      mime: string
      size: number
      storagePath: string
    }
  ): Promise<boolean> {
    const { error } = await auth.supabase.from("project_files").insert({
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
  static async insertChunks(
    auth: RequestAuth,
    projectId: string,
    fileId: string,
    chunks: ChunkRow[]
  ): Promise<boolean> {
    const rows = chunks.map((chunk) => ({
      file_id: fileId,
      project_id: projectId,
      user_id: auth.user.id,
      position: chunk.position,
      content: chunk.content,
      embedding: chunk.embedding,
      embedding_model: chunk.embeddingModel
    }))
    for (let start = 0; start < rows.length; start += INSERT_BATCH) {
      const { error } = await auth.supabase
        .from("project_chunks")
        .insert(rows.slice(start, start + INSERT_BATCH))
      if (error) return false
    }
    return true
  }

  static async markReady(
    auth: RequestAuth,
    fileId: string,
    chunkCount: number
  ): Promise<void> {
    await auth.supabase
      .from("project_files")
      .update({ status: "ready", chunk_count: chunkCount, error: null })
      .eq("id", fileId)
      .eq("user_id", auth.user.id)
  }

  /** Los documentos de un proyecto, del más viejo al más nuevo. */
  static async list(auth: RequestAuth, projectId: string) {
    const { data } = await auth.supabase
      .from("project_files")
      .select("id, name, size, status, error, chunk_count, created_at")
      .eq("project_id", projectId)
      .eq("user_id", auth.user.id)
      .order("created_at")

    return (data ?? []).map((row) => ({
      id: row.id,
      name: row.name,
      size: row.size,
      status: row.status,
      error: row.error,
      chunkCount: row.chunk_count,
      createdAt: row.created_at
    }))
  }

  /** Dónde está guardado el archivo; `null` si el documento no existe. */
  static async findStoragePath(
    auth: RequestAuth,
    fileId: string
  ): Promise<string | null> {
    const { data } = await auth.supabase
      .from("project_files")
      .select("storage_path")
      .eq("id", fileId)
      .eq("user_id", auth.user.id)
      .maybeSingle()
    return data?.storage_path ?? null
  }

  /** Borra su archivo y la fila (sus trozos se borran en cascada). */
  static async delete(
    auth: RequestAuth,
    fileId: string,
    storagePath: string
  ): Promise<boolean> {
    await auth.supabase.storage.from(BUCKET).remove([storagePath])
    const { error } = await auth.supabase
      .from("project_files")
      .delete()
      .eq("id", fileId)
      .eq("user_id", auth.user.id)
    return !error
  }

  /** Borra del bucket todos los archivos de un proyecto. */
  static async deleteFolder(
    auth: RequestAuth,
    projectId: string
  ): Promise<void> {
    const bucket = auth.supabase.storage.from(BUCKET)
    const folder = `${auth.user.id}/${projectId}`
    const { data: files } = await bucket.list(folder)
    if (files?.length) {
      await bucket.remove(files.map((file) => `${folder}/${file.name}`))
    }
  }

  static async markError(
    auth: RequestAuth,
    fileId: string,
    error: string
  ): Promise<void> {
    await auth.supabase
      .from("project_files")
      .update({ status: "error", error })
      .eq("id", fileId)
      .eq("user_id", auth.user.id)
  }
}
