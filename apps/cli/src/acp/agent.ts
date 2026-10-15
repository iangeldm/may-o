import * as acp from "@agentclientprotocol/sdk"
import type { UIMessage } from "ai"
import { existsSync, statSync } from "node:fs"
import path from "node:path"
import { Readable, Writable } from "node:stream"
import { fileURLToPath } from "node:url"
import { classifyCommand } from "@may-o/agent"
import { COMMANDS, customCommands } from "../commands"
import {
  type CliConfig,
  type PermissionMode,
  dataDir,
  readConfig
} from "../config"
import { attachmentText } from "../mentions"
import { type ResolvedModel, resolveModel } from "../models"
import {
  type CliSession,
  allowAlways,
  cliStore,
  newThread,
  readMessages,
  threadsIn
} from "../session"
import {
  type PendingApproval,
  type PendingQuestion,
  answerApproval,
  answerPlan,
  answerTool,
  runTurn
} from "../turn"
import { UpdateTracker, toolCall } from "./updates"

/*
 * `mayo acp`: el agente de May-O dentro de un editor que habla Agent Client
 * Protocol (Zed, JetBrains, Neovim…). JSON-RPC por stdin/stdout: stdout es
 * solo del protocolo (nada de console.log). Cada sesión es una conversación
 * del CLI en la carpeta que abre el editor (las mismas de `mayo -c`); los
 * permisos, las preguntas (clarify) y el plan se preguntan con
 * `session/request_permission`.
 */

const MODES: acp.SessionMode[] = [
  {
    id: "manual",
    name: "Manual",
    description: "Pregunta antes de comandos y de lo que sale de la carpeta"
  },
  {
    id: "auto",
    name: "Automático",
    description: "Solo pregunta lo peligroso"
  },
  {
    id: "plan",
    name: "Plan",
    description: "Investiga y propone un plan; no cambia nada"
  }
]
// Turnos seguidos tras permisos y preguntas, por si algo se queda en bucle.
const MAX_ROUNDS = 50

interface AcpOptions {
  version: string
  /** El modelo de cada turno (las pruebas ponen uno guionado). */
  resolve?: (
    id: string,
    config: CliConfig
  ) => Promise<ResolvedModel | { error: string }>
}

interface Live {
  session: CliSession
  tracker: UpdateTracker
  /** Ya se le dijo al editor qué comandos «/» hay. */
  announced: boolean
  controller: AbortController | null
}

export function acpAgent(options: AcpOptions) {
  const resolve = options.resolve ?? resolveModel
  const live = new Map<string, Live>()
  const store = cliStore()

  const attach = (threadId: string, folder: string): Live => {
    const entry: Live = {
      session: { store, threadId, folder },
      tracker: new UpdateTracker(folder),
      announced: false,
      controller: null
    }
    live.set(threadId, entry)
    return entry
  }
  const find = (sessionId: string) => {
    const entry = live.get(sessionId)
    if (!entry) throw acp.RequestError.resourceNotFound(sessionId)
    return entry
  }
  const modes = (threadId: string): acp.SessionModeState => ({
    currentModeId: store.thread(threadId)?.permissionMode ?? "manual",
    availableModes: MODES
  })
  const commands = (folder: string): acp.AvailableCommand[] =>
    [
      ...COMMANDS.filter((command) => command.engine),
      ...customCommands(dataDir(), folder)
    ].map((command) => ({
      name: command.name,
      description: command.description,
      ...(command.args && { input: { hint: command.args } })
    }))
  /** Los comandos «/» para el editor (una vez por sesión). */
  const announce = async (client: acp.AgentContext, entry: Live) => {
    if (entry.announced) return
    entry.announced = true
    await client
      .notify(acp.methods.client.session.update, {
        sessionId: entry.session.threadId,
        update: {
          sessionUpdate: "available_commands_update",
          availableCommands: commands(entry.session.folder)
        }
      })
      .catch(() => undefined)
  }
  // Después de responder session/new (el editor ya conoce la sesión); si el
  // primer mensaje llega antes, sale con él.
  const announceSoon = (client: acp.AgentContext, entry: Live) =>
    setTimeout(() => void announce(client, entry), 0)

  return acp
    .agent({ name: "mayo" })
    .onRequest("initialize", () => ({
      protocolVersion: acp.PROTOCOL_VERSION,
      agentCapabilities: {
        loadSession: true,
        promptCapabilities: {
          image: false,
          audio: false,
          embeddedContext: true
        },
        sessionCapabilities: { list: {} }
      },
      agentInfo: { name: "mayo", title: "May-O", version: options.version },
      authMethods: []
    }))
    .onRequest("authenticate", () => ({}))
    .onRequest("session/new", ({ params, client }) => {
      const folder = checkFolder(params.cwd)
      const config = readConfig()
      const mode = config.mode === "auto" ? "auto" : "manual"
      const threadId = newThread(store, folder, mode)
      announceSoon(client, attach(threadId, folder))
      return { sessionId: threadId, modes: modes(threadId) }
    })
    .onRequest("session/load", async ({ params, client }) => {
      const thread = store.thread(params.sessionId)
      if (!thread) throw acp.RequestError.resourceNotFound(params.sessionId)
      const folder = checkFolder(params.cwd)
      const entry = attach(thread.id, folder)
      for (const update of entry.tracker.replay(readMessages(entry.session))) {
        await client.notify(acp.methods.client.session.update, {
          sessionId: thread.id,
          update
        })
      }
      announceSoon(client, entry)
      return { modes: modes(thread.id) }
    })
    .onRequest("session/list", ({ params }) => {
      const threads = params.cwd
        ? threadsIn(store, params.cwd)
        : store.threads()
      const folders = new Map(
        store.projects().map((project) => [project.id, project.folder])
      )
      return {
        sessions: threads.slice(0, 100).map((thread) => ({
          sessionId: thread.id,
          cwd:
            (thread.projectId && folders.get(thread.projectId)) ||
            params.cwd ||
            "",
          title: thread.title,
          updatedAt: thread.updatedAt
        }))
      }
    })
    .onRequest("session/set_mode", ({ params }) => {
      find(params.sessionId)
      const mode = params.modeId as PermissionMode
      if (!MODES.some((item) => item.id === mode)) {
        throw acp.RequestError.invalidParams(
          undefined,
          `Modo desconocido: ${mode}`
        )
      }
      store.updateThread(params.sessionId, { permissionMode: mode })
      return {}
    })
    .onNotification("session/cancel", ({ params }) => {
      live.get(params.sessionId)?.controller?.abort()
    })
    .onRequest("session/prompt", async ({ params, client }) => {
      const entry = find(params.sessionId)
      entry.controller?.abort()
      const controller = new AbortController()
      entry.controller = controller
      const sessionId = params.sessionId
      const send = (update: acp.SessionUpdate) =>
        client.notify(acp.methods.client.session.update, { sessionId, update })
      const say = (text: string) =>
        send({
          sessionUpdate: "agent_message_chunk",
          content: { type: "text", text }
        })

      await announce(client, entry)
      const config = readConfig()
      if (!config.model) {
        await say("No hay modelo elegido: corre `mayo setup` en una terminal.")
        return { stopReason: "end_turn" as const }
      }
      const resolved = await resolve(config.model, config)
      if ("error" in resolved) {
        await say(resolved.error)
        return { stopReason: "end_turn" as const }
      }

      const { text, attachments } = promptText(
        params.prompt,
        entry.session.folder
      )
      // Lo que se manda llega en orden (el editor dibuja a medida que llega).
      let queue = Promise.resolve()
      const onMessage = (message: UIMessage) => {
        for (const update of entry.tracker.next(message)) {
          queue = queue.then(() => send(update)).catch(() => undefined)
        }
      }
      try {
        let outcome = await runTurn({
          session: entry.session,
          resolved,
          config,
          text,
          attachments: attachments || undefined,
          interactive: true,
          abortSignal: controller.signal,
          onMessage
        })
        for (let round = 0; round < MAX_ROUNDS; round++) {
          await queue
          if (controller.signal.aborted) break
          if (!outcome.approvals.length && !outcome.questions.length) break
          const go = await answerAll(client, entry, outcome, send)
          if (!go) break
          outcome = await runTurn({
            session: entry.session,
            resolved,
            config,
            interactive: true,
            abortSignal: controller.signal,
            onMessage
          })
        }
        await queue
        if (outcome.error && !controller.signal.aborted) {
          await say(`\n\n${outcome.error}`)
        }
      } finally {
        if (entry.controller === controller) entry.controller = null
      }
      return {
        stopReason: controller.signal.aborted
          ? ("cancelled" as const)
          : ("end_turn" as const)
      }
    })
}

/** Lo que dijo la persona: el texto y los archivos que el editor adjuntó. */
export function promptText(blocks: acp.ContentBlock[], folder: string) {
  const parts: string[] = []
  const files: string[] = []
  for (const block of blocks) {
    if (block.type === "text") parts.push(block.text)
    else if (block.type === "resource_link") {
      const file = fileOf(block.uri)
      // Un archivo del proyecto: se adjunta como con @ en la terminal.
      parts.push(
        file
          ? `@${path.relative(folder, file).split(path.sep).join("/")}`
          : block.uri
      )
    } else if (block.type === "resource" && "text" in block.resource) {
      const file = fileOf(block.resource.uri)
      const where = file
        ? path.relative(folder, file).split(path.sep).join("/")
        : block.resource.uri
      files.push(
        `<archivo ruta="${where}">\n${block.resource.text}\n</archivo>`
      )
    }
  }
  const text = parts.join("").trim()
  const mentioned = attachmentText(text, folder)
  return {
    text,
    attachments: [mentioned, ...files].filter(Boolean).join("\n\n")
  }
}

/**
 * Responde lo que dejó pendiente el turno: permisos (Sí / Sí, siempre / No),
 * preguntas de clarify (sus opciones) y el plan. `false`: la persona canceló.
 */
async function answerAll(
  client: acp.AgentContext,
  entry: Live,
  outcome: { approvals: PendingApproval[]; questions: PendingQuestion[] },
  send: (update: acp.SessionUpdate) => Promise<void>
): Promise<boolean> {
  const { session } = entry
  const ask = (
    toolCallId: string,
    title: string,
    input: unknown,
    tool: string,
    options: acp.PermissionOption[]
  ): Promise<acp.RequestPermissionResponse> => {
    const request: acp.RequestPermissionRequest = {
      sessionId: session.threadId,
      toolCall: { toolCallId, ...toolCall(tool, input, session.folder), title },
      options
    }
    return client.request(acp.methods.client.session.requestPermission, request)
  }

  for (const approval of outcome.approvals) {
    const always = canAllowAlways(approval)
    const answer = await ask(
      approval.toolCallId,
      toolCall(approval.tool, approval.input, session.folder).title,
      approval.input,
      approval.tool,
      [
        { optionId: "yes", name: "Sí", kind: "allow_once" },
        ...(always
          ? [
              {
                optionId: "always",
                name: "Sí, siempre",
                kind: "allow_always" as const
              }
            ]
          : []),
        { optionId: "no", name: "No", kind: "reject_once" }
      ]
    )
    if (answer.outcome.outcome === "cancelled") return false
    const choice = answer.outcome.optionId
    if (choice === "always")
      allowAlways(session.store, approval.tool, approval.input)
    answerApproval(session, approval.approvalId, choice !== "no")
  }

  for (const question of outcome.questions) {
    if (question.tool === "plan_exit") {
      const answer = await ask(
        question.toolCallId,
        "¿Cómo sigo con el plan?",
        question.input,
        "plan_exit",
        [
          {
            optionId: "auto",
            name: "Ejecutar en Automático",
            kind: "allow_always"
          },
          {
            optionId: "manual",
            name: "Ejecutar en Manual",
            kind: "allow_once"
          },
          { optionId: "changes", name: "Pedir cambios", kind: "reject_once" }
        ]
      )
      if (answer.outcome.outcome === "cancelled") return false
      const choice = answer.outcome.optionId as "auto" | "manual" | "changes"
      const mode = answerPlan(session, question.toolCallId, {
        choice,
        ...(choice === "changes" && {
          feedback: "La persona quiere cambios: espera a que diga cuáles."
        })
      })
      if (mode)
        await send({
          sessionUpdate: "current_mode_update",
          currentModeId: mode
        })
      continue
    }
    const questions = (
      (
        question.input as {
          questions?: { question: string; options: { label: string }[] }[]
        }
      )?.questions ?? []
    ).slice(0, 4)
    const answers: Record<string, string> = {}
    for (const item of questions) {
      const answer = await ask(
        question.toolCallId,
        item.question,
        question.input,
        "clarify",
        [
          ...item.options.map((option, index) => ({
            optionId: String(index),
            name: option.label,
            kind: "allow_once" as const
          })),
          {
            optionId: "write",
            name: "Prefiero escribirlo",
            kind: "reject_once"
          }
        ]
      )
      if (answer.outcome.outcome === "cancelled") return false
      const picked = item.options[Number(answer.outcome.optionId)]
      answers[item.question] = picked
        ? picked.label
        : "La persona prefiere responder con sus palabras: pregúntale en el chat."
    }
    answerTool(session, question.toolCallId, { answers })
  }
  return true
}

/** Como en Work: solo un comando normal se puede permitir siempre. */
function canAllowAlways(approval: PendingApproval) {
  if (approval.tool !== "sh_run" && approval.tool !== "sh_start") return false
  const command = String(
    (approval.input as { command?: unknown })?.command ?? ""
  )
  return classifyCommand(command) !== "dangerous"
}

function fileOf(uri: string): string | null {
  try {
    return uri.startsWith("file:") ? fileURLToPath(uri) : null
  } catch {
    return null
  }
}

function checkFolder(cwd: string): string {
  const folder = path.resolve(cwd)
  if (
    !path.isAbsolute(cwd) ||
    !existsSync(folder) ||
    !statSync(folder).isDirectory()
  ) {
    throw acp.RequestError.invalidParams(
      undefined,
      `No existe la carpeta ${cwd}.`
    )
  }
  return folder
}

/** `mayo acp`: el agente por stdin/stdout hasta que el editor cierre. */
export async function runAcp(version: string): Promise<number> {
  const stream = acp.ndJsonStream(
    Writable.toWeb(process.stdout) as WritableStream<Uint8Array>,
    Readable.toWeb(process.stdin) as ReadableStream<Uint8Array>
  )
  const connection = acpAgent({ version }).connect(stream)
  await connection.closed
  return 0
}
