"use server"

import type { ChatSummary } from "@/features/shell"
import { api } from "@/libs/api/server"

/** Las conversaciones del sidebar: primero las fijadas, sin las archivadas. */
export async function getChats(): Promise<ChatSummary[]> {
  return api.get<ChatSummary[]>("/chats").catch(() => [])
}
