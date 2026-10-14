import type { FileUIPart } from "ai"
import type { RequestAuth } from "@/types/auth"
import type { ChatMessage } from "@/types/chat"
import type { Json } from "@/types/database.types"

/** Un mensaje tal como está guardado (sus adjuntos aún como "storage:<ruta>"). */
export interface StoredMessage {
  id: string
  role: ChatMessage["role"]
  parts: ChatMessage["parts"]
  metadata: ChatMessage["metadata"]
  createdAt: string
}

/** Los mensajes (`messages`) de las conversaciones de quien llama. */
export class MessageModel {
  /** En orden, del primero al último. */
  static async list(auth: RequestAuth, chatId: string): Promise<ChatMessage[]> {
    const { data } = await auth.supabase
      .from("messages")
      .select("id, role, parts, metadata, created_at")
      .eq("chat_id", chatId)
      .eq("user_id", auth.user.id)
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
  static async save(
    auth: RequestAuth,
    chatId: string,
    message: ChatMessage
  ): Promise<void> {
    await auth.supabase.from("messages").upsert({
      id: message.id,
      chat_id: chatId,
      role: message.role,
      parts: message.parts as Json,
      metadata: (message.metadata ?? null) as Json
    })
  }

  /** El último mensaje de la conversación, o `null` si está vacía. */
  static async findLast(
    auth: RequestAuth,
    chatId: string
  ): Promise<StoredMessage | null> {
    const { data } = await auth.supabase
      .from("messages")
      .select("id, role, parts, metadata, created_at")
      .eq("chat_id", chatId)
      .eq("user_id", auth.user.id)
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

  static async delete(auth: RequestAuth, id: string): Promise<void> {
    await auth.supabase
      .from("messages")
      .delete()
      .eq("id", id)
      .eq("user_id", auth.user.id)
  }

  /**
   * Borra ese mensaje y todo lo que vino después; devuelve sus adjuntos
   * guardados. `[]` si el mensaje no es de esa conversación.
   */
  static async rewind(
    auth: RequestAuth,
    chatId: string,
    messageId: string
  ): Promise<FileUIPart[]> {
    const { data: edited } = await auth.supabase
      .from("messages")
      .select("parts, created_at")
      .eq("id", messageId)
      .eq("chat_id", chatId)
      .eq("user_id", auth.user.id)
      .maybeSingle()
    if (!edited) return []

    await auth.supabase
      .from("messages")
      .delete()
      .eq("chat_id", chatId)
      .eq("user_id", auth.user.id)
      .gte("created_at", edited.created_at)

    const parts = edited.parts as { type: string }[]
    return parts.filter((part): part is FileUIPart => part.type === "file")
  }

  /** Todos los de la persona, del primero al último (exportar), por páginas. */
  static async page(auth: RequestAuth, from: number, to: number) {
    const { data } = await auth.supabase
      .from("messages")
      .select("chat_id, role, parts, metadata, created_at")
      .eq("user_id", auth.user.id)
      .order("created_at", { ascending: true })
      .range(from, to)
    return data
  }

  /** Inserta varios de una vez (importar); `false` si falló. */
  static async insertMany(
    auth: RequestAuth,
    rows: {
      id: string
      chat_id: string
      role: string
      parts: Json
      metadata: Json
      created_at: string
    }[]
  ): Promise<boolean> {
    const { error } = await auth.supabase.from("messages").insert(rows)
    return !error
  }

  /** Las preguntas con adjuntos, la más reciente primero (Control de datos). */
  static async listWithFiles(auth: RequestAuth, limit: number) {
    const { data } = await auth.supabase
      .from("messages")
      .select("chat_id, parts, created_at, chats(title)")
      .eq("user_id", auth.user.id)
      .eq("role", "user")
      .contains("parts", JSON.stringify([{ type: "file" }]))
      .order("created_at", { ascending: false })
      .limit(limit)
    return data ?? []
  }
}
