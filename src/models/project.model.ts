import type { ProjectChunk } from "@/types/project"
import { BaseModel } from "./base.model"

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
export class ProjectModel extends BaseModel {
  async exists(id: string): Promise<boolean> {
    const { data } = await this.db
      .from("projects")
      .select("id")
      .eq("id", id)
      .eq("user_id", this.userId)
      .maybeSingle()
    return Boolean(data)
  }

  async findBrief(id: string): Promise<ProjectBrief | null> {
    const { data } = await this.db
      .from("projects")
      .select("name, description, instructions, memory")
      .eq("id", id)
      .eq("user_id", this.userId)
      .maybeSingle()
    return data
  }

  /** Los documentos que ya se pueden buscar. */
  async readyFileNames(id: string): Promise<string[]> {
    const { data } = await this.db
      .from("project_files")
      .select("name")
      .eq("project_id", id)
      .eq("user_id", this.userId)
      .eq("status", "ready")
    return (data ?? []).map((file) => file.name)
  }

  /** Los títulos de las otras conversaciones del proyecto, las más recientes. */
  async otherChatTitles(id: string, chatId: string): Promise<string[]> {
    const { data } = await this.db
      .from("chats")
      .select("title")
      .eq("project_id", id)
      .eq("user_id", this.userId)
      .neq("id", chatId)
      .order("updated_at", { ascending: false })
      .limit(SIBLING_CHATS)
    return (data ?? []).map((chat) => chat.title)
  }

  /** Búsqueda híbrida (texto completo y, con vector, por significado). */
  async searchChunks(input: {
    projectId: string
    query: string
    count: number
    embedding?: { vector: string; model: string }
  }): Promise<ProjectChunk[]> {
    const { data } = await this.db.rpc("match_project_chunks", {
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
  async findMemory(id: string): Promise<string | null> {
    const { data } = await this.db
      .from("projects")
      .select("memory")
      .eq("id", id)
      .eq("user_id", this.userId)
      .maybeSingle()
    return data ? data.memory : null
  }

  async updateMemory(id: string, memory: string): Promise<boolean> {
    const { error } = await this.db
      .from("projects")
      .update({ memory, memory_updated_at: new Date().toISOString() })
      .eq("id", id)
      .eq("user_id", this.userId)
    return !error
  }
}
