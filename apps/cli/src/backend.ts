import {
  type UIMessage,
  type UIMessageChunk,
  parseJsonEventStream,
  readUIMessageStream,
  uiMessageChunkSchema
} from "ai"
import { stat } from "node:fs/promises"
import {
  type AgentStore,
  previewUndo,
  sendToRecycleBin,
  undoLast
} from "@may-o/agent"
import type { AgentEvent } from "@may-o/agent/protocol"
import { type AdminClient, localAdmin, remoteAdmin } from "./admin"
import { type Catalog, type ModelEntry, loadCatalog } from "./catalog"
import { type CliConfig, type PermissionMode, readConfig } from "./config"
import type { ResolvedModel } from "./models"
import { readSecret, removeSecret, saveSecret } from "./secrets"
import {
  type CliSession,
  allowAlways,
  newThread,
  readMessages,
  threadsIn
} from "./session"
import {
  type PendingApproval,
  type PendingQuestion,
  type TurnOutcome,
  answerApproval,
  answerPlan,
  answerTool,
  checkpointDir,
  pendingOf,
  runTurn
} from "./turn"

/*
 * Dónde trabaja la TUI: en este equipo (el motor aquí, la conversación en
 * <home>/data) o en un `mayo serve` de otro equipo (por su API, con tu
 * token). La TUI no sabe cuál: pide al Backend y listo.
 */

export interface ThreadInfo {
  id: string
  title: string
  updatedAt: string
  permissionMode: PermissionMode
  profile: string | null
}

export interface Answers {
  approvals?: { approvalId: string; approved: boolean }[]
  answers?: {
    toolCallId: string
    tool: PendingQuestion["tool"]
    output: unknown
  }[]
}

export interface SendOptions {
  resolved: ResolvedModel | null
  config?: CliConfig
  abortSignal?: AbortSignal
  onMessage?: (message: UIMessage) => void
  onEvent?: (event: AgentEvent) => void
}

export interface Backend {
  kind: "local" | "remote"
  /** «este equipo» o el servidor («vps.ejemplo.com»). */
  label: string
  folder: string
  threadId: string
  /** El SQLite de este equipo (solo local: /insights, comandos propios). */
  store: AgentStore | null
  dataDir: string | null
  messages(): Promise<UIMessage[]>
  thread(): Promise<ThreadInfo | null>
  threads(): Promise<ThreadInfo[]>
  newThread(mode: PermissionMode): Promise<void>
  open(threadId: string): void
  setMode(mode: PermissionMode): Promise<void>
  /** Un turno con texto, o seguir tras responder lo pendiente. Devuelve el modo si el plan lo cambió. */
  send(
    input: { text?: string; attachments?: string } & Answers,
    options: SendOptions
  ): Promise<TurnOutcome & { mode?: PermissionMode }>
  steer(text: string): Promise<void>
  stop(): Promise<void>
  undo(): Promise<{ changes: string[]; notes: string[] } | null>
  allowAlways(
    tool: string,
    input: unknown
  ): { prefix: string } | { error: string }
  /** Los modelos que se pueden elegir allí. */
  catalog(refresh: boolean): Promise<Catalog>
  /** Remoto: el modelo de tus ajustes en el servidor (allá se revisa). */
  setModel(id: string): Promise<{ error: string } | { ok: true }>
  /** /server: este equipo, o el servidor conectado (si eres la dueña). */
  admin(): AdminClient
}

// --- En este equipo -------------------------------------------------------------

export function localBackend(session: CliSession): Backend {
  let threadId = session.threadId
  const current = (): CliSession => ({ ...session, threadId })
  const info = (id: string): ThreadInfo | null => {
    const thread = session.store.thread(id)
    return thread
      ? {
          id: thread.id,
          title: thread.title,
          updatedAt: thread.updatedAt,
          permissionMode: thread.permissionMode,
          profile: thread.profile ?? null
        }
      : null
  }
  return {
    kind: "local",
    label: "este equipo",
    folder: session.folder,
    get threadId() {
      return threadId
    },
    store: session.store,
    dataDir: session.store.dataDir,
    messages: async () => readMessages(current()),
    thread: async () => info(threadId),
    threads: async () =>
      threadsIn(session.store, session.folder).flatMap((thread) => {
        const found = info(thread.id)
        return found ? [found] : []
      }),
    async newThread(mode) {
      threadId = newThread(session.store, session.folder, mode)
    },
    open(id) {
      threadId = id
    },
    async setMode(mode) {
      session.store.updateThread(threadId, { permissionMode: mode })
    },
    async send(input, options) {
      let mode: PermissionMode | undefined
      for (const answer of input.approvals ?? []) {
        answerApproval(current(), answer.approvalId, answer.approved)
      }
      for (const answer of input.answers ?? []) {
        if (answer.tool === "plan_exit") {
          mode =
            answerPlan(current(), answer.toolCallId, answer.output as never) ??
            undefined
        } else {
          answerTool(current(), answer.toolCallId, answer.output)
        }
      }
      if (!options.resolved) {
        return {
          message: null,
          approvals: [],
          questions: [],
          error: "No hay modelo.",
          usage: null
        }
      }
      const outcome = await runTurn({
        session: current(),
        resolved: options.resolved,
        config: options.config ?? readConfig(),
        text: input.text,
        attachments: input.attachments,
        interactive: true,
        abortSignal: options.abortSignal,
        onMessage: options.onMessage,
        onEvent: options.onEvent
      })
      return { ...outcome, mode }
    },
    async steer(text) {
      session.store.pushSteer(threadId, text)
    },
    // Se detiene con el AbortSignal del turno.
    async stop() {},
    async undo() {
      const dir = checkpointDir(current())
      if (!(await previewUndo(dir))) return null
      const undone = await undoLast(dir, async (target) => {
        const found = await stat(target)
        await sendToRecycleBin(target, found.isDirectory())
      })
      return { changes: undone?.changes ?? [], notes: undone?.notes ?? [] }
    },
    allowAlways: (tool, input) => allowAlways(session.store, tool, input),
    catalog: (refresh) => loadCatalog({ refresh }),
    setModel: async () => ({ ok: true }),
    admin: localAdmin
  }
}

// --- En un `mayo serve` -----------------------------------------------------------

export interface RemoteServer {
  name: string
  url: string
}

const tokenKey = (url: string) => `server:${url.replace(/\/+$/, "")}`

export const saveServerToken = (url: string, token: string) =>
  saveSecret(tokenKey(url), token)
export const readServerToken = (url: string) => readSecret(tokenKey(url))
export const forgetServerToken = (url: string) => removeSecret(tokenKey(url))

/** Prueba la dirección y el token: quién eres en ese servidor. */
export async function checkServer(url: string, token: string) {
  const base = url.replace(/\/+$/, "")
  const response = await fetch(`${base}/v1/me`, {
    headers: { Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(10_000)
  }).catch(() => null)
  if (!response)
    throw new Error(`No responde ${base}. ¿Está corriendo mayo serve?`)
  const data = (await response.json().catch(() => ({}))) as {
    name?: string
    role?: string
    settings?: { model?: string }
    error?: string
  }
  if (!response.ok)
    throw new Error(data.error ?? `Respondió ${response.status}.`)
  return {
    name: data.name ?? "",
    role: data.role ?? "user",
    model: data.settings?.model ?? null
  }
}

export async function remoteBackend(
  server: RemoteServer,
  options: { threadId?: string; mode: PermissionMode }
): Promise<Backend> {
  const base = server.url.replace(/\/+$/, "")
  const token = await readServerToken(base)
  if (!token) throw new Error(`No hay token para ${base}: mayo connect ${base}`)
  const headers = (json: boolean) => ({
    Authorization: `Bearer ${token}`,
    ...(json ? { "Content-Type": "application/json" } : {})
  })
  const call = async <T>(
    method: string,
    path: string,
    body?: unknown,
    signal?: AbortSignal
  ): Promise<{ status: number; data: T; response: Response }> => {
    const response = await fetch(`${base}${path}`, {
      method,
      headers: headers(body !== undefined),
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: signal ?? AbortSignal.timeout(30_000)
    })
    if (
      (response.headers.get("content-type") ?? "").includes("text/event-stream")
    ) {
      return { status: response.status, data: null as T, response }
    }
    const data = (await response.json().catch(() => ({}))) as T & {
      error?: string
    }
    if (!response.ok) {
      throw new Error(data.error ?? `${base} respondió ${response.status}.`)
    }
    return { status: response.status, data, response }
  }
  type RemoteThread = {
    id: string
    title: string
    updatedAt: string
    permissionMode: PermissionMode
    profile?: string | null
  }
  const toInfo = (thread: RemoteThread): ThreadInfo => ({
    id: thread.id,
    title: thread.title,
    updatedAt: thread.updatedAt,
    permissionMode: thread.permissionMode,
    profile: thread.profile ?? null
  })

  let threadId = options.threadId ?? ""
  if (!threadId) {
    const { data } = await call<RemoteThread>("POST", "/v1/threads", {
      mode: options.mode
    })
    threadId = data.id
  }

  const read = async () =>
    (
      await call<{
        thread: RemoteThread
        messages: UIMessage[]
        pending: { approvals: PendingApproval[]; questions: PendingQuestion[] }
      }>("GET", `/v1/threads/${threadId}`)
    ).data

  return {
    kind: "remote",
    label: new URL(base).host,
    folder: base,
    get threadId() {
      return threadId
    },
    store: null,
    dataDir: null,
    messages: async () => (await read()).messages,
    thread: async () => toInfo((await read()).thread),
    threads: async () =>
      (await call<RemoteThread[]>("GET", "/v1/threads")).data.map(toInfo),
    async newThread(mode) {
      threadId = (await call<RemoteThread>("POST", "/v1/threads", { mode }))
        .data.id
    },
    open(id) {
      threadId = id
    },
    async setMode(mode) {
      await call("PATCH", `/v1/threads/${threadId}`, { mode })
    },
    async send(input, options) {
      const empty = (error: string | null): TurnOutcome => ({
        message: null,
        approvals: [],
        questions: [],
        error,
        usage: null
      })
      try {
        const text = [input.text, input.attachments]
          .filter(Boolean)
          .join("\n\n")
        // Al seguir tras responder, el stream trae solo lo nuevo de la misma
        // respuesta: se parte de ella (como useChat).
        const answering = !text
        const previous = answering
          ? ((await read()).messages.at(-1) ?? undefined)
          : undefined
        const { status, data, response } = await call<{
          pending?: {
            approvals: PendingApproval[]
            questions: PendingQuestion[]
          }
        }>(
          "POST",
          `/v1/threads/${threadId}/messages`,
          {
            ...(text && { text }),
            ...(input.approvals?.length && { approvals: input.approvals }),
            ...(input.answers?.length && {
              answers: input.answers.map(({ toolCallId, output }) => ({
                toolCallId,
                output
              }))
            })
          },
          options.abortSignal
        )
        // Faltan respuestas: queda esperando el resto.
        if (status === 202 && data?.pending) {
          return { ...empty(null), ...data.pending }
        }
        let last: UIMessage | null = null
        if (response.body) {
          const chunks = parseJsonEventStream({
            stream: response.body,
            schema: uiMessageChunkSchema
          }).pipeThrough(
            new TransformStream({
              transform(chunk, controller) {
                if (chunk.success)
                  controller.enqueue(chunk.value as UIMessageChunk)
              }
            })
          )
          for await (const message of readUIMessageStream<UIMessage>({
            message:
              previous?.role === "assistant"
                ? structuredClone(previous)
                : undefined,
            stream: chunks
          })) {
            last = message
            options.onMessage?.(message)
          }
        }
        const pending = pendingOf(last)
        return {
          message: last,
          approvals: pending.approvals,
          questions: pending.questions,
          error: null,
          usage: null
        }
      } catch (error) {
        if ((error as Error).name === "AbortError") {
          await call("POST", `/v1/threads/${threadId}/stop`).catch(() => null)
          return empty(null)
        }
        return empty((error as Error).message)
      }
    },
    async steer(text) {
      await call("POST", `/v1/threads/${threadId}/steer`, { text })
    },
    async stop() {
      await call("POST", `/v1/threads/${threadId}/stop`).catch(() => null)
    },
    async undo() {
      try {
        const { data } = await call<{ changes?: string[]; notes?: string[] }>(
          "POST",
          `/v1/threads/${threadId}/undo`
        )
        return { changes: data.changes ?? [], notes: data.notes ?? [] }
      } catch {
        return null
      }
    },
    allowAlways: () => ({
      error:
        "En un servidor remoto, «siempre» no está disponible: responde de a una."
    }),
    async catalog() {
      const { data } = await call<{ models: ModelEntry[]; failed: string[] }>(
        "GET",
        "/v1/catalog"
      )
      return { models: data.models, failed: data.failed, signedIn: false }
    },
    async setModel(id) {
      try {
        await call("PUT", "/v1/settings", { model: id })
        return { ok: true }
      } catch (error) {
        return { error: (error as Error).message }
      }
    },
    admin: () => remoteAdmin(base, token)
  }
}
