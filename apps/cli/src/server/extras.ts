import { timingSafeEqual } from "node:crypto"
import type { IncomingMessage, ServerResponse } from "node:http"
import { z } from "zod"
import {
  CHANNEL_IDS,
  CHANNEL_LABELS,
  type ChannelId,
  isChannelId
} from "../gateway/channel"
import {
  channelLinksOf,
  createPairing,
  getMeta,
  pushInbox,
  unlinkUser
} from "../gateway/links"
import { channelSecret } from "../gateway/settings"
import { verifyMetaSignature } from "../gateway/whatsapp"
import type { ModelResolver } from "../models"
import {
  createHook,
  deleteHook,
  findHook,
  hooksOf,
  publicHook,
  runHook,
  verifyHookSignature
} from "./hooks"
import { OpenAiError, chatCompletion, listModels } from "./openai"
import type { UserSpace } from "./space"

/*
 * Las rutas de D9 en `mayo serve` (api.ts las llama antes que las suyas):
 *
 * Sin token (cada una con su propia firma):
 *   GET|POST /v1/whatsapp/webhook        Meta: verificación y mensajes (X-Hub-Signature-256)
 *   POST     /v1/hooks/:id               un webhook entrante (HMAC con su secreto)
 *
 * Con el token de la persona:
 *   GET  /v1/models · POST /v1/chat/completions      API compatible con OpenAI
 *   GET|POST /v1/hooks · DELETE /v1/hooks/:id         sus webhooks
 *   GET  /v1/channels                                 canales del servidor y sus cuentas unidas
 *   POST /v1/channels/:canal/pair  (o /v1/:canal/pair) código para unir esa cuenta
 *   GET|DELETE /v1/channels/:canal (o /v1/:canal)     sus cuentas de ese canal / desunirlas
 */

const MAX_BODY = 1_000_000
const HOOK_RUNS_PER_MINUTE = 30
const HOOK_QUEUE = 5
const TURNS_PER_PERSON = 3

class RouteError extends Error {
  constructor(
    readonly status: number,
    message: string
  ) {
    super(message)
  }
}

export interface ExtrasOptions {
  resolver?: (space: UserSpace) => ModelResolver
}

export function createExtras(options: ExtrasOptions = {}) {
  const resolverOf = (space: UserSpace) =>
    options.resolver?.(space) ?? space.resolve
  const hits = new Map<string, { count: number; since: number }>()
  const limited = (key: string, max: number) => {
    const now = Date.now()
    const entry = hits.get(key)
    if (!entry || now - entry.since > 60_000) {
      hits.set(key, { count: 1, since: now })
      return false
    }
    entry.count += 1
    return entry.count > max
  }
  /** Una cola por webhook: de a un turno, hasta 5 esperando. */
  const queues = new Map<string, { tail: Promise<unknown>; size: number }>()
  const deliveries = new Set<string>()
  /** Turnos de la API de OpenAI en curso (por persona y por conversación). */
  const running = new Map<string, string>()

  /** Lo que no lleva el token de una persona. */
  async function publicRoute(
    req: IncomingMessage,
    res: ServerResponse,
    url: URL,
    method: string
  ): Promise<boolean> {
    const parts = url.pathname.split("/").filter(Boolean)
    if (url.pathname === "/v1/whatsapp/webhook") {
      return guard(res, () => whatsappWebhook(req, res, url, method))
    }
    if (parts[1] === "hooks" && parts.length === 3 && method === "POST") {
      return guard(res, () => incomingHook(req, res, parts[2]))
    }
    return false
  }

  /** Lo de una persona ya autenticada. */
  async function personRoute(
    req: IncomingMessage,
    res: ServerResponse,
    url: URL,
    method: string,
    space: UserSpace
  ): Promise<boolean> {
    const parts = url.pathname.split("/").filter(Boolean)

    // --- API compatible con OpenAI -------------------------------------------
    if (url.pathname === "/v1/models" && method === "GET") {
      json(res, 200, listModels(space))
      return true
    }
    if (url.pathname === "/v1/chat/completions" && method === "POST") {
      try {
        await chatCompletion(req, res, await readJson(req), {
          space,
          resolve: resolverOf(space),
          begin: (threadId) => {
            if ([...running.keys()].includes(threadId)) {
              throw new OpenAiError(
                409,
                "Esa conversación ya está respondiendo."
              )
            }
            const mine = [...running.values()].filter(
              (id) => id === space.user.id
            )
            if (mine.length >= TURNS_PER_PERSON) {
              throw new OpenAiError(
                429,
                "Tienes demasiadas respuestas en curso.",
                "rate_limit_exceeded"
              )
            }
            running.set(threadId, space.user.id)
            return () => running.delete(threadId)
          }
        })
      } catch (error) {
        if (res.headersSent) {
          res.end()
          return true
        }
        const status =
          error instanceof OpenAiError || error instanceof RouteError
            ? error.status
            : 500
        if (status === 500) {
          process.stderr.write(`${(error as Error).stack ?? String(error)}\n`)
        }
        // El formato de error de OpenAI (los SDK lo leen así).
        json(res, status, {
          error: {
            message:
              status === 500
                ? "Algo falló en el servidor."
                : (error as Error).message,
            type:
              error instanceof OpenAiError
                ? error.type
                : "invalid_request_error",
            code: null
          }
        })
      }
      return true
    }

    // --- Webhooks de la persona -------------------------------------------------
    if (parts[1] === "hooks") {
      return guard(res, async () => {
        if (parts.length === 2 && method === "GET") {
          return json(res, 200, hooksOf(space.user.id).map(publicHook))
        }
        if (parts.length === 2 && method === "POST") {
          const body = HookBody.parse(await readJson(req))
          let created
          try {
            created = createHook(space.user.id, body)
          } catch (error) {
            throw new RouteError(409, (error as Error).message)
          }
          return json(res, 201, {
            ...publicHook(created.hook),
            // Solo esta vez.
            secret: created.secret,
            url: `/v1/hooks/${created.hook.id}`
          })
        }
        if (parts.length === 3 && method === "DELETE") {
          if (!deleteHook(space.user.id, parts[2])) {
            throw new RouteError(404, "No existe.")
          }
          return json(res, 200, { ok: true })
        }
        throw new RouteError(404, "No existe.")
      })
    }

    // --- Canales del gateway ---------------------------------------------------
    if (parts[1] === "channels" && parts.length === 2 && method === "GET") {
      json(
        res,
        200,
        CHANNEL_IDS.map((id) => ({
          channel: id,
          label: CHANNEL_LABELS[id],
          ...channelInfo(id),
          linked: linkedOf(space, id)
        }))
      )
      return true
    }
    const [channel, rest] =
      parts[1] === "channels"
        ? [parts[2], parts.slice(3)]
        : [parts[1], parts.slice(2)]
    if (channel && isChannelId(channel)) {
      if (method === "POST" && rest[0] === "pair" && rest.length === 1) {
        const { code, expiresAt } = createPairing(space.user.id)
        const info = channelInfo(channel)
        json(res, 201, {
          channel,
          code,
          expiresAt,
          bot: info.bot,
          link: pairLink(channel, code),
          howTo: howTo(channel, code, info.bot)
        })
        return true
      }
      if (rest.length === 0 && method === "GET") {
        json(res, 200, {
          bot: channelInfo(channel).bot,
          linked: linkedOf(space, channel)
        })
        return true
      }
      if (rest.length === 0 && method === "DELETE") {
        unlinkUser(space.user.id, channel)
        json(res, 200, { ok: true })
        return true
      }
    }
    return false
  }

  // --- WhatsApp (Meta) ---------------------------------------------------------

  async function whatsappWebhook(
    req: IncomingMessage,
    res: ServerResponse,
    url: URL,
    method: string
  ) {
    if (method === "GET") {
      // Meta verifica la URL una vez: hub.challenge si el token coincide.
      const expected = channelSecret("whatsapp", "verifyToken")
      const given = url.searchParams.get("hub.verify_token") ?? ""
      if (
        url.searchParams.get("hub.mode") !== "subscribe" ||
        !expected ||
        !sameText(given, expected)
      ) {
        throw new RouteError(403, "No.")
      }
      res.writeHead(200, { "Content-Type": "text/plain; charset=utf-8" })
      res.end(url.searchParams.get("hub.challenge") ?? "")
      return
    }
    if (method !== "POST") throw new RouteError(405, "No.")
    const appSecret = channelSecret("whatsapp", "appSecret")
    if (!appSecret) throw new RouteError(404, "WhatsApp no está configurado.")
    const raw = await readRaw(req)
    const signature = req.headers["x-hub-signature-256"]
    if (!verifyMetaSignature(raw, String(signature ?? ""), appSecret)) {
      throw new RouteError(401, "Firma inválida.")
    }
    let payload: unknown
    try {
      payload = JSON.parse(raw.toString("utf8"))
    } catch {
      throw new RouteError(400, "El cuerpo no es JSON.")
    }
    // Solo mensajes: los estados (enviado, leído) no le sirven al gateway.
    if (JSON.stringify(payload).includes('"messages"')) {
      pushInbox("whatsapp", payload)
    }
    json(res, 200, { ok: true })
  }

  // --- Webhooks entrantes ------------------------------------------------------

  async function incomingHook(
    req: IncomingMessage,
    res: ServerResponse,
    id: string
  ) {
    const raw = await readRaw(req)
    const found = findHook(id)
    if (!found) throw new RouteError(404, "No existe.")
    const signature =
      req.headers["x-mayo-signature"] ?? req.headers["x-hub-signature-256"]
    if (!verifyHookSignature(found.hook, raw, String(signature ?? ""))) {
      throw new RouteError(401, "Firma inválida.")
    }
    if (limited(`hook:${id}`, HOOK_RUNS_PER_MINUTE)) {
      throw new RouteError(429, "Demasiados pedidos a este webhook.")
    }
    // Reintentos del mismo envío (GitHub, el nuestro): una sola vez.
    const delivery = String(
      req.headers["x-mayo-delivery"] ?? req.headers["x-github-delivery"] ?? ""
    )
    if (delivery) {
      const key = `${id}:${delivery}`
      if (deliveries.has(key)) return json(res, 200, { duplicate: true })
      deliveries.add(key)
      if (deliveries.size > 1000)
        deliveries.delete(deliveries.values().next().value!)
    }
    const queue = queues.get(id) ?? { tail: Promise.resolve(), size: 0 }
    if (queue.size >= HOOK_QUEUE) {
      throw new RouteError(429, "Este webhook tiene demasiados pendientes.")
    }
    queue.size += 1
    queue.tail = queue.tail
      .then(() => runHook(found.user, found.hook, raw, options.resolver))
      .catch((error) =>
        process.stderr.write(
          `webhook ${found.hook.name}: ${(error as Error).message}\n`
        )
      )
      .finally(() => {
        queue.size -= 1
      })
    queues.set(id, queue)
    // Responde enseguida: el turno corre aparte y el resultado va a su «home».
    json(res, 202, { accepted: true })
  }

  /** Para las pruebas: espera a que terminen los webhooks en curso. */
  const settled = () =>
    Promise.all([...queues.values()].map((queue) => queue.tail))

  return { publicRoute, personRoute, settled }
}

// --- Canales -------------------------------------------------------------------

function channelInfo(id: ChannelId): { bot: string | null } {
  switch (id) {
    case "telegram": {
      const bot = getMeta("telegramBot")
      return { bot: bot ? `@${bot}` : null }
    }
    case "whatsapp": {
      const number = getMeta("whatsappNumber")
      return { bot: number ? `+${number}` : null }
    }
    case "discord":
      return { bot: getMeta("discordBot") }
    case "slack":
      return { bot: getMeta("slackBot") }
    case "email":
      return { bot: getMeta("emailAddress") }
  }
}

function pairLink(id: ChannelId, code: string): string | null {
  switch (id) {
    case "telegram": {
      const bot = getMeta("telegramBot")
      return bot ? `https://t.me/${bot}?start=${code}` : null
    }
    case "whatsapp": {
      const number = getMeta("whatsappNumber")
      return number ? `https://wa.me/${number}?text=${code}` : null
    }
    case "discord": {
      const bot = getMeta("discordBotId")
      return bot ? `https://discord.com/users/${bot}` : null
    }
    case "slack": {
      const app = getMeta("slackAppId")
      const team = getMeta("slackTeam")
      return app
        ? `https://slack.com/app_redirect?app=${app}${team ? `&team=${team}` : ""}`
        : null
    }
    case "email": {
      const address = getMeta("emailAddress")
      return address ? `mailto:${address}?subject=${code}` : null
    }
  }
}

function howTo(id: ChannelId, code: string, bot: string | null) {
  const to = bot ? `a ${bot}` : "al bot"
  switch (id) {
    case "telegram":
      return `Escríbele /start ${code} ${to} (vence en 1 hora).`
    case "whatsapp":
      return `Mándale ${code} por WhatsApp ${to} (vence en 1 hora).`
    case "discord":
      return `Mándale ${code} por mensaje directo ${to} en Discord (tienen que compartir un servidor; vence en 1 hora).`
    case "slack":
      return `Mándale ${code} por mensaje directo ${to} en Slack (vence en 1 hora).`
    case "email":
      return `Manda un correo ${to} con ${code} en el asunto, desde tu dirección (vence en 1 hora).`
  }
}

function linkedOf(space: UserSpace, id: ChannelId) {
  return channelLinksOf(space.user.id, id).map((item) => ({
    name: item.name,
    home: item.home,
    linkedAt: item.linkedAt
  }))
}

// --- Entradas y HTTP -----------------------------------------------------------

const HookBody = z.object({
  name: z
    .string()
    .min(1)
    .max(60)
    .regex(/^[\w .:-]+$/, "El nombre: letras, números, espacio, punto, guion."),
  prompt: z.string().min(1).max(4000),
  deliver: z.enum(["home", "none"]).optional()
})

async function guard(res: ServerResponse, run: () => Promise<unknown>) {
  try {
    await run()
  } catch (error) {
    if (res.headersSent) {
      res.end()
      return true
    }
    if (error instanceof RouteError) {
      json(res, error.status, { error: error.message })
    } else if (error instanceof z.ZodError) {
      json(res, 400, {
        error: error.issues.map((issue) => issue.message).join("; ")
      })
    } else {
      process.stderr.write(`${(error as Error).stack ?? String(error)}\n`)
      json(res, 500, { error: "Algo falló en el servidor." })
    }
  }
  return true
}

function sameText(a: string, b: string) {
  const left = Buffer.from(a)
  const right = Buffer.from(b)
  return left.length === right.length && timingSafeEqual(left, right)
}

async function readRaw(req: IncomingMessage): Promise<Buffer> {
  let size = 0
  const chunks: Buffer[] = []
  for await (const chunk of req) {
    size += (chunk as Buffer).length
    if (size > MAX_BODY) throw new RouteError(413, "El pedido es muy grande.")
    chunks.push(chunk as Buffer)
  }
  return Buffer.concat(chunks)
}

async function readJson(req: IncomingMessage): Promise<unknown> {
  const raw = await readRaw(req)
  if (raw.length === 0) return {}
  try {
    return JSON.parse(raw.toString("utf8"))
  } catch {
    throw new RouteError(400, "El cuerpo no es JSON.")
  }
}

function json(res: ServerResponse, status: number, body: unknown) {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff"
  })
  res.end(JSON.stringify(body))
}
