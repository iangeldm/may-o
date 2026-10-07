import { SITE } from "@/config/site"
import type { ChatProject, ChatSummary } from "@/features/shell/types"
import { NO_SESSION, getSession } from "@/libs/supabase/session"
import type { ActionResult } from "@/types/action-result"
import type { ChatDetail, ChatMessage, PermissionMode } from "../types"

/*
 * Las acciones de conversaciones de la web (may-o/src/features/chat/actions),
 * mismas consultas y mensajes, contra Supabase directo (RLS: solo las tuyas).
 */

const { bucket: BUCKET, prefix: PREFIX, signedUrlSeconds } = SITE.storage

/** Las conversaciones del sidebar: primero las fijadas, sin las archivadas. */
export async function getChats(): Promise<ChatSummary[]> {
  const { supabase, user } = await getSession()
  if (!user) return []

  const { data } = await supabase
    .from("chats")
    .select("id, title, pinned_at, project:projects(id, name)")
    .eq("user_id", user.id)
    .is("archived_at", null)
    .order("pinned_at", { ascending: false, nullsFirst: false })
    .order("updated_at", { ascending: false })
    .limit(SITE.limits.chat.sidebarChats)

  return (data ?? []).map(({ pinned_at, ...chat }) => ({
    ...chat,
    pinned: pinned_at !== null
  }))
}

/** Nombre e id de cada proyecto, del más reciente al más viejo. */
export async function getProjectList(): Promise<ChatProject[]> {
  const { supabase, user } = await getSession()
  if (!user) return []

  const { data } = await supabase
    .from("projects")
    .select("id, name")
    .eq("user_id", user.id)
    .order("updated_at", { ascending: false })

  return data ?? []
}

/** Una conversación del usuario, o `null` si no existe o es de otra persona. */
export async function getChat(id: string): Promise<ChatDetail | null> {
  const { supabase, user } = await getSession()
  if (!user) return null

  const { data } = await supabase
    .from("chats")
    .select("id, title, permission_mode, pinned_at, project:projects(id, name)")
    .eq("id", id)
    .eq("user_id", user.id)
    .maybeSingle()

  if (!data) return null
  const { permission_mode, pinned_at, ...chat } = data
  return {
    ...chat,
    pinned: pinned_at !== null,
    permissionMode: permission_mode as PermissionMode
  }
}

/** Los mensajes de una conversación, en orden y con los adjuntos firmados. */
export async function getMessages(chatId: string): Promise<ChatMessage[]> {
  const { supabase, user } = await getSession()
  if (!user) return []

  const { data } = await supabase
    .from("messages")
    .select("id, role, parts, metadata, created_at")
    .eq("chat_id", chatId)
    .eq("user_id", user.id)
    .order("created_at", { ascending: true })

  const messages: ChatMessage[] = (data ?? []).map((row) => ({
    id: row.id,
    role: row.role as ChatMessage["role"],
    parts: row.parts as ChatMessage["parts"],
    metadata: {
      ...(row.metadata as ChatMessage["metadata"]),
      createdAt: row.created_at
    }
  }))

  // Cada "storage:<ruta>" pasa a una URL firmada temporal.
  return Promise.all(
    messages.map(async (message) => ({
      ...message,
      parts: await Promise.all(
        message.parts.map(async (part) => {
          if (part.type !== "file" || !part.url.startsWith(PREFIX)) return part
          const { data: signed } = await supabase.storage
            .from(BUCKET)
            .createSignedUrl(part.url.slice(PREFIX.length), signedUrlSeconds)
          return { ...part, url: signed?.signedUrl ?? "" }
        })
      )
    }))
  )
}

/** El nombre de una conversación. */
export async function renameChat(
  chatId: string,
  title: string
): Promise<ActionResult> {
  const name = title.trim().slice(0, SITE.limits.chat.renameLength)
  if (!name) return { error: "Escribe un nombre." }

  const { supabase, user } = await getSession()
  if (!user) return { error: NO_SESSION }

  const { error } = await supabase
    .from("chats")
    .update({ title: name })
    .eq("id", chatId)
    .eq("user_id", user.id)
  if (error) return { error: "No pudimos cambiar el nombre." }
  return {}
}

/** Fija una conversación arriba del sidebar (o la suelta con `false`). */
export async function pinChat(
  chatId: string,
  pinned: boolean
): Promise<ActionResult> {
  const { supabase, user } = await getSession()
  if (!user) return { error: NO_SESSION }

  const { error } = await supabase
    .from("chats")
    .update({ pinned_at: pinned ? new Date().toISOString() : null })
    .eq("id", chatId)
    .eq("user_id", user.id)
  if (error) return { error: "No pudimos fijar la conversación." }
  return {}
}

/** Saca una conversación del sidebar sin borrarla (o la devuelve con `false`). */
export async function archiveChat(
  chatId: string,
  archived: boolean
): Promise<ActionResult> {
  const { supabase, user } = await getSession()
  if (!user) return { error: NO_SESSION }

  // Al archivarla deja de estar fijada: si vuelve, vuelve como una más.
  const { error } = await supabase
    .from("chats")
    .update(
      archived
        ? { archived_at: new Date().toISOString(), pinned_at: null }
        : { archived_at: null }
    )
    .eq("id", chatId)
    .eq("user_id", user.id)
  if (error) return { error: "No pudimos archivar la conversación." }
  return {}
}

/** Borra una conversación con sus adjuntos (los mensajes se borran en cascada). */
export async function deleteChat(chatId: string): Promise<ActionResult> {
  const { supabase, user } = await getSession()
  if (!user) return { error: NO_SESSION }

  const folder = `${user.id}/${chatId}`
  const { data: files } = await supabase.storage.from(BUCKET).list(folder)
  if (files?.length) {
    await supabase.storage
      .from(BUCKET)
      .remove(files.map((file) => `${folder}/${file.name}`))
  }

  const { error } = await supabase
    .from("chats")
    .delete()
    .eq("id", chatId)
    .eq("user_id", user.id)
  if (error) return { error: "No pudimos borrar la conversación." }
  return {}
}

/** Mueve una conversación a un proyecto (`null` = fuera de los proyectos). */
export async function moveChatToProject(
  chatId: string,
  projectId: string | null
): Promise<ActionResult> {
  const { supabase, user } = await getSession()
  if (!user) return { error: NO_SESSION }

  if (projectId) {
    const { data: project } = await supabase
      .from("projects")
      .select("id")
      .eq("id", projectId)
      .eq("user_id", user.id)
      .maybeSingle()
    if (!project) return { error: "Ese proyecto ya no existe." }
  }

  const { error } = await supabase
    .from("chats")
    .update({ project_id: projectId })
    .eq("id", chatId)
    .eq("user_id", user.id)
  if (error) return { error: "No pudimos mover la conversación." }
  return {}
}
