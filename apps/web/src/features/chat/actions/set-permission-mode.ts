"use server"

import { api, apiError } from "@/libs/api/server"
import type { ActionResult } from "@/types/action-result"
import type { PermissionMode } from "../types"

/**
 * Cambia el modo de permisos de una conversación. Si aún no existe (nueva),
 * no hace nada: el modo viaja con el primer mensaje.
 */
export async function setPermissionMode(
  chatId: string,
  mode: PermissionMode
): Promise<ActionResult> {
  const result = await api
    .post<ActionResult>(`/chats/${chatId}/permission`, { mode })
    .catch(apiError)
  return result
}
