import type { UIMessage, UIMessageChunk } from "ai"
import { randomUUID } from "node:crypto"
import type { IncomingMessage, ServerResponse } from "node:http"
import { z } from "zod"
import { readConfig } from "../config"
import type { ModelResolver } from "../models"
import { newThread } from "../session"
import { describeTool } from "../tool-text"
import { pendingOf, startTurn } from "../turn"
import type { UserSpace } from "./space"

/*
 * La API compatible con OpenAI de `mayo serve`: cualquier cliente que hable
 * «chat completions» (Open WebUI, LibreChat, el SDK `openai`, curl) usa al
 * agente de la persona del token, con sus herramientas, su memoria, su
 * carpeta y su modelo.
 *
 *   GET  /v1/models              «mayo» (su modelo) y los que tiene elegidos
 *   POST /v1/chat/completions    { model, messages, stream? }
 *
 * Cada pedido es una conversación nueva (los mensajes anteriores entran como
 * historia); con `X-Mayo-Thread-Id` sigue una conversación existente y solo
 * cuenta el último mensaje. La respuesta trae `X-Mayo-Thread-Id`.
 *
 * Permisos: aquí no hay quien apruebe a mitad de la respuesta. Por defecto
 * (`deny`) lo que pediría permiso se niega, como en los trabajos
 * programados. Con `pause` (cabecera `X-Mayo-Approvals: pause`, o
 * `MAYO_OPENAI_APPROVALS=pause` en el servidor) el turno queda esperando y
 * la respuesta lo dice: se aprueba por la API nativa
 * (POST /v1/threads/:id/messages { approvals }) o desde la app.
 */

export class OpenAiError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly type = "invalid_request_error"
  ) {
    super(message)
  }
}

const Content = z.union([
  z.string(),
  z.null(),
  z.array(z.looseObject({ type: z.string(), text: z.string().optional() }))
])
const Body = z.looseObject({
  model: z.string().max(200).optional(),
  messages: z
    .array(
      z.looseObject({
        role: z.enum(["system", "developer", "user", "assistant", "tool"]),
        content: Content.optional()
      })
    )
    .min(1)
    .max(500),
  stream: z.boolean().optional(),
  stream_options: z
    .looseObject({ include_usage: z.boolean().optional() })
    .optional()
})

const textOf = (content: z.infer<typeof Content> | undefined) =>
  typeof content === "string"
    ? content
    : (content ?? [])
        .map((part) => (part.type === "text" ? (part.text ?? "") : ""))
        .join("")

/** «mayo» = el modelo que eligió la persona; si no, un proveedor:modelo. */
function modelFor(space: UserSpace, requested?: string) {
  const own = space.settings().model
  if (!requested || /^mayo(-agent)?$/i.test(requested)) {
    if (!own) {
      throw new OpenAiError(400, "Elige un modelo: PUT /v1/settings { model }.")
    }
    return own
  }
  if (requested.startsWith("mayo:")) return requested.slice(5)
  if (!requested.includes(":")) {
    throw new OpenAiError(
      404,
      `No conozco el modelo «${requested}». Usa «mayo» o proveedor:modelo.`,
      "model_not_found"
    )
  }
  return requested
}

export function listModels(space: UserSpace) {
  const created = Math.floor(Date.now() / 1000)
  const settings = space.settings()
  const ids = [
    "mayo",
    ...[settings.model, settings.auxModel].filter((id): id is string =>
      Boolean(id)
    )
  ]
  return {
    object: "list",
    data: [...new Set(ids)].map((id) => ({
      id,
      object: "model",
      created,
      owned_by: "mayo"
    }))
  }
}

export interface CompletionContext {
  space: UserSpace
  resolve: ModelResolver
  /** Turnos en curso de la persona (tope compartido con la API nativa). */
  begin: (threadId: string) => () => void
}

export async function chatCompletion(
  req: IncomingMessage,
  res: ServerResponse,
  rawBody: unknown,
  context: CompletionContext
) {
  const { space, resolve } = context
  const parsed = Body.safeParse(rawBody)
  if (!parsed.success) {
    throw new OpenAiError(
      400,
      parsed.error.issues
        .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
        .join("; ")
    )
  }
  const body = parsed.data
  const modelId = modelFor(space, body.model)
  const resolved = await resolve(modelId)
  if ("error" in resolved) throw new OpenAiError(400, resolved.error)

  const approvals =
    (String(req.headers["x-mayo-approvals"] ?? "") ||
      process.env.MAYO_OPENAI_APPROVALS ||
      "deny") === "pause"
      ? "pause"
      : "deny"

  // Lo del cliente: instrucciones de sistema, historia y el último mensaje.
  const system = body.messages
    .filter((item) => item.role === "system" || item.role === "developer")
    .map((item) => textOf(item.content).trim())
    .filter(Boolean)
  const turns = body.messages.filter(
    (item) => item.role === "user" || item.role === "assistant"
  )
  const last = turns.at(-1)
  if (last?.role !== "user" || !textOf(last.content).trim()) {
    throw new OpenAiError(
      400,
      "El último mensaje tiene que ser de `user`, con texto."
    )
  }
  const question = textOf(last.content).trim()

  const { store } = space
  const wanted = String(req.headers["x-mayo-thread-id"] ?? "")
  let threadId: string
  if (wanted) {
    if (!store.thread(wanted)) {
      throw new OpenAiError(404, "No encontramos esa conversación.")
    }
    threadId = wanted
  } else {
    threadId = newThread(
      store,
      space.folderFor(),
      space.settings().mode ?? "manual"
    )
    const now = new Date().toISOString()
    for (const item of turns.slice(0, -1)) {
      const text = textOf(item.content).trim()
      if (!text) continue
      store.saveMessage(threadId, {
        id: randomUUID(),
        role: item.role as "user" | "assistant",
        parts: [{ type: "text", text }],
        metadata: { createdAt: now }
      } satisfies UIMessage)
    }
  }

  const done = context.begin(threadId)
  const controller = new AbortController()
  const id = `chatcmpl-${randomUUID().replaceAll("-", "")}`
  const created = Math.floor(Date.now() / 1000)
  const model = body.model ?? "mayo"
  let started
  try {
    started = await startTurn({
      session: space.session(threadId),
      resolved,
      config: {
        auxModel: space.settings().auxModel,
        maxSteps: readConfig().maxSteps
      },
      text: question,
      interactive: approvals === "pause",
      abortSignal: controller.signal,
      resolve,
      limits: {
        ...space.limits,
        extraPrompt: [
          ...(space.limits.extraPrompt ?? []),
          ...(system.length
            ? [
                `Instrucciones del cliente (API compatible con OpenAI):\n${system.join("\n\n")}`
              ]
            : [])
        ]
      }
    })
  } catch (error) {
    done()
    throw error
  }
  void started.done.finally(done)

  res.setHeader("X-Mayo-Thread-Id", threadId)
  const chunk = (
    delta: Record<string, unknown>,
    finish: string | null = null
  ) =>
    JSON.stringify({
      id,
      object: "chat.completion.chunk",
      created,
      model,
      choices: [{ index: 0, delta, finish_reason: finish }]
    })

  let open = true
  if (body.stream) {
    res.writeHead(200, {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-store",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no"
    })
    res.on("close", () => {
      open = false
    })
    res.write(`data: ${chunk({ role: "assistant", content: "" })}\n\n`)
  }
  const ping = body.stream
    ? setInterval(() => open && res.write(": ping\n\n"), 15_000)
    : null

  // El texto de la respuesta, a medida que llega (lo demás no se muestra).
  let text = ""
  let hadText = false
  const emit = (piece: string) => {
    if (!piece) return
    text += piece
    if (body.stream && open) res.write(`data: ${chunk({ content: piece })}\n\n`)
  }
  const reader = started.stream.getReader()
  try {
    for (;;) {
      const { value, done: finished } = await reader.read()
      if (finished) break
      const part = value as UIMessageChunk
      if (part.type === "text-start" && hadText) emit("\n\n")
      if (part.type === "text-delta") {
        hadText = true
        emit(part.delta)
      }
    }
  } finally {
    if (ping) clearInterval(ping)
  }
  const outcome = await started.done
  if (outcome.error) emit(`${text ? "\n\n" : ""}⚠️ ${outcome.error}`)
  const pending = pendingOf(outcome.message)
  if (
    approvals === "pause" &&
    (pending.approvals.length || pending.questions.length)
  ) {
    const what = [
      ...pending.approvals.map((item) => describeTool(item.tool, item.input)),
      ...pending.questions.map((item) =>
        item.tool === "plan_exit" ? "aprobar el plan" : "responder una pregunta"
      )
    ]
    emit(
      `${text ? "\n\n" : ""}[Mayo espera tu respuesta: ${what.join("; ")}. Respóndelo en la conversación ${threadId} (POST /v1/threads/${threadId}/messages) o desde la app.]`
    )
  }
  const usage = outcome.usage
    ? {
        prompt_tokens: outcome.usage.inputTokens ?? 0,
        completion_tokens: outcome.usage.outputTokens ?? 0,
        total_tokens:
          outcome.usage.totalTokens ??
          (outcome.usage.inputTokens ?? 0) + (outcome.usage.outputTokens ?? 0)
      }
    : { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 }

  if (body.stream) {
    if (!open) return
    res.write(`data: ${chunk({}, "stop")}\n\n`)
    if (body.stream_options?.include_usage) {
      res.write(
        `data: ${JSON.stringify({ id, object: "chat.completion.chunk", created, model, choices: [], usage })}\n\n`
      )
    }
    res.end("data: [DONE]\n\n")
    return
  }
  res.writeHead(200, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store"
  })
  res.end(
    JSON.stringify({
      id,
      object: "chat.completion",
      created,
      model,
      choices: [
        {
          index: 0,
          message: { role: "assistant", content: text },
          finish_reason: "stop"
        }
      ],
      usage
    })
  )
}
