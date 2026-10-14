import "server-only"
import type { ChatMessage } from "@/features/chat"
import type { RemoteMe, RemoteThread } from "../types"
import { remoteJson } from "./remote-client"
import { isRemoteId } from "./remote-ids"

/** Tus conversaciones del servidor, la más reciente primero. */
export async function listRemoteThreads(): Promise<RemoteThread[]> {
  return remoteJson<RemoteThread[]>("/v1/threads")
}

/** Quién eres en el servidor y tus ajustes (el modelo). */
export async function getRemoteMe(): Promise<RemoteMe> {
  return remoteJson<RemoteMe>("/v1/me")
}

/** Una conversación con sus mensajes; `null` si no existe. */
export async function getRemoteThread(id: string): Promise<{
  thread: RemoteThread
  messages: ChatMessage[]
  running: boolean
} | null> {
  if (!isRemoteId(id)) return null
  return remoteJson<{
    thread: RemoteThread
    messages: ChatMessage[]
    running: boolean
  }>(`/v1/threads/${id}`).catch((error: { status?: number }) => {
    if (error.status === 404) return null
    throw error
  })
}
