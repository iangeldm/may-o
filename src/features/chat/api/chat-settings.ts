import { api, apiError } from "@/libs/api"
import type { ActionResult } from "@/types/action-result"
import type { PermissionMode } from "../types"

/*
 * Permisos y enlace público de una conversación (May-O Server: /api/chats/:id
 * /permission y /share), con los mismos mensajes que la web.
 */

/**
 * Cambia el modo de permisos de una conversación. Si aún no existe (nueva),
 * no hace nada: el modo viaja con el primer mensaje.
 */
export async function setPermissionMode(
  chatId: string,
  mode: PermissionMode
): Promise<ActionResult> {
  return api
    .post<ActionResult>(`/chats/${chatId}/permission`, { mode })
    .catch(apiError)
}

/** El id del enlace público de una conversación, o `null` si no se comparte. */
export async function getChatShare(chatId: string): Promise<string | null> {
  return api
    .get<{ shareId: string | null }>(`/chats/${chatId}/share`)
    .then((result) => result.shareId)
    .catch(() => null)
}

/** Crea el enlace público de una conversación (o devuelve el que ya tiene). */
export async function shareChat(
  chatId: string
): Promise<{ error?: string; shareId?: string }> {
  return api
    .post<{ error?: string; shareId?: string }>(`/chats/${chatId}/share`)
    .catch(apiError)
}

/** Corta el enlace público: quien lo tenga ya no ve la conversación. */
export async function unshareChat(chatId: string): Promise<ActionResult> {
  return api.delete<ActionResult>(`/chats/${chatId}/share`).catch(apiError)
}
