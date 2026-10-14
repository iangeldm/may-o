"use server"

import { api } from "@/libs/api/server"
import type { ChatMessage } from "../types"

/** Guarda la respuesta que escribió un modelo del navegador y su uso (gratis). */
export async function finishBrowserTurn(
  chatId: string,
  answer: ChatMessage
): Promise<void> {
  await api
    .post("/chats/browser-turn/finish", { chatId, message: answer })
    .catch(() => undefined)
}
