"use server"

import { SITE } from "@/config/site"
import { api, apiError } from "@/libs/api/server"
import { NO_SESSION } from "@/libs/session"
import { getThread, isValidId, readMessages } from "../libs/local-store"
import { shareCopy } from "../libs/work-share"
import { workUser } from "../libs/work-user"
import type { WorkShareLink } from "../types"

/**
 * Sube la copia de una conversación de Work y devuelve su enlace. Si ya se
 * compartía, la copia se reemplaza con lo de ahora y el enlace sigue igual.
 */
export async function shareWorkThread(
  threadId: string
): Promise<{ error?: string; link?: WorkShareLink }> {
  if (!isValidId(threadId)) return { error: "Conversación no válida." }
  const userId = await workUser()
  if (!userId) return { error: NO_SESSION }
  const thread = await getThread(userId, threadId)
  if (!thread) return { error: "No encontramos esa conversación." }

  const messages = shareCopy(await readMessages(userId, threadId))
  if (messages.length === 0) {
    return { error: "Todavía no hay nada que compartir." }
  }
  if (JSON.stringify(messages).length > SITE.limits.workShare.totalChars) {
    return { error: "La conversación es muy larga para compartirla." }
  }

  const result = await api
    .put<{ error?: string; shareId?: string; updatedAt?: string }>(
      `/work-shares/${threadId}`,
      { title: thread.title, messages }
    )
    .catch(apiError)
  if (!result.shareId)
    return { error: result.error ?? "No pudimos compartirla." }
  return {
    link: { shareId: result.shareId, updatedAt: result.updatedAt ?? "" }
  }
}
