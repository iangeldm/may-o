"use server"

import { remoteJson } from "../libs/remote-client"
import { remoteFailure } from "../libs/remote-result"

/** Desune todos tus chats de Telegram del bot del servidor. */
export async function unlinkRemoteTelegram(): Promise<{ error?: string }> {
  return remoteJson("/v1/telegram", { method: "DELETE" })
    .then(() => ({}))
    .catch(remoteFailure)
}
