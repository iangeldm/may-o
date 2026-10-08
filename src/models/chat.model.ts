import type { ChatDetail, PermissionMode } from "@/types/chat"
import { BaseModel } from "./base.model"

/** Las conversaciones (`chats`) de quien llama. */
export class ChatModel extends BaseModel {
  /** `null` si no existe o es de otra persona. */
  async find(id: string): Promise<ChatDetail | null> {
    const { data } = await this.db
      .from("chats")
      .select("id, title, permission_mode, project_id")
      .eq("id", id)
      .eq("user_id", this.userId)
      .maybeSingle()
    if (!data) return null

    return {
      id: data.id,
      title: data.title,
      projectId: data.project_id,
      permissionMode: data.permission_mode as PermissionMode
    }
  }

  /** `false` si el id ya es de otra persona (la base de datos lo rechaza). */
  async create(input: {
    id: string
    title: string
    projectId: string | null
    permissionMode: PermissionMode
  }): Promise<boolean> {
    const { error } = await this.db.from("chats").insert({
      id: input.id,
      title: input.title,
      project_id: input.projectId,
      permission_mode: input.permissionMode === "auto" ? "auto" : "manual"
    })
    return !error
  }

  async rename(id: string, title: string): Promise<boolean> {
    const { error } = await this.db
      .from("chats")
      .update({ title })
      .eq("id", id)
      .eq("user_id", this.userId)
    return !error
  }

  /** La sube en el sidebar (orden por `updated_at`). */
  async touch(id: string): Promise<void> {
    await this.db
      .from("chats")
      .update({ updated_at: new Date().toISOString() })
      .eq("id", id)
      .eq("user_id", this.userId)
  }
}
