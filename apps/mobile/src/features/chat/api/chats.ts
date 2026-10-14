import type { ChatProject, ChatSummary } from "@/features/shell/types"
import type { ModelInfo } from "@/libs/ai/models"
import { api, apiError } from "@/libs/api"
import type { ActionResult } from "@/types/action-result"
import type { ChatDetail, ChatMessage } from "../types"

/*
 * Las conversaciones: las mismas rutas de May-O Server que usan la web y el
 * escritorio (/api/chats), con los mismos mensajes.
 */

/** Las conversaciones del sidebar: primero las fijadas, sin las archivadas. */
export async function getChats(): Promise<ChatSummary[]> {
  return api.get<ChatSummary[]>("/chats").catch(() => [])
}

/** Los modelos de todas las claves del usuario. `failed`: proveedores que no respondieron. */
export async function getModels(): Promise<{
  models: ModelInfo[]
  failed: string[]
}> {
  return api
    .get<{ models: ModelInfo[]; failed: string[] }>("/models")
    .catch(() => ({ models: [], failed: [] }))
}

/** Nombre e id de cada proyecto, del más reciente al más viejo. */
export async function getProjectList(): Promise<ChatProject[]> {
  return api.get<ChatProject[]>("/projects/names").catch(() => [])
}

/** Una conversación del usuario, o `null` si no existe o es de otra persona. */
export async function getChat(id: string): Promise<ChatDetail | null> {
  return api.get<ChatDetail | null>(`/chats/${id}`).catch(() => null)
}

/** Los mensajes de una conversación, en orden y con los adjuntos firmados. */
export async function getMessages(chatId: string): Promise<ChatMessage[]> {
  return api.get<ChatMessage[]>(`/chats/${chatId}/messages`).catch(() => [])
}

/** El nombre de una conversación. */
export async function renameChat(
  chatId: string,
  title: string
): Promise<ActionResult> {
  return api.patch<ActionResult>(`/chats/${chatId}`, { title }).catch(apiError)
}

/** Fija una conversación arriba del sidebar (o la suelta con `false`). */
export async function pinChat(
  chatId: string,
  pinned: boolean
): Promise<ActionResult> {
  return api
    .post<ActionResult>(`/chats/${chatId}/pin`, { value: pinned })
    .catch(apiError)
}

/** Saca una conversación del sidebar sin borrarla (o la devuelve con `false`). */
export async function archiveChat(
  chatId: string,
  archived: boolean
): Promise<ActionResult> {
  return api
    .post<ActionResult>(`/chats/${chatId}/archive`, { value: archived })
    .catch(apiError)
}

/** Borra una conversación con sus adjuntos (los mensajes se borran en cascada). */
export async function deleteChat(chatId: string): Promise<ActionResult> {
  return api.delete<ActionResult>(`/chats/${chatId}`).catch(apiError)
}

/** Mueve una conversación a un proyecto (`null` = fuera de los proyectos). */
export async function moveChatToProject(
  chatId: string,
  projectId: string | null
): Promise<ActionResult> {
  return api
    .post<ActionResult>(`/chats/${chatId}/move`, { projectId })
    .catch(apiError)
}
