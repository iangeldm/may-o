import { open as openSealed, seal } from "../server/vault"
import { CHANNEL_LABELS, type ChannelId } from "./channel"
import { deleteMeta, getMeta, setMeta } from "./links"

/*
 * Lo que cada canal necesita para conectarse. Los secretos (tokens, la
 * contraseña del correo) van sellados con la llave maestra del servidor
 * (AES-256-GCM, como las claves de las personas) en gateway.db; el resto
 * (hosts, puertos, ids) va en claro. Una variable de entorno gana siempre
 * (Docker: `WHATSAPP_TOKEN=…`).
 *
 *   mayo gateway <canal> token [nombre]     el secreto por stdin
 *   mayo gateway <canal> config [k=v …]     ver o cambiar lo demás
 */

interface Field {
  name: string
  env: string
  describe: string
  /** Para la CLI: el secreto en kebab-case (`app-secret`). */
  cli?: string
  validate?: (value: string) => string | null
  /** Solo config: el tipo. */
  type?: "string" | "number" | "boolean"
  fallback?: string | number | boolean
}

export interface ChannelSpec {
  id: ChannelId
  label: string
  secrets: Field[]
  config: Field[]
  /** Lo que tiene que estar para arrancar el canal. */
  required: string[]
}

const tokenLike = (pattern: RegExp, hint: string) => (value: string) =>
  pattern.test(value) ? null : hint

export const CHANNEL_SPECS: Record<ChannelId, ChannelSpec> = {
  telegram: {
    id: "telegram",
    label: "Telegram",
    secrets: [
      {
        name: "token",
        env: "TELEGRAM_BOT_TOKEN",
        describe: "token de @BotFather",
        validate: tokenLike(
          /^\d+:[\w-]{30,}$/,
          "Ese no parece un token de @BotFather (123456:ABC…)."
        )
      }
    ],
    config: [
      {
        name: "apiUrl",
        env: "TELEGRAM_API_URL",
        describe: "un servidor propio de la Bot API (archivos de más de 20 MB)"
      }
    ],
    required: ["token"]
  },
  whatsapp: {
    id: "whatsapp",
    label: "WhatsApp",
    secrets: [
      {
        name: "token",
        env: "WHATSAPP_TOKEN",
        describe: "token de acceso (permanente, de un usuario del sistema)"
      },
      {
        name: "appSecret",
        cli: "app-secret",
        env: "WHATSAPP_APP_SECRET",
        describe: "secreto de la app de Meta (firma X-Hub-Signature-256)"
      },
      {
        name: "verifyToken",
        cli: "verify-token",
        env: "WHATSAPP_VERIFY_TOKEN",
        describe: "lo que pones en «Verify token» al configurar el webhook",
        validate: tokenLike(
          /^\S{12,200}$/,
          "Al menos 12 caracteres, sin espacios."
        )
      }
    ],
    config: [
      {
        name: "phoneNumberId",
        env: "WHATSAPP_PHONE_NUMBER_ID",
        describe: "Phone number ID (WhatsApp > API Setup)"
      },
      {
        name: "number",
        env: "WHATSAPP_NUMBER",
        describe:
          "el número en formato internacional sin + (para el enlace wa.me)"
      },
      {
        name: "apiUrl",
        env: "WHATSAPP_API_URL",
        describe: "Graph API",
        fallback: "https://graph.facebook.com/v23.0"
      }
    ],
    required: ["token", "appSecret", "verifyToken", "phoneNumberId"]
  },
  discord: {
    id: "discord",
    label: "Discord",
    secrets: [
      {
        name: "token",
        env: "DISCORD_BOT_TOKEN",
        describe: "token del bot (Developer Portal > Bot)",
        validate: tokenLike(
          /^[\w.-]{50,}$/,
          "Ese no parece un token de bot de Discord."
        )
      }
    ],
    config: [
      {
        name: "apiUrl",
        env: "DISCORD_API_URL",
        describe: "REST de Discord",
        fallback: "https://discord.com/api/v10"
      }
    ],
    required: ["token"]
  },
  slack: {
    id: "slack",
    label: "Slack",
    secrets: [
      {
        name: "token",
        env: "SLACK_BOT_TOKEN",
        describe: "Bot User OAuth Token (xoxb-…)",
        validate: tokenLike(
          /^xoxb-[\w-]+$/,
          "El token del bot empieza con xoxb-."
        )
      },
      {
        name: "appToken",
        cli: "app-token",
        env: "SLACK_APP_TOKEN",
        describe:
          "App-Level Token con connections:write (xapp-…), para Socket Mode",
        validate: tokenLike(
          /^xapp-[\w-]+$/,
          "El token de la app empieza con xapp-."
        )
      }
    ],
    config: [
      {
        name: "apiUrl",
        env: "SLACK_API_URL",
        describe: "Web API de Slack",
        fallback: "https://slack.com/api"
      }
    ],
    required: ["token", "appToken"]
  },
  email: {
    id: "email",
    label: "Correo",
    secrets: [
      {
        name: "password",
        env: "EMAIL_PASSWORD",
        describe: "contraseña (mejor, de aplicación) del buzón"
      }
    ],
    config: [
      {
        name: "address",
        env: "EMAIL_ADDRESS",
        describe: "la dirección del agente"
      },
      {
        name: "user",
        env: "EMAIL_USER",
        describe: "usuario IMAP/SMTP (por defecto, la dirección)"
      },
      { name: "imapHost", env: "EMAIL_IMAP_HOST", describe: "servidor IMAP" },
      {
        name: "imapPort",
        env: "EMAIL_IMAP_PORT",
        describe: "puerto IMAP",
        type: "number",
        fallback: 993
      },
      {
        name: "imapSecure",
        env: "EMAIL_IMAP_SECURE",
        describe: "IMAP con TLS directo",
        type: "boolean",
        fallback: true
      },
      { name: "smtpHost", env: "EMAIL_SMTP_HOST", describe: "servidor SMTP" },
      {
        name: "smtpPort",
        env: "EMAIL_SMTP_PORT",
        describe: "puerto SMTP",
        type: "number",
        fallback: 465
      },
      {
        name: "smtpSecure",
        env: "EMAIL_SMTP_SECURE",
        describe: "SMTP con TLS directo (465); false = STARTTLS (587)",
        type: "boolean",
        fallback: true
      },
      {
        name: "pollSeconds",
        env: "EMAIL_POLL_SECONDS",
        describe: "cada cuánto se revisa el buzón además de IDLE",
        type: "number",
        fallback: 60
      },
      {
        name: "authServId",
        env: "EMAIL_AUTHSERV_ID",
        describe:
          "el nombre de tu servidor en Authentication-Results (p. ej. mx.google.com); solo esas líneas cuentan"
      },
      {
        name: "trustUnauthenticated",
        env: "EMAIL_TRUST_UNAUTHENTICATED",
        describe:
          "aceptar correos sin DKIM/DMARC válidos (NO recomendado: el remitente se falsifica fácil)",
        type: "boolean",
        fallback: false
      }
    ],
    required: ["password", "address", "imapHost", "smtpHost"]
  }
}

interface Stored {
  config: Record<string, string | number | boolean>
  secrets: Record<string, { iv: string; tag: string; data: string }>
}

const metaKey = (id: ChannelId) => `channel:${id}`

function stored(id: ChannelId): Stored {
  try {
    const raw = getMeta(metaKey(id))
    const parsed = raw ? (JSON.parse(raw) as Partial<Stored>) : {}
    return { config: parsed.config ?? {}, secrets: parsed.secrets ?? {} }
  } catch {
    return { config: {}, secrets: {} }
  }
}

function save(id: ChannelId, value: Stored) {
  setMeta(metaKey(id), JSON.stringify(value))
}

/** Un secreto del canal (entorno, o sellado). */
export function channelSecret(id: ChannelId, name: string): string | null {
  const field = CHANNEL_SPECS[id].secrets.find((item) => item.name === name)
  if (field && process.env[field.env]) return process.env[field.env]!
  // Telegram: donde lo guardaba `mayo gateway token` antes de D9.
  const sealed =
    id === "telegram" && name === "token"
      ? (() => {
          const raw = getMeta("telegramToken")
          return raw ? (JSON.parse(raw) as Stored["secrets"][string]) : null
        })()
      : stored(id).secrets[name]
  if (!sealed) return null
  try {
    return openSealed(sealed)
  } catch {
    // Otra llave maestra: hay que volver a guardarlo.
    return null
  }
}

export type ChannelConfig = Record<
  string,
  string | number | boolean | undefined
>

/** Lo que no es secreto (entorno > guardado > por defecto). */
export function channelConfig(id: ChannelId): ChannelConfig {
  const saved = stored(id).config
  const config: ChannelConfig = {}
  for (const field of CHANNEL_SPECS[id].config) {
    const env = process.env[field.env]
    const raw = env !== undefined && env !== "" ? env : saved[field.name]
    config[field.name] = raw === undefined ? field.fallback : coerce(field, raw)
  }
  return config
}

function coerce(field: Field, raw: string | number | boolean) {
  if (field.type === "number") {
    const value = Number(raw)
    if (!Number.isFinite(value)) throw new Error(`${field.name}: un número.`)
    return value
  }
  if (field.type === "boolean") {
    if (typeof raw === "boolean") return raw
    if (/^(1|true|si|sí|yes|on)$/i.test(String(raw))) return true
    if (/^(0|false|no|off)$/i.test(String(raw))) return false
    throw new Error(`${field.name}: true o false.`)
  }
  return String(raw)
}

/** Lo que falta para arrancar el canal. */
export function missingFor(id: ChannelId): string[] {
  const spec = CHANNEL_SPECS[id]
  const config = channelConfig(id)
  return spec.required.filter((name) =>
    spec.secrets.some((item) => item.name === name)
      ? !channelSecret(id, name)
      : config[name] === undefined || config[name] === ""
  )
}

export const isConfigured = (id: ChannelId) => missingFor(id).length === 0

/** ¿Hay algo guardado de este canal (aunque falte una parte)? */
export function isStarted(id: ChannelId): boolean {
  const spec = CHANNEL_SPECS[id]
  return (
    spec.secrets.some((field) => channelSecret(id, field.name)) ||
    spec.config.some(
      (field) =>
        process.env[field.env] !== undefined ||
        stored(id).config[field.name] !== undefined
    )
  )
}

function secretField(id: ChannelId, raw?: string) {
  const spec = CHANNEL_SPECS[id]
  const wanted = raw ?? "token"
  const field = spec.secrets.find(
    (item) => item.name === wanted || item.cli === wanted
  )
  if (!field) {
    throw new Error(
      `${spec.label} guarda: ${spec.secrets.map((item) => item.cli ?? item.name).join(", ")}.`
    )
  }
  return field
}

/** Guarda un secreto sellado. */
export function saveChannelSecret(id: ChannelId, value: string, name?: string) {
  const field = secretField(id, name)
  const clean = value.trim()
  if (!clean) throw new Error("Vacío.")
  const problem = field.validate?.(clean)
  if (problem) throw new Error(problem)
  if (id === "telegram" && field.name === "token") {
    setMeta("telegramToken", JSON.stringify(seal(clean)))
    return field
  }
  const current = stored(id)
  current.secrets[field.name] = seal(clean)
  save(id, current)
  return field
}

/** Cambia la configuración (`clave=` vacío la borra). */
export function saveChannelConfig(
  id: ChannelId,
  changes: Record<string, string>
): ChannelConfig {
  const spec = CHANNEL_SPECS[id]
  const current = stored(id)
  for (const [key, raw] of Object.entries(changes)) {
    const field = spec.config.find(
      (item) => item.name.toLowerCase() === key.toLowerCase()
    )
    if (!field) {
      throw new Error(
        `${spec.label} no tiene «${key}». Tiene: ${spec.config.map((item) => item.name).join(", ")}.`
      )
    }
    if (raw === "") delete current.config[field.name]
    else current.config[field.name] = coerce(field, raw)
  }
  save(id, current)
  return channelConfig(id)
}

/** Olvida todo lo guardado de un canal. */
export function forgetChannel(id: ChannelId) {
  deleteMeta(metaKey(id))
  if (id === "telegram") deleteMeta("telegramToken")
}

/** Para `mayo gateway <canal> config`: lo que hay (nunca los secretos). */
export function describeChannel(id: ChannelId): string {
  const spec = CHANNEL_SPECS[id]
  const config = channelConfig(id)
  const missing = missingFor(id)
  return [
    `${CHANNEL_LABELS[id]}: ${missing.length ? `falta ${missing.join(", ")}` : "listo"}`,
    ...spec.secrets.map(
      (field) =>
        `  ${field.cli ?? field.name} (secreto): ${channelSecret(id, field.name) ? "guardado" : "—"}${process.env[field.env] ? ` (de ${field.env})` : ""} · ${field.describe}`
    ),
    ...spec.config.map(
      (field) =>
        `  ${field.name} = ${config[field.name] ?? "—"}${process.env[field.env] ? ` (de ${field.env})` : ""} · ${field.describe}`
    )
  ].join("\n")
}
