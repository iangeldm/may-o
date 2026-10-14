"use server"

import { remoteJson } from "../libs/remote-client"
import type { TelegramStatus } from "../types"

/** El bot del servidor y tus chats de Telegram unidos (`null` si no responde). */
export async function getRemoteTelegram(): Promise<TelegramStatus | null> {
  return remoteJson<TelegramStatus>("/v1/telegram").catch(() => null)
}
