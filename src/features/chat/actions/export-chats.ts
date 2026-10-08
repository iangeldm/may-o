"use server"

import { api } from "@/libs/api/server"
import type { PlainChat } from "../types"

/** Todas tus conversaciones en texto (sin adjuntos ni herramientas), para descargar. */
export async function exportChats(): Promise<PlainChat[]> {
  return api.get<PlainChat[]>("/chats/export").catch(() => [])
}
