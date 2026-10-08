import type { FileUIPart } from "ai"
import type { ChatMessage } from "@/types/chat"
import type { Json } from "@/types/database.types"
import { BaseModel } from "./base.model"

/** Un mensaje tal como está guardado (sus adjuntos aún como "storage:<ruta>"). */
export interface StoredMessage {
  id: string
  role: ChatMessage["role"]
  parts: ChatMessage["parts"]
  metadata: ChatMessage["metadata"]
  createdAt: string
}

/** Los mensajes (`messages`) de las conversaciones de quien llama. */
export class MessageModel extends BaseModel {
  /** En orden, del primero al último. */
  async list(chatId: string): Promise<ChatMessage[]> {
    const { data } = await this.db
      .from("messages")
      .select("id, role, parts, metadata, created_at")
      .eq("chat_id", chatId)
      .eq("user_id", this.userId)
      .order("created_at", { ascending: true })

    return (data ?? []).map((row) => ({
      id: row.id,
      role: row.role as ChatMessage["role"],
      parts: row.parts as ChatMessage["parts"],
      metadata: {
        ...(row.metadata as ChatMessage["metadata"]),
        createdAt: row.created_at
      }
    }))
  }

  /** Lo guarda o lo reemplaza si ya existe (mismo id). */
  async save(chatId: string, message: ChatMessage): Promise<void> {
    await this.db.from("messages").upsert({
      id: message.id,
      chat_id: chatId,
      role: message.role,
      parts: message.parts as Json,
      metadata: (message.metadata ?? null) as Json
    })
  }

  /** El último mensaje de la conversación, o `null` si está vacía. */
  async findLast(chatId: string): Promise<StoredMessage | null> {
    const { data } = await this.db
      .from("messages")
      .select("id, role, parts, metadata, created_at")
      .eq("chat_id", chatId)
      .eq("user_id", this.userId)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle()
    if (!data) return null

    return {
      id: data.id,
      role: data.role as ChatMessage["role"],
      parts: data.parts as ChatMessage["parts"],
      metadata: data.metadata as ChatMessage["metadata"],
      createdAt: data.created_at
    }
  }

  async delete(id: string): Promise<void> {
    await this.db
      .from("messages")
      .delete()
      .eq("id", id)
      .eq("user_id", this.userId)
  }

  /**
   * Borra ese mensaje y todo lo que vino después; devuelve sus adjuntos
   * guardados. `[]` si el mensaje no es de esa conversación.
   */
  async rewind(chatId: string, messageId: string): Promise<FileUIPart[]> {
    const { data: edited } = await this.db
      .from("messages")
      .select("parts, created_at")
      .eq("id", messageId)
      .eq("chat_id", chatId)
      .eq("user_id", this.userId)
      .maybeSingle()
    if (!edited) return []

    await this.db
      .from("messages")
      .delete()
      .eq("chat_id", chatId)
      .eq("user_id", this.userId)
      .gte("created_at", edited.created_at)

    const parts = edited.parts as { type: string }[]
    return parts.filter((part): part is FileUIPart => part.type === "file")
  }
}
