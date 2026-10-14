import { api } from "@/libs/api"
import type { ChatSearchResult } from "../types"

/** Busca en el título y en el texto de los mensajes (también en las archivadas). */
export async function searchChats(query: string): Promise<ChatSearchResult[]> {
  if (!query.trim()) return []
  return api
    .get<ChatSearchResult[]>("/chats/search", { query: { q: query } })
    .catch(() => [])
}
