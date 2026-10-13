import { listUsers } from "../server/users"
import { open, seal } from "../server/vault"
import { Gateway } from "./gateway"
import { getMeta, setMeta } from "./links"
import { TelegramBot } from "./telegram"

/*
 * `mayo gateway`: arranca el bot de Telegram del servidor. El token sale de
 * TELEGRAM_BOT_TOKEN o del que guardaste con `mayo gateway token` (cifrado
 * con la llave maestra del servidor, como las claves de las personas).
 */

export function saveBotToken(token: string) {
  if (!/^\d+:[\w-]{30,}$/.test(token)) {
    throw new Error("Ese no parece un token de @BotFather (123456:ABC…).")
  }
  setMeta("telegramToken", JSON.stringify(seal(token)))
}

function botToken(): string | null {
  if (process.env.TELEGRAM_BOT_TOKEN) return process.env.TELEGRAM_BOT_TOKEN
  const sealed = getMeta("telegramToken")
  return sealed ? open(JSON.parse(sealed)) : null
}

export async function runGateway(options: { unknown?: "reply" | "ignore" }) {
  if (listUsers().length === 0) {
    throw new Error(
      "No hay nadie en este servidor: mayo users add <nombre> --admin"
    )
  }
  const token = botToken()
  if (!token) {
    throw new Error(
      "Falta el token del bot: habla con @BotFather (/newbot) y guárdalo con `mayo gateway token` (o TELEGRAM_BOT_TOKEN)."
    )
  }
  const gateway = new Gateway({
    // TELEGRAM_API_URL: un servidor propio de la Bot API (archivos de más de 20 MB).
    bot: new TelegramBot(token, process.env.TELEGRAM_API_URL || undefined),
    unknown: options.unknown
  })
  const me = await gateway.start()
  process.stdout.write(
    [
      `mayo gateway: @${me.username} escuchando (Telegram).`,
      "Cada persona pide su código (POST /v1/telegram/pair) y le escribe /start CODIGO al bot.",
      ""
    ].join("\n")
  )
  await new Promise<void>((resolve) => {
    const stop = () => {
      gateway.stop()
      resolve()
    }
    process.once("SIGINT", stop)
    process.once("SIGTERM", stop)
  })
}
