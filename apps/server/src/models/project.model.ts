import type { RequestAuth } from "@/types/auth"
import type { ProjectChunk } from "@/types/project"

/** Lo que el chat lee de un proyecto para armar sus instrucciones. */
export interface ProjectBrief {
  name: string
  description: string
  instructions: string
  memory: string
}

// Títulos de otras conversaciones que se le cuentan al modelo.
const SIBLING_CHATS = 15

/** Los proyectos (`projects`) de quien llama y lo que cuelga de ellos. */
export class ProjectModel {
  static async exists(auth: RequestAuth, id: string): Promise<boolean> {
    const { data } = await auth.supabase
      .from("projects")
      .select("id")
      .eq("id", id)
      .eq("user_id", auth.user.id)
      .maybeSingle()
    return Boolean(data)
  }

  static async findBrief(
    auth: RequestAuth,
    id: string
  ): Promise<ProjectBrief | null> {
    const { data } = await auth.supabase
      .from("projects")
      .select("name, description, instructions, memory")
      .eq("id", id)
      .eq("user_id", auth.user.id)
      .maybeSingle()
    return data
  }

  /** Los documentos que ya se pueden buscar. */
  static async readyFileNames(
    auth: RequestAuth,
    id: string
  ): Promise<string[]> {
    const { data } = await auth.supabase
      .from("project_files")
      .select("name")
      .eq("project_id", id)
      .eq("user_id", auth.user.id)
      .eq("status", "ready")
    return (data ?? []).map((file) => file.name)
  }

  /** Los títulos de las otras conversaciones del proyecto, las más recientes. */
  static async otherChatTitles(
    auth: RequestAuth,
    id: string,
    chatId: string
  ): Promise<string[]> {
    const { data } = await auth.supabase
      .from("chats")
      .select("title")
      .eq("project_id", id)
      .eq("user_id", auth.user.id)
      .neq("id", chatId)
      .order("updated_at", { ascending: false })
      .limit(SIBLING_CHATS)
    return (data ?? []).map((chat) => chat.title)
  }

  /** Búsqueda híbrida (texto completo y, con vector, por significado). */
  static async searchChunks(
    auth: RequestAuth,
    input: {
      projectId: string
      query: string
      count: number
      embedding?: { vector: string; model: string }
    }
  ): Promise<ProjectChunk[]> {
    const { data } = await auth.supabase.rpc("match_project_chunks", {
      p_project_id: input.projectId,
      p_query: input.query,
      p_embedding: input.embedding?.vector,
      p_embedding_model: input.embedding?.model,
      p_count: input.count
    })
    return (data ?? []).map((row) => ({
      fileName: row.file_name,
      position: row.position,
      content: row.content
    }))
  }

  /** `null` si el proyecto ya no existe. */
  static async findMemory(
    auth: RequestAuth,
    id: string
  ): Promise<string | null> {
    const { data } = await auth.supabase
      .from("projects")
      .select("memory")
      .eq("id", id)
      .eq("user_id", auth.user.id)
      .maybeSingle()
    return data ? data.memory : null
  }

  /** Los proyectos, del más reciente al más viejo, con sus cuentas. */
  static async list(auth: RequestAuth) {
    const { data } = await auth.supabase
      .from("projects")
      .select(
        "id, name, description, updated_at, chats(count), project_files(count)"
      )
      .eq("user_id", auth.user.id)
      .order("updated_at", { ascending: false })

    return (data ?? []).map((row) => ({
      id: row.id,
      name: row.name,
      description: row.description,
      chatCount: row.chats[0]?.count ?? 0,
      fileCount: row.project_files[0]?.count ?? 0,
      updatedAt: row.updated_at
    }))
  }

  /** Nombre e id de cada proyecto (sidebar y "Mover a proyecto"). */
  static async listNames(
    auth: RequestAuth
  ): Promise<{ id: string; name: string }[]> {
    const { data } = await auth.supabase
      .from("projects")
      .select("id, name")
      .eq("user_id", auth.user.id)
      .order("updated_at", { ascending: false })
    return data ?? []
  }

  /** Su página: instrucciones y memoria. `null` si no es de quien llama. */
  static async findPage(auth: RequestAuth, id: string) {
    const { data } = await auth.supabase
      .from("projects")
      .select(
        "id, name, description, instructions, memory, memory_updated_at, updated_at"
      )
      .eq("id", id)
      .eq("user_id", auth.user.id)
      .maybeSingle()
    if (!data) return null

    return {
      id: data.id,
      name: data.name,
      description: data.description,
      instructions: data.instructions,
      memory: data.memory,
      memoryUpdatedAt: data.memory_updated_at,
      updatedAt: data.updated_at
    }
  }

  /** El id del proyecto nuevo, o `null` si falló. */
  static async create(
    auth: RequestAuth,
    name: string,
    description: string
  ): Promise<string | null> {
    const { data, error } = await auth.supabase
      .from("projects")
      .insert({ name, description })
      .select("id")
      .single()
    return error ? null : data.id
  }

  static async update(
    auth: RequestAuth,
    id: string,
    changes: { name?: string; description?: string; instructions?: string }
  ): Promise<boolean> {
    const { error } = await auth.supabase
      .from("projects")
      .update({ ...changes, updated_at: new Date().toISOString() })
      .eq("id", id)
      .eq("user_id", auth.user.id)
    return !error
  }

  static async delete(auth: RequestAuth, id: string): Promise<boolean> {
    const { error } = await auth.supabase
      .from("projects")
      .delete()
      .eq("id", id)
      .eq("user_id", auth.user.id)
    return !error
  }

  static async updateMemory(
    auth: RequestAuth,
    id: string,
    memory: string
  ): Promise<boolean> {
    const { error } = await auth.supabase
      .from("projects")
      .update({ memory, memory_updated_at: new Date().toISOString() })
      .eq("id", id)
      .eq("user_id", auth.user.id)
    return !error
  }
}
