import { CHANNEL_IDS, type ChannelId, isChannelId } from "./channel"
import { runGateway, saveBotToken } from "./run"
import {
  CHANNEL_SPECS,
  describeChannel,
  forgetChannel,
  saveChannelConfig,
  saveChannelSecret
} from "./settings"

/*
 * `mayo gateway …`:
 *
 *   mayo gateway                         arranca todos los canales listos
 *   mayo gateway telegram discord        solo esos
 *   mayo gateway status                  qué tiene y qué le falta a cada uno
 *   mayo gateway token                   (Telegram, como antes) el token por stdin
 *   mayo gateway <canal> token [nombre]  un secreto por stdin (sellado)
 *   mayo gateway <canal> config [k=v …]  ver o cambiar lo demás (k= lo borra)
 *   mayo gateway <canal> forget          olvida todo lo de ese canal
 */

export const GATEWAY_HELP = `mayo gateway                         arranca los canales listos (Telegram, WhatsApp, Discord, Slack, correo)
mayo gateway status                  qué falta de cada canal
mayo gateway <canal> token [nombre]  guarda un secreto (por stdin, cifrado)
mayo gateway <canal> config [k=v …]  ver o cambiar su configuración
mayo gateway <canal> forget          olvida ese canal`

export async function gatewayCommand(
  args: string[],
  options: { quiet?: boolean; readStdin: () => Promise<string | null> }
): Promise<number> {
  const [first, action, ...rest] = args
  const out = (text: string) => {
    process.stdout.write(`${text}\n`)
    return 0
  }
  const fail = (text: string) => {
    process.stderr.write(`${text}\n`)
    return 1
  }

  if (first === "token") {
    const token = (await options.readStdin())?.trim()
    if (!token) return fail("Pega el token: echo TOKEN | mayo gateway token")
    saveBotToken(token)
    return out("Token del bot de Telegram guardado (cifrado).")
  }
  if (first === "status") {
    return out(CHANNEL_IDS.map((id) => describeChannel(id)).join("\n\n"))
  }
  if (first === "help") return out(GATEWAY_HELP)

  if (first && isChannelId(first) && action) {
    const id: ChannelId = first
    const spec = CHANNEL_SPECS[id]
    switch (action) {
      case "token": {
        const value = (await options.readStdin())?.trim()
        if (!value) {
          return fail(
            `Pega el secreto: echo VALOR | mayo gateway ${id} token ${rest[0] ?? ""}`.trim()
          )
        }
        const field = saveChannelSecret(id, value, rest[0])
        return out(
          `${spec.label}: ${field.cli ?? field.name} guardado (cifrado).`
        )
      }
      case "config": {
        if (rest.length) {
          const changes: Record<string, string> = {}
          for (const pair of rest) {
            const at = pair.indexOf("=")
            if (at <= 0) return fail(`«${pair}»: usa clave=valor.`)
            changes[pair.slice(0, at)] = pair.slice(at + 1)
          }
          saveChannelConfig(id, changes)
        }
        return out(describeChannel(id))
      }
      case "forget":
        forgetChannel(id)
        return out(`${spec.label}: olvidado.`)
      default:
        return fail(GATEWAY_HELP)
    }
  }

  // Arrancar (todos, o los nombrados).
  const only = args.filter(isChannelId)
  if (args.some((arg) => !isChannelId(arg))) return fail(GATEWAY_HELP)
  await runGateway({
    unknown: options.quiet ? "ignore" : "reply",
    only: only.length ? only : undefined
  })
  return 0
}
