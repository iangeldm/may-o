"use server"

import { api } from "@/libs/api/server"
import type { ChatSearchResult } from "../types"

/** Busca en el título y en el texto de los mensajes (también en las archivadas). */
export async function searchChats(query: string): Promise<ChatSearchResult[]> {
  return api
    .get<ChatSearchResult[]>("/chats/search", { query: { q: query } })
    .catch(() => [])
}
