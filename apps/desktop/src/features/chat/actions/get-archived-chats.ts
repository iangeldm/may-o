"use server"

import { api } from "@/libs/api/server"
import type { ArchivedChat } from "../types"

/** Las conversaciones archivadas, la última archivada primero. */
export async function getArchivedChats(): Promise<ArchivedChat[]> {
  return api.get<ArchivedChat[]>("/chats/archived").catch(() => [])
}
