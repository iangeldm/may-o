"use server"

import { remoteJson } from "../libs/remote-client"
import { remoteFailure } from "../libs/remote-result"
import type { TelegramPairing } from "../types"

/** Un código nuevo para unir tu Telegram al bot del servidor (y su enlace para el QR). */
export async function pairRemoteTelegram(): Promise<
  { pairing: TelegramPairing } | { error: string }
> {
  return remoteJson<TelegramPairing>("/v1/telegram/pair", { method: "POST" })
    .then((pairing) => ({ pairing }))
    .catch(remoteFailure)
}
