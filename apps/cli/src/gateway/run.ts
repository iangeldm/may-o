import { log } from "../logs"
import { prepareSandbox } from "../server/sandbox"
import { listUsers } from "../server/users"
import {
  CHANNEL_IDS,
  CHANNEL_LABELS,
  type Channel,
  type ChannelId
} from "./channel"
import { DiscordChannel } from "./discord"
import { EmailChannel, ImapSmtpMailbox } from "./email"
import { Gateway } from "./gateway"
import {
  channelConfig,
  channelSecret,
  isStarted,
  missingFor,
  saveChannelSecret
} from "./settings"
import { SlackChannel } from "./slack"
import { TelegramBot } from "./telegram"
import { WhatsAppChannel } from "./whatsapp"

/*
 * `mayo gateway`: arranca todos los canales configurados del servidor en un
 * solo proceso (como `hermes gateway`). Los secretos salen del entorno o de
 * lo guardado con `mayo gateway <canal> token` (sellado con la llave
 * maestra); el resto, de `mayo gateway <canal> config`.
 */

/** `mayo gateway token`: el de Telegram (la forma de antes). */
export function saveBotToken(token: string) {
  saveChannelSecret("telegram", token)
}

const text = (value: unknown) => (value === undefined ? "" : String(value))

/** Los canales listos para arrancar (y lo que le falta a los empezados). */
export function configuredChannels(only?: ChannelId[]) {
  let telegram: TelegramBot | null = null
  const channels: Channel[] = []
  const incomplete: string[] = []
  for (const id of CHANNEL_IDS) {
    if (only && !only.includes(id)) continue
    const missing = missingFor(id)
    if (missing.length) {
      if (isStarted(id) || only) {
        incomplete.push(`${CHANNEL_LABELS[id]}: falta ${missing.join(", ")}`)
      }
      continue
    }
    const config = channelConfig(id)
    const secret = (name: string) => channelSecret(id, name)!
    switch (id) {
      case "telegram":
        telegram = new TelegramBot(
          secret("token"),
          text(config.apiUrl) || undefined
        )
        break
      case "whatsapp":
        channels.push(
          new WhatsAppChannel({
            token: secret("token"),
            phoneNumberId: text(config.phoneNumberId),
            apiUrl: text(config.apiUrl),
            number: text(config.number) || undefined
          })
        )
        break
      case "discord":
        channels.push(
          new DiscordChannel({
            token: secret("token"),
            apiUrl: text(config.apiUrl)
          })
        )
        break
      case "slack":
        channels.push(
          new SlackChannel({
            token: secret("token"),
            appToken: secret("appToken"),
            apiUrl: text(config.apiUrl)
          })
        )
        break
      case "email": {
        const address = text(config.address)
        channels.push(
          new EmailChannel({
            address,
            pollSeconds: Number(config.pollSeconds ?? 60),
            authServId: text(config.authServId) || undefined,
            trustUnauthenticated: config.trustUnauthenticated === true,
            mailbox: new ImapSmtpMailbox({
              address,
              user: text(config.user) || address,
              password: secret("password"),
              imapHost: text(config.imapHost),
              imapPort: Number(config.imapPort ?? 993),
              imapSecure: config.imapSecure !== false,
              smtpHost: text(config.smtpHost),
              smtpPort: Number(config.smtpPort ?? 465),
              smtpSecure: config.smtpSecure !== false
            })
          })
        )
        break
      }
    }
  }
  return { telegram, channels, incomplete }
}

export async function runGateway(options: {
  unknown?: "reply" | "ignore"
  only?: ChannelId[]
}) {
  if (listUsers().length === 0) {
    throw new Error(
      "No hay nadie en este servidor: mayo users add <nombre> --admin"
    )
  }
  const { telegram, channels, incomplete } = configuredChannels(options.only)
  for (const line of incomplete) {
    process.stderr.write(`mayo gateway: ${line}\n`)
    log("gateway", "warn", line)
  }
  if (!telegram && channels.length === 0) {
    throw new Error(
      [
        "No hay ningún canal configurado. Por ejemplo:",
        "  echo TOKEN | mayo gateway token            (Telegram, de @BotFather)",
        "  echo TOKEN | mayo gateway discord token",
        "  mayo gateway status                       (qué falta de cada uno)"
      ].join("\n")
    )
  }
  // La terminal de las invitadas (Docker) también desde el chat; `serve` limpia los viejos.
  await prepareSandbox()
  const gateway = new Gateway({
    bot: telegram ?? undefined,
    channels,
    unknown: options.unknown
  })
  const { started, failed } = await gateway.start()
  for (const item of failed) {
    process.stderr.write(
      `mayo gateway: ${item.channel.label} no arrancó: ${item.error}\n`
    )
    log("gateway", "error", `${item.channel.label} no arrancó: ${item.error}`)
  }
  if (started.length === 0) throw new Error("Ningún canal pudo arrancar.")
  log(
    "gateway",
    "info",
    `arrancó: ${started.map((item) => item.channel.label).join(", ")}`
  )
  process.stdout.write(
    [
      `mayo gateway escuchando: ${started.map((item) => `${item.channel.label} (${item.name})`).join(", ")}.`,
      "Cada persona pide su código (POST /v1/channels/<canal>/pair) y se lo manda al bot.",
      ""
    ].join("\n")
  )
  await new Promise<void>((resolve) => {
    const stop = () => {
      gateway.stop()
      log("gateway", "info", "se detuvo")
      resolve()
    }
    process.once("SIGINT", stop)
    process.once("SIGTERM", stop)
  })
}
