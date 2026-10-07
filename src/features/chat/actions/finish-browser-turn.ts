"use server"

import { recordUsage } from "@/libs/ai/server/record-usage"
import { getSession } from "@/libs/supabase/session"
import { hasContent } from "../libs/messages"
import type { ChatMessage } from "../types"
import { saveMessage } from "./save-message"

/** Guarda la respuesta que escribió un modelo del navegador y su uso (gratis). */
export async function finishBrowserTurn(
  chatId: string,
  answer: ChatMessage
): Promise<void> {
  const { user } = await getSession()
  if (!user || answer.role !== "assistant" || !hasContent(answer)) return

  await saveMessage(chatId, answer)
  await recordUsage(answer.metadata?.model ?? "browser", {
    usage: answer.metadata?.usage,
    cost: 0
  })
}
