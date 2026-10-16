import { type UIMessage, pipeUIMessageStreamToResponse } from "ai"
import { stat } from "node:fs/promises"
import type { IncomingMessage, ServerResponse } from "node:http"
import { z } from "zod"
import { previewUndo, sendToRecycleBin, undoLast } from "@may-o/agent"
import { snapshot } from "../admin"
import { listWithKey } from "../catalog"
import { type CliConfig, readConfig } from "../config"
import { runDoctor } from "../doctor"
import { createPairing, getMeta, linksOf, unlinkUser } from "../gateway/links"
import { log, readLogs } from "../logs"
import { type ModelResolver, listLocalModels, localBaseUrl } from "../models"
import { PROVIDERS, findProvider } from "../providers"
import { newThread } from "../session"
import {
  answerApproval,
  answerPlan,
  answerTool,
  checkpointDir,
  pendingOf,
  startTurn
} from "../turn"
import { createExtras } from "./extras"
import { type UserSpace, spaceFor } from "./space"
import {
  type ServerUser,
  addUser,
  listUsers,
  removeUser,
  rotateToken,
  userByToken
} from "./users"
import { removeUserKey, setUserKey, userKeySummaries } from "./vault"

/*
 * La API de `mayo serve` (HTTP + SSE, con token). Cada pedido lleva
 * `Authorization: Bearer mayo_…` y solo ve lo de su persona. La respuesta de
 * un turno es el stream de mensajes de UI del AI SDK (el mismo formato que
 * usa Work en el escritorio): `useChat` o `readUIMessageStream` lo leen tal
 * cual. Si la respuesta se pausa (un permiso, una pregunta), queda en las
 * partes del mensaje; el cliente responde con otro POST a /messages.
 *
 *   GET    /v1/health
 *   GET    /v1/me                        quién soy, ajustes, claves
 *   PUT    /v1/settings                  { model?, auxModel?, mode? }
 *   GET    /v1/keys · PUT|DELETE /v1/keys/:proveedor   { apiKey }
 *   GET    /v1/threads · POST /v1/threads { folder?, mode? }
 *   GET|PATCH|DELETE /v1/threads/:id
 *   POST   /v1/threads/:id/messages      { text } o { approvals, answers } → SSE
 *   POST   /v1/threads/:id/steer         { text }
 *   POST   /v1/threads/:id/stop
 *   POST   /v1/threads/:id/undo
 *   POST   /v1/telegram/pair             código para unir tu Telegram (mayo gateway)
 *   GET|DELETE /v1/telegram              tus Telegram unidos / desunirlos
 *   GET    /v1/catalog                   los modelos de tus claves (y los locales si puedes)
 *
 *   Solo la dueña (admin):
 *   GET    /v1/admin/status              personas, canales, versión, tiempo arriba
 *   POST   /v1/admin/users               { name, admin? } → { token } (se ve una vez)
 *   DELETE /v1/admin/users/:nombre · POST /v1/admin/users/:nombre/token
 *   GET    /v1/admin/logs?part=serve|gateway&level=info|warn|error
 *   GET    /v1/admin/doctor
 */

const MAX_BODY = 1_000_000
const REQUESTS_PER_MINUTE = 120
const FAILED_AUTH_PER_MINUTE = 20
const TURNS_PER_PERSON = 3

class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string
  ) {
    super(message)
  }
}

interface Running {
  controller: AbortController
  userId: string
}

export interface ApiOptions {
  /** Pruebas: el modelo de cada persona (por defecto, el de sus claves). */
  resolver?: (space: UserSpace) => ModelResolver
}

export function createApi(version: string, options: ApiOptions = {}) {
  VERSION.current = version
  const resolverOf = (space: UserSpace) =>
    options.resolver?.(space) ?? space.resolve
  // D9: API compatible con OpenAI, webhooks entrantes, canales (extras.ts).
  const extras = createExtras(options)
  const running = new Map<string, Running>()
  const hits = new Map<string, { count: number; since: number }>()

  /** Ventana de un minuto por clave (persona o IP). */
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

  const spaceOf = (user: ServerUser) => spaceFor(user)

  const authenticate = (req: IncomingMessage) => {
    const ip = clientIp(req, trustsProxy(readConfig()))
    if ((hits.get(`fail:${ip}`)?.count ?? 0) > FAILED_AUTH_PER_MINUTE) {
      throw new HttpError(429, "Demasiados intentos. Espera un minuto.")
    }
    const header = req.headers.authorization ?? ""
    const token = /^Bearer\s+(\S+)$/i.exec(header)?.[1] ?? ""
    const user = token ? userByToken(token) : null
    if (!user) {
      limited(`fail:${ip}`, FAILED_AUTH_PER_MINUTE)
      throw new HttpError(401, "Falta el token o no sirve.")
    }
    if (limited(`user:${user.id}`, REQUESTS_PER_MINUTE)) {
      throw new HttpError(429, "Demasiados pedidos. Espera un minuto.")
    }
    return spaceOf(user)
  }

  async function handle(req: IncomingMessage, res: ServerResponse) {
    const url = new URL(req.url ?? "/", "http://localhost")
    const method = req.method ?? "GET"
    const parts = url.pathname.split("/").filter(Boolean)
    if (cors(req, res, readConfig())) return

    if (method === "GET" && url.pathname === "/v1/health") {
      return json(res, 200, { ok: true, version })
    }
    if (parts[0] !== "v1") throw new HttpError(404, "No existe.")
    if (await extras.publicRoute(req, res, url, method)) return
    const space = authenticate(req)
    if (await extras.personRoute(req, res, url, method, space)) return

    // --- Persona, ajustes y claves --------------------------------------------
    if (method === "GET" && url.pathname === "/v1/me") {
      return json(res, 200, me(space))
    }
    if (method === "PUT" && url.pathname === "/v1/settings") {
      const body = SettingsBody.parse(await readJson(req))
      if (body.model) {
        const resolved = await resolverOf(space)(body.model)
        if ("error" in resolved) throw new HttpError(400, resolved.error)
      }
      return json(res, 200, space.saveSettings(body))
    }
    if (method === "GET" && url.pathname === "/v1/keys") {
      return json(res, 200, userKeySummaries(space.user.id))
    }
    if (parts[1] === "keys" && parts[2]) {
      const provider = findProvider(parts[2])
      if (!provider || provider.kind === "local") {
        throw new HttpError(400, "Ese proveedor no lleva clave.")
      }
      if (method === "PUT") {
        const { apiKey } = KeyBody.parse(await readJson(req))
        setUserKey(space.user.id, provider.id, apiKey)
        return json(res, 200, { ok: true })
      }
      if (method === "DELETE") {
        removeUserKey(space.user.id, provider.id)
        return json(res, 200, { ok: true })
      }
    }

    // --- Modelos de sus claves (para /models de la TUI conectada) -------------
    if (method === "GET" && url.pathname === "/v1/catalog") {
      return json(res, 200, await modelsOf(space))
    }

    // --- Administrar el servidor (solo la dueña) --------------------------------
    if (parts[1] === "admin") {
      if (space.user.role !== "admin") {
        throw new HttpError(403, "Solo la dueña del servidor administra.")
      }
      return admin(req, res, url, method, parts)
    }

    // --- Telegram (mayo gateway) ---------------------------------------------
    if (parts[1] === "telegram") {
      if (method === "POST" && parts[2] === "pair") {
        const { code, expiresAt } = createPairing(space.user.id)
        const bot = getMeta("telegramBot")
        return json(res, 201, {
          code,
          expiresAt,
          bot: bot ? `@${bot}` : null,
          // Para un QR: abre el bot con el código puesto.
          link: bot ? `https://t.me/${bot}?start=${code}` : null
        })
      }
      if (method === "GET" && parts.length === 2) {
        const bot = getMeta("telegramBot")
        return json(res, 200, {
          bot: bot ? `@${bot}` : null,
          linked: linksOf(space.user.id).map((item) => ({
            name: item.name,
            home: item.home,
            linkedAt: item.linkedAt
          }))
        })
      }
      if (method === "DELETE" && parts.length === 2) {
        unlinkUser(space.user.id)
        return json(res, 200, { ok: true })
      }
    }

    // --- Conversaciones ---------------------------------------------------------
    if (parts[1] !== "threads") throw new HttpError(404, "No existe.")
    const { store } = space
    if (parts.length === 2) {
      if (method === "GET") {
        return json(
          res,
          200,
          store.threads().sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
        )
      }
      if (method === "POST") {
        const body = ThreadBody.parse(await readJson(req))
        let folder: string
        try {
          folder = space.folderFor(body.folder)
        } catch (error) {
          throw new HttpError(400, (error as Error).message)
        }
        const mode = body.mode ?? space.settings().mode ?? "manual"
        const id = newThread(store, folder, mode)
        return json(res, 201, store.thread(id))
      }
    }
    const threadId = parts[2]
    const thread = threadId ? store.thread(threadId) : null
    if (!thread) throw new HttpError(404, "No encontramos esta conversación.")
    const session = space.session(thread.id)
    const action = parts[3]

    if (!action) {
      if (method === "GET") {
        const messages = store.messages<UIMessage>(thread.id)
        return json(res, 200, {
          thread,
          messages,
          pending: pendingOf(messages.at(-1) ?? null),
          running: running.has(thread.id)
        })
      }
      if (method === "PATCH") {
        const body = PatchThreadBody.parse(await readJson(req))
        store.updateThread(thread.id, {
          ...(body.title && { title: body.title }),
          ...(body.mode && { permissionMode: body.mode })
        })
        return json(res, 200, store.thread(thread.id))
      }
      if (method === "DELETE") {
        if (running.has(thread.id)) throw new HttpError(409, "Está trabajando.")
        store.deleteThread(thread.id)
        return json(res, 200, { ok: true })
      }
    }

    if (method === "POST" && action === "steer") {
      const { text } = SteerBody.parse(await readJson(req))
      store.pushSteer(thread.id, text)
      return json(res, 200, { ok: true })
    }
    if (method === "POST" && action === "stop") {
      running.get(thread.id)?.controller.abort()
      return json(res, 200, { stopped: running.has(thread.id) })
    }
    if (method === "POST" && action === "undo") {
      if (running.has(thread.id)) throw new HttpError(409, "Está trabajando.")
      const dir = checkpointDir(session)
      if (!(await previewUndo(dir))) {
        throw new HttpError(409, "No hay cambios para deshacer.")
      }
      const undone = await undoLast(dir, async (target) => {
        const info = await stat(target)
        await sendToRecycleBin(target, info.isDirectory())
      })
      return json(res, 200, undone)
    }

    if (method === "POST" && action === "messages") {
      const body = MessageBody.parse(await readJson(req))
      if (running.has(thread.id)) {
        throw new HttpError(409, "Ya está respondiendo: usa /steer o /stop.")
      }
      const mine = [...running.values()].filter(
        (item) => item.userId === space.user.id
      )
      if (mine.length >= TURNS_PER_PERSON) {
        throw new HttpError(429, "Tienes demasiadas respuestas en curso.")
      }

      // Lo que la persona respondió a lo pendiente.
      const last = store.messages<UIMessage>(thread.id).at(-1) ?? null
      const pending = pendingOf(last?.role === "assistant" ? last : null)
      for (const answer of body.approvals ?? []) {
        if (
          !pending.approvals.some((a) => a.approvalId === answer.approvalId)
        ) {
          throw new HttpError(400, `No hay un permiso «${answer.approvalId}».`)
        }
        answerApproval(
          session,
          answer.approvalId,
          answer.approved,
          answer.reason
        )
      }
      for (const answer of body.answers ?? []) {
        const question = pending.questions.find(
          (item) => item.toolCallId === answer.toolCallId
        )
        if (!question) {
          throw new HttpError(
            400,
            `No hay una pregunta «${answer.toolCallId}».`
          )
        }
        if (question.tool === "plan_exit") {
          answerPlan(
            session,
            answer.toolCallId,
            PlanAnswer.parse(answer.output)
          )
        } else {
          answerTool(session, answer.toolCallId, answer.output)
        }
      }
      const answered =
        (body.approvals?.length ?? 0) + (body.answers?.length ?? 0) > 0
      if (!body.text && !answered) {
        throw new HttpError(400, "Manda `text`, o `approvals` / `answers`.")
      }
      const still = pendingOf(
        store.messages<UIMessage>(thread.id).at(-1) ?? null
      )
      if (!body.text && (still.approvals.length || still.questions.length)) {
        // Faltan respuestas: se guarda lo respondido y se espera el resto.
        return json(res, 202, { pending: still })
      }

      const settings = space.settings()
      const modelId = settings.model
      if (!modelId) {
        throw new HttpError(400, "Elige un modelo: PUT /v1/settings { model }.")
      }
      const resolve = resolverOf(space)
      const resolved = await resolve(modelId)
      if ("error" in resolved) throw new HttpError(400, resolved.error)

      const controller = new AbortController()
      running.set(thread.id, { controller, userId: space.user.id })
      const config: CliConfig = {
        auxModel: settings.auxModel,
        maxSteps: readConfig().maxSteps
      }
      try {
        const { stream, done } = await startTurn({
          session,
          resolved,
          config,
          text: body.text,
          interactive: true,
          abortSignal: controller.signal,
          resolve,
          limits: space.limits
        })
        void done.finally(() => running.delete(thread.id))
        // Si el cliente se va, el turno sigue y queda guardado (GET /v1/threads/:id).
        await pipeUIMessageStreamToResponse({
          response: res,
          stream,
          keepAliveMs: 15_000
        }).catch(() => undefined)
      } catch (error) {
        running.delete(thread.id)
        throw error
      }
      return
    }

    throw new HttpError(404, "No existe.")
  }

  return async (req: IncomingMessage, res: ServerResponse) => {
    try {
      await handle(req, res)
    } catch (error) {
      if (res.headersSent) {
        res.end()
        return
      }
      if (error instanceof HttpError) {
        return json(res, error.status, { error: error.message })
      }
      if (error instanceof z.ZodError) {
        return json(res, 400, {
          error: error.issues.map((issue) => issue.message).join("; ")
        })
      }
      // Lo inesperado no muestra rutas ni detalles al cliente.
      process.stderr.write(`${(error as Error).stack ?? String(error)}\n`)
      log(
        "serve",
        "error",
        `${req.method} ${req.url?.split("?")[0]}: ${(error as Error).message}`
      )
      return json(res, 500, { error: "Algo falló en el servidor." })
    }
  }
}

const startedAt = Date.now()

/** /v1/admin/*: estado, personas, registros y revisión (la dueña). */
async function admin(
  req: IncomingMessage,
  res: ServerResponse,
  url: URL,
  method: string,
  parts: string[]
) {
  const [, , section, name, action] = parts
  if (method === "GET" && section === "status") {
    return json(res, 200, {
      ...snapshot(),
      version: VERSION.current,
      uptime: Math.round((Date.now() - startedAt) / 1000)
    })
  }
  if (section === "users") {
    try {
      if (method === "POST" && !name) {
        const body = AdminUserBody.parse(await readJson(req))
        const first = listUsers().length === 0
        const { user, token } = addUser(
          body.name,
          body.admin || first ? "admin" : "user"
        )
        log("serve", "info", `persona nueva: ${user.name} (${user.role})`)
        return json(res, 201, { name: user.name, role: user.role, token })
      }
      if (method === "DELETE" && name && !action) {
        const removed = removeUser(decodeURIComponent(name))
        log("serve", "info", `persona quitada: ${removed.name}`)
        return json(res, 200, { ok: true })
      }
      if (method === "POST" && name && action === "token") {
        const { user, token } = rotateToken(decodeURIComponent(name))
        log("serve", "info", `token nuevo para ${user.name}`)
        return json(res, 200, { token })
      }
    } catch (error) {
      if (error instanceof z.ZodError) throw error
      throw new HttpError(400, (error as Error).message)
    }
  }
  if (method === "GET" && section === "logs") {
    const part =
      url.searchParams.get("part") === "gateway" ? "gateway" : "serve"
    const level = url.searchParams.get("level")
    return json(res, 200, {
      lines: readLogs(part, {
        lines: 300,
        level: level === "warn" || level === "error" ? level : "info"
      })
    })
  }
  if (method === "GET" && section === "doctor") {
    return json(res, 200, { checks: await runDoctor() })
  }
  throw new HttpError(404, "No existe.")
}

/** Los modelos a los que llega esa persona con sus claves (y los locales si puede). */
async function modelsOf(space: UserSpace) {
  const failed: string[] = []
  const cloud = await Promise.all(
    PROVIDERS.filter((provider) => provider.kind !== "local").map(
      async (provider) => {
        const key = await space.key(provider.id)
        if (!key) return []
        return listWithKey(provider, key).catch(() => {
          failed.push(provider.name)
          return []
        })
      }
    )
  )
  const local =
    space.isAdmin || readConfig().serve?.shareLocalModels === true
      ? await Promise.all(
          PROVIDERS.filter(
            (provider) => provider.kind === "local" && provider.id !== "custom"
          ).map(async (provider) =>
            (await listLocalModels(localBaseUrl(provider.id))).map((id) => ({
              id: `${provider.id}:${id}`,
              name: id,
              provider: provider.name,
              via: "local" as const,
              free: true,
              contextLength: 0
            }))
          )
        )
      : []
  return { models: [...local.flat(), ...cloud.flat()], failed }
}

/** La versión que arrancó (`createApi` la recibe). */
const VERSION = { current: "" }

function me(space: UserSpace) {
  return {
    id: space.user.id,
    name: space.user.name,
    role: space.user.role,
    settings: space.settings(),
    keys: userKeySummaries(space.user.id),
    shell: space.isAdmin || Boolean(space.limits.shell),
    /** Dónde corren sus comandos: este equipo, un contenedor o ninguno. */
    shellBackend: space.isAdmin ? "local" : (space.limits.shell?.kind ?? null),
    localModels: space.isAdmin || readConfig().serve?.shareLocalModels === true
  }
}

// --- Entradas ----------------------------------------------------------------

const Mode = z.enum(["manual", "auto", "plan"])
const SettingsBody = z.object({
  model: z.string().min(3).max(200).optional(),
  auxModel: z.string().min(3).max(200).optional(),
  mode: Mode.optional()
})
const KeyBody = z.object({
  apiKey: z
    .string()
    .min(8)
    .max(500)
    .regex(/^\S+$/, "La clave no lleva espacios.")
})
const ThreadBody = z.object({
  folder: z.string().max(500).optional(),
  mode: Mode.optional()
})
const PatchThreadBody = z.object({
  title: z.string().min(1).max(120).optional(),
  mode: Mode.optional()
})
const SteerBody = z.object({ text: z.string().min(1).max(4000) })
const AdminUserBody = z.object({
  name: z.string().min(1).max(40),
  admin: z.boolean().optional()
})
const MessageBody = z.object({
  text: z.string().min(1).max(100_000).optional(),
  approvals: z
    .array(
      z.object({
        approvalId: z.string().min(1).max(200),
        approved: z.boolean(),
        reason: z.string().max(500).optional()
      })
    )
    .max(20)
    .optional(),
  answers: z
    .array(
      z.object({ toolCallId: z.string().min(1).max(200), output: z.unknown() })
    )
    .max(10)
    .optional()
})
const PlanAnswer = z.object({
  choice: z.enum(["auto", "manual", "changes"]),
  feedback: z.string().max(4000).optional()
})

// --- HTTP ----------------------------------------------------------------------

async function readJson(req: IncomingMessage): Promise<unknown> {
  let size = 0
  const chunks: Buffer[] = []
  for await (const chunk of req) {
    size += (chunk as Buffer).length
    if (size > MAX_BODY) throw new HttpError(413, "El pedido es muy grande.")
    chunks.push(chunk as Buffer)
  }
  if (size === 0) return {}
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"))
  } catch {
    throw new HttpError(400, "El cuerpo no es JSON.")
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

/** ¿Hay un proxy propio delante (Caddy en Docker)? `serve.trustProxy` o `MAYO_TRUST_PROXY=1`. */
export function trustsProxy(config: CliConfig) {
  return (
    process.env.MAYO_TRUST_PROXY === "1" || config.serve?.trustProxy === true
  )
}

/**
 * La IP de quien pide. Detrás de un proxy todos llegan con la del proxy: si
 * confías en él, vale la última de `X-Forwarded-For` (la que agregó tu proxy;
 * las de antes las escribe quien pide y no se creen).
 */
export function clientIp(req: IncomingMessage, trustProxy: boolean) {
  const direct = req.socket.remoteAddress ?? "?"
  if (!trustProxy) return direct
  const header = req.headers["x-forwarded-for"]
  const list = (Array.isArray(header) ? header.join(",") : (header ?? ""))
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean)
  return list.at(-1) ?? direct
}

/** Orígenes de `--cors` / `MAYO_CORS` (separados por coma), sin barra final. */
function envOrigins() {
  return (process.env.MAYO_CORS ?? "")
    .split(",")
    .map((origin) => origin.trim().replace(/\/+$/, ""))
    .filter(Boolean)
}

/** CORS solo para los orígenes que la dueña permitió; responde el preflight. */
function cors(req: IncomingMessage, res: ServerResponse, config: CliConfig) {
  const origin = req.headers.origin
  const allowed = [...(config.serve?.corsOrigins ?? []), ...envOrigins()]
  if (origin && allowed.includes(origin)) {
    res.setHeader("Access-Control-Allow-Origin", origin)
    res.setHeader("Vary", "Origin")
    res.setHeader("Access-Control-Allow-Headers", "Authorization, Content-Type")
    res.setHeader(
      "Access-Control-Allow-Methods",
      "GET, POST, PUT, PATCH, DELETE, OPTIONS"
    )
    res.setHeader("Access-Control-Max-Age", "600")
    // Chrome pide permiso para que una web pública llame a una red privada.
    if (req.headers["access-control-request-private-network"] === "true")
      res.setHeader("Access-Control-Allow-Private-Network", "true")
  }
  if (req.method === "OPTIONS") {
    res.writeHead(204)
    res.end()
    return true
  }
  return false
}
