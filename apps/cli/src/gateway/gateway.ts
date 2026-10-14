import type { ModelResolver } from "../models"
import type { UserSpace } from "../server/space"
import type { Channel } from "./channel"
import { ChannelGateway } from "./core"
import {
  type TelegramBot,
  TelegramChannel,
  type TgCallback,
  type TgMessage
} from "./telegram"
import type { Transcriber } from "./voice"

/*
 * `mayo gateway` con Telegram (y, desde D9, los demás canales): el núcleo
 * está en core.ts y cada plataforma es un adaptador (telegram.ts,
 * whatsapp.ts, discord.ts, slack.ts, email.ts). Esta clase es la forma de
 * antes: un bot de Telegram, más los canales que se le sumen.
 */

export interface GatewayOptions {
  /** El bot de Telegram (opcional si hay otros canales). */
  bot?: TelegramBot
  /** Los demás canales (WhatsApp, Discord, Slack, correo). */
  channels?: Channel[]
  /** Pruebas: el modelo de cada persona. */
  resolver?: (space: UserSpace) => ModelResolver
  transcribe?: Transcriber
  /** A quien no está unido: una respuesta corta o silencio. */
  unknown?: "reply" | "ignore"
  /** Cada cuánto se miran los trabajos programados (0 = nunca). */
  jobsEveryMs?: number
  /** Cada cuánto se entrega la bandeja de salida (0 = nunca). */
  outboxEveryMs?: number
}

export class Gateway extends ChannelGateway {
  readonly telegram: TelegramChannel | null

  constructor(options: GatewayOptions) {
    const telegram = options.bot ? new TelegramChannel(options.bot) : null
    super({
      ...options,
      channels: [...(telegram ? [telegram] : []), ...(options.channels ?? [])]
    })
    this.telegram = telegram
  }

  /** Una actualización de Telegram (también la usan las pruebas). */
  async handle(message?: TgMessage, callback?: TgCallback) {
    const telegram = this.telegram
    if (!telegram) return
    return telegram.dispatch(
      {
        message: (inbound) => this.onInbound(telegram, inbound),
        press: (press) => this.onPress(telegram, press)
      },
      message,
      callback
    )
  }
}
