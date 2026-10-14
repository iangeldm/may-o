import { SITE } from "@/config/site"
import { createAnonClient } from "@/libs/supabase/client"
import type { RequestAuth } from "@/types/auth"
import type { ChatDetail, PermissionMode } from "@/types/chat"

/** Una conversación del sidebar. */
export interface ChatSummary {
  id: string
  title: string
  pinned: boolean
  project: { id: string; name: string } | null
}

/** Una conversación con lo que necesita su página. */
export interface ChatPage {
  id: string
  title: string
  pinned: boolean
  permissionMode: PermissionMode
  project: { id: string; name: string } | null
}

/** Lo que entrega la función `get_shared_chat` de la base de datos. */
export interface SharedRow {
  title: string
  updated_at: string
  messages: {
    id: string
    role: "user" | "assistant" | "system"
    parts: unknown[]
    model: string | null
    created_at: string
  }[]
}

/** Las columnas que se pueden cambiar de una conversación. */
interface ChatChanges {
  title?: string
  archived_at?: string | null
  pinned_at?: string | null
  project_id?: string | null
  permission_mode?: string
  share_id?: string | null
}

/** Las conversaciones (`chats`) de quien llama. */
export class ChatModel {
  /** `null` si no existe o es de otra persona. */
  static async find(auth: RequestAuth, id: string): Promise<ChatDetail | null> {
    const { data } = await auth.supabase
      .from("chats")
      .select("id, title, permission_mode, project_id")
      .eq("id", id)
      .eq("user_id", auth.user.id)
      .maybeSingle()
    if (!data) return null

    return {
      id: data.id,
      title: data.title,
      projectId: data.project_id,
      permissionMode: data.permission_mode as PermissionMode
    }
  }

  /** La conversación con su proyecto (página del chat). */
  static async findPage(
    auth: RequestAuth,
    id: string
  ): Promise<ChatPage | null> {
    const { data } = await auth.supabase
      .from("chats")
      .select(
        "id, title, permission_mode, pinned_at, project:projects(id, name)"
      )
      .eq("id", id)
      .eq("user_id", auth.user.id)
      .maybeSingle()
    if (!data) return null

    const { permission_mode, pinned_at, ...chat } = data
    return {
      ...chat,
      pinned: pinned_at !== null,
      permissionMode: permission_mode as PermissionMode
    }
  }

  /** Las del sidebar: primero las fijadas, sin las archivadas. */
  static async listSidebar(auth: RequestAuth): Promise<ChatSummary[]> {
    const { data } = await auth.supabase
      .from("chats")
      .select("id, title, pinned_at, project:projects(id, name)")
      .eq("user_id", auth.user.id)
      .is("archived_at", null)
      .order("pinned_at", { ascending: false, nullsFirst: false })
      .order("updated_at", { ascending: false })
      .limit(SITE.limits.chat.sidebarChats)

    return (data ?? []).map(({ pinned_at, ...chat }) => ({
      ...chat,
      pinned: pinned_at !== null
    }))
  }

  /** Las archivadas, la última archivada primero. */
  static async listArchived(auth: RequestAuth) {
    const { data } = await auth.supabase
      .from("chats")
      .select("id, title, archived_at")
      .eq("user_id", auth.user.id)
      .not("archived_at", "is", null)
      .order("archived_at", { ascending: false })

    return (data ?? []).map((chat) => ({
      id: chat.id,
      title: chat.title,
      archivedAt: chat.archived_at ?? ""
    }))
  }

  /** Las de un proyecto, la más reciente primero. */
  static async listForProject(auth: RequestAuth, projectId: string) {
    const { data } = await auth.supabase
      .from("chats")
      .select("id, title, updated_at")
      .eq("project_id", projectId)
      .eq("user_id", auth.user.id)
      .order("updated_at", { ascending: false })

    return (data ?? []).map((row) => ({
      id: row.id,
      title: row.title,
      updatedAt: row.updated_at
    }))
  }

  /** RPC `search_chats` (security invoker): título y texto de los mensajes. */
  static async search(auth: RequestAuth, query: string) {
    const { data } = await auth.supabase.rpc("search_chats", {
      p_query: query,
      p_count: SITE.limits.chat.searchResults
    })

    return (data ?? []).map((row) => ({
      id: row.id,
      title: row.title,
      projectName: row.project_name,
      snippet: row.snippet,
      archived: row.archived
    }))
  }

  /** `false` si el id ya es de otra persona (la base de datos lo rechaza). */
  static async create(
    auth: RequestAuth,
    input: {
      id: string
      title: string
      projectId: string | null
      permissionMode: PermissionMode
    }
  ): Promise<boolean> {
    const { error } = await auth.supabase.from("chats").insert({
      id: input.id,
      title: input.title,
      project_id: input.projectId,
      permission_mode: input.permissionMode === "auto" ? "auto" : "manual"
    })
    return !error
  }

  /** Cambia columnas de una conversación; `false` si falló. */
  static async update(
    auth: RequestAuth,
    id: string,
    changes: ChatChanges
  ): Promise<boolean> {
    const { error } = await auth.supabase
      .from("chats")
      .update(changes)
      .eq("id", id)
      .eq("user_id", auth.user.id)
    return !error
  }

  static async rename(
    auth: RequestAuth,
    id: string,
    title: string
  ): Promise<boolean> {
    return ChatModel.update(auth, id, { title })
  }

  /** La sube en el sidebar (orden por `updated_at`). */
  static async touch(auth: RequestAuth, id: string): Promise<void> {
    await auth.supabase
      .from("chats")
      .update({ updated_at: new Date().toISOString() })
      .eq("id", id)
      .eq("user_id", auth.user.id)
  }

  static async delete(auth: RequestAuth, id: string): Promise<boolean> {
    const { error } = await auth.supabase
      .from("chats")
      .delete()
      .eq("id", id)
      .eq("user_id", auth.user.id)
    return !error
  }

  static async deleteAll(auth: RequestAuth): Promise<boolean> {
    const { error } = await auth.supabase
      .from("chats")
      .delete()
      .eq("user_id", auth.user.id)
    return !error
  }

  static async deleteMany(auth: RequestAuth, ids: string[]): Promise<void> {
    await auth.supabase
      .from("chats")
      .delete()
      .eq("user_id", auth.user.id)
      .in("id", ids)
  }

  /** `undefined` si la conversación no existe; `null` si no se comparte. */
  static async findShareId(
    auth: RequestAuth,
    id: string
  ): Promise<string | null | undefined> {
    const { data } = await auth.supabase
      .from("chats")
      .select("share_id")
      .eq("id", id)
      .eq("user_id", auth.user.id)
      .maybeSingle()
    return data ? data.share_id : undefined
  }

  /** RPC `get_shared_chat` (security definer): solo la de ese enlace. */
  static async findShared(shareId: string): Promise<SharedRow | null> {
    // Sin sesión: la función solo entrega la conversación de ese enlace.
    const { data } = await createAnonClient().rpc("get_shared_chat", {
      p_share_id: shareId
    })
    return (data as unknown as SharedRow | null) ?? null
  }

  /** Inserta varias de una vez (importar); `false` si falló. */
  static async insertMany(
    auth: RequestAuth,
    rows: {
      id: string
      title: string
      created_at: string
      updated_at: string
    }[]
  ): Promise<boolean> {
    const { error } = await auth.supabase.from("chats").insert(rows)
    return !error
  }

  /** Todas, de la más vieja a la más nueva (exportar), por páginas. */
  static async page(auth: RequestAuth, from: number, to: number) {
    const { data } = await auth.supabase
      .from("chats")
      .select("id, title, created_at, project:projects(name)")
      .eq("user_id", auth.user.id)
      .order("created_at", { ascending: true })
      .range(from, to)
    return data
  }
}
