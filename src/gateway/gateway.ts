import { type UIMessage, getToolName, isToolUIPart } from "ai"
import { randomBytes, randomUUID } from "node:crypto"
import { mkdirSync, writeFileSync } from "node:fs"
import { stat } from "node:fs/promises"
import path from "node:path"
import {
  type AgentJob,
  previewUndo,
  runDueJobs,
  sendToRecycleBin,
  undoLast
} from "@may-o/agent"
import { createCliHost } from "../host"
import type { ModelResolver } from "../models"
import { type UserSpace, spaceFor } from "../server/space"
import { listUsers } from "../server/users"
import { allowAlways, newThread } from "../session"
import { describeTool } from "../tool-text"
import {
  type PendingApproval,
  type PendingQuestion,
  answerApproval,
  answerPlan,
  answerTool,
  checkpointDir,
  pendingOf,
  runTurn
} from "../turn"
import {
  type TelegramLink,
  consumePairing,
  link,
  linkOf,
  linksOf,
  setHome,
  setMeta,
  setThread,
  unlink
} from "./links"
import type { Buttons, TelegramBot, TgCallback, TgMessage } from "./telegram"
import { type Transcriber, transcribe as whisper } from "./voice"

/*
 * `mayo gateway`: el agente de cada persona en Telegram. Un bot por
 * servidor; cada cuenta de Telegram queda unida a una persona (links.ts) y
 * trabaja con lo suyo (su carpeta, su memoria, sus claves). Como en la TUI:
 * permisos, preguntas y el plan con botones; lo que escribas mientras
 * trabaja le llega al agente; notas de voz, fotos y archivos; los trabajos
 * programados llegan al chat de /sethome.
 */

export interface GatewayOptions {
  bot: TelegramBot
  /** Pruebas: el modelo de cada persona. */
  resolver?: (space: UserSpace) => ModelResolver
  transcribe?: Transcriber
  /** A quien no está unido: una respuesta corta o silencio. */
  unknown?: "reply" | "ignore"
  /** Cada cuánto se miran los trabajos programados (0 = nunca). */
  jobsEveryMs?: number
}

type ButtonAction =
  | { kind: "approval"; approval: PendingApproval }
  | { kind: "clarify"; question: number; option: number | "other" }
  | { kind: "plan"; choice: "auto" | "manual" | "changes" }

interface Clarify {
  toolCallId: string
  questions: { question: string; options: { label: string }[] }[]
  index: number
  answers: Record<string, string>
}

interface ChatState {
  running: AbortController | null
  buttons: Map<string, ButtonAction & { telegramId: number }>
  clarify: Clarify | null
  plan: string | null
  /** El próximo texto responde a esto (en vez de ser un mensaje nuevo). */
  awaiting: "clarify-other" | "plan-changes" | null
  /** Cuánto texto de cada respuesta ya se mandó (sigue tras un permiso). */
  sent: Map<string, number>
}

const COMMANDS = [
  { command: "new", description: "Conversación nueva" },
  { command: "model", description: "Ver o cambiar el modelo" },
  { command: "mode", description: "manual, auto o plan" },
  { command: "undo", description: "Deshacer el último turno" },
  { command: "stop", description: "Detener la respuesta" },
  { command: "sethome", description: "Aquí llegan los trabajos programados" },
  { command: "status", description: "Modelo, modo y lo pendiente" },
  { command: "unlink", description: "Desconectar este Telegram" },
  { command: "help", description: "Ayuda" }
]

const HELP = [
  "Escríbeme lo que necesitas; también notas de voz, fotos y archivos (quedan en tu carpeta).",
  "Mientras trabajo, lo que escribas me llega. /stop me detiene.",
  "",
  ...COMMANDS.map((item) => `/${item.command} — ${item.description}`)
].join("\n")

export class Gateway {
  private offset = 0
  private stopped = false
  private readonly chats = new Map<number, ChatState>()
  private jobsTimer: NodeJS.Timeout | null = null
  private readonly transcribe: Transcriber

  constructor(private readonly options: GatewayOptions) {
    this.transcribe = options.transcribe ?? whisper
  }

  /** Arranca: se presenta, registra los comandos y escucha (long polling). */
  async start() {
    const me = await this.options.bot.getMe()
    setMeta("telegramBot", me.username)
    await this.options.bot.setCommands(COMMANDS)
    const every = this.options.jobsEveryMs ?? 60_000
    if (every > 0) {
      this.jobsTimer = setInterval(() => void this.runJobs(), every)
    }
    void this.poll()
    return me
  }

  stop() {
    this.stopped = true
    if (this.jobsTimer) clearInterval(this.jobsTimer)
    for (const state of this.chats.values()) state.running?.abort()
  }

  private async poll() {
    while (!this.stopped) {
      try {
        const updates = await this.options.bot.getUpdates(this.offset)
        for (const update of updates) {
          this.offset = update.update_id + 1
          // Cada actualización por su lado: un turno largo no frena a los demás.
          void this.handle(update.message, update.callback_query).catch(
            (error: Error) =>
              process.stderr.write(`gateway: ${error.message}\n`)
          )
        }
      } catch (error) {
        if (this.stopped) return
        process.stderr.write(`gateway: ${(error as Error).message}\n`)
        await new Promise((resolve) => setTimeout(resolve, 3000))
      }
    }
  }

  /** Una actualización (también la usan las pruebas). */
  async handle(message?: TgMessage, callback?: TgCallback) {
    if (callback) return this.onButton(callback)
    if (!message?.from || message.chat.type !== "private") return
    const current = linkOf(message.from.id)
    if (!current) return this.onStranger(message)
    const user = listUsers().find((item) => item.id === current.userId)
    if (!user) {
      unlink(message.from.id)
      return this.say(message.chat.id, "Ya no estás en este servidor.")
    }
    return this.onMessage(message, current, spaceFor(user))
  }

  // --- Quien no está unido: el código ----------------------------------------

  private async onStranger(message: TgMessage) {
    const from = message.from!
    const text = (message.text ?? "").trim()
    const code =
      /^\/start\s+([A-Za-z0-9]{8})$/.exec(text)?.[1] ??
      /^([A-Za-z0-9]{8})$/.exec(text)?.[1]
    if (!code) {
      if (this.options.unknown === "ignore") return
      return this.say(
        message.chat.id,
        "Hola. Soy el agente de un servidor de May-O. Para usarme, pide tu código de Telegram en tu servidor y escríbeme /start CODIGO."
      )
    }
    const result = consumePairing(from.id, code)
    if (!result.ok) {
      return this.say(
        message.chat.id,
        result.reason === "blocked"
          ? "Demasiados códigos equivocados. Espera una hora."
          : `Ese código no sirve o ya venció. Te quedan ${result.left} intentos.`
      )
    }
    const user = listUsers().find((item) => item.id === result.userId)
    if (!user) return this.say(message.chat.id, "Esa persona ya no existe.")
    link({
      telegramId: from.id,
      userId: user.id,
      chatId: message.chat.id,
      name: from.username ? `@${from.username}` : from.first_name
    })
    // El primer Telegram de la persona recibe los trabajos programados.
    if (linksOf(user.id).length === 1) setHome(from.id)
    return this.say(message.chat.id, `Listo, ${user.name}. ${HELP}`)
  }

  // --- Mensajes de una persona -------------------------------------------------

  private async onMessage(
    message: TgMessage,
    current: TelegramLink,
    space: UserSpace
  ) {
    const chatId = message.chat.id
    const state = this.state(chatId)
    const text = (message.text ?? message.caption ?? "").trim()

    if (text.startsWith("/")) return this.onCommand(text, current, space)

    if (state.awaiting && text) return this.onAwaited(text, current, space)

    let prompt = text
    try {
      if (message.voice || message.audio) {
        const file = message.voice ?? message.audio!
        await this.options.bot.typing(chatId)
        const { data } = await this.options.bot.download(file.file_id)
        const heard = await this.transcribe(data, "nota.ogg", space.key)
        if (!heard) return this.say(chatId, "No entendí la nota de voz.")
        await this.say(chatId, `🎤 «${heard}»`)
        prompt = [heard, text].filter(Boolean).join("\n\n")
      }
      const attachment = message.document ?? message.photo?.at(-1)
      if (attachment) {
        const saved = await this.saveAttachment(message, space)
        prompt = `${text || "Te mandé un archivo."}\n\n[Adjunto guardado en ${saved}]`
      }
    } catch (error) {
      return this.say(chatId, (error as Error).message)
    }
    if (!prompt) return

    if (state.running) {
      // Encaminar: le llega en el siguiente paso.
      space.store.pushSteer(this.threadOf(current, space), prompt)
      return this.say(chatId, "→ Se lo paso.")
    }
    return this.turn(current, space, prompt)
  }

  private async saveAttachment(message: TgMessage, space: UserSpace) {
    const file = message.document ?? message.photo!.at(-1)!
    const { data, path: remote } = await this.options.bot.download(file.file_id)
    const original =
      message.document?.file_name ?? path.basename(remote) ?? "archivo"
    const safe = original.replace(/[^\w.\-áéíóúñÁÉÍÓÚÑ ]/g, "_").slice(-80)
    const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-")
    const folder = space.folderFor("telegram")
    const name = `${stamp}-${safe}`
    mkdirSync(folder, { recursive: true })
    writeFileSync(path.join(folder, name), data)
    return path.join(path.relative(space.folderFor(), folder), name)
  }

  private threadOf(current: TelegramLink, space: UserSpace) {
    if (current.threadId && space.store.thread(current.threadId)) {
      return current.threadId
    }
    const id = newThread(
      space.store,
      space.folderFor(),
      space.settings().mode ?? "manual"
    )
    setThread(current.telegramId, id)
    current.threadId = id
    return id
  }

  /** Un turno (con texto) o seguir tras responder botones (sin texto). */
  private async turn(current: TelegramLink, space: UserSpace, text?: string) {
    const { chatId } = current
    const state = this.state(chatId)
    const threadId = this.threadOf(current, space)
    const modelId = space.settings().model
    if (!modelId) {
      return this.say(
        chatId,
        "Primero elige un modelo: /model proveedor:modelo"
      )
    }
    const resolve = this.options.resolver?.(space) ?? space.resolve
    const resolved = await resolve(modelId)
    if ("error" in resolved) return this.say(chatId, resolved.error)

    const controller = new AbortController()
    state.running = controller
    const progress = this.progress(chatId)
    const typing = setInterval(() => void this.options.bot.typing(chatId), 4000)
    void this.options.bot.typing(chatId)
    try {
      const outcome = await runTurn({
        session: space.session(threadId),
        resolved,
        config: { auxModel: space.settings().auxModel },
        text,
        interactive: true,
        abortSignal: controller.signal,
        resolve,
        limits: space.limits,
        onMessage: (message) => progress.update(message)
      })
      await progress.flush()
      await this.sendAnswer(chatId, outcome.message)
      if (outcome.error) await this.say(chatId, `⚠️ ${outcome.error}`)
      await this.ask(current, outcome.approvals, outcome.questions)
    } finally {
      clearInterval(typing)
      state.running = null
    }
  }

  /** Una línea por herramienta en un mensaje que se va editando. */
  private progress(chatId: number) {
    const lines: string[] = []
    const seen = new Set<string>()
    let messageId = 0
    let last = 0
    let pending: Promise<unknown> = Promise.resolve()
    const render = () =>
      lines.length > 8
        ? [`… ${lines.length - 8} más`, ...lines.slice(-8)].join("\n")
        : lines.join("\n")
    const push = (force = false) => {
      if (lines.length === 0) return
      if (!force && Date.now() - last < 1200) return
      last = Date.now()
      pending = pending.then(async () => {
        if (messageId) await this.options.bot.edit(chatId, messageId, render())
        else messageId = await this.options.bot.send(chatId, render())
      })
    }
    return {
      update: (message: UIMessage) => {
        for (const part of message.parts) {
          if (!isToolUIPart(part) || part.state === "input-streaming") continue
          if (seen.has(part.toolCallId)) continue
          const name = getToolName(part)
          if (["todo", "clarify", "plan_exit"].includes(name)) continue
          seen.add(part.toolCallId)
          lines.push(`· ${describeTool(name, part.input)}`)
        }
        push()
      },
      flush: async () => {
        push(true)
        await pending
      }
    }
  }

  /** El texto nuevo de la respuesta (tras un permiso, solo lo que faltaba). */
  private async sendAnswer(chatId: number, message: UIMessage | null) {
    if (!message) return
    const state = this.state(chatId)
    const text = message.parts
      .map((part) => (part.type === "text" ? part.text : ""))
      .join("")
      .trim()
    const already = state.sent.get(message.id) ?? 0
    const fresh = text.slice(already).trim()
    state.sent.set(message.id, text.length)
    if (fresh) await this.say(chatId, fresh)
  }

  // --- Lo que espera a la persona: botones ---------------------------------

  private async ask(
    current: TelegramLink,
    approvals: PendingApproval[],
    questions: PendingQuestion[]
  ) {
    const { chatId } = current
    const state = this.state(chatId)
    for (const approval of approvals) {
      const key = this.button(chatId, current.telegramId, {
        kind: "approval",
        approval
      })
      const command = approval.tool === "sh_run" || approval.tool === "sh_start"
      await this.options.bot.send(
        chatId,
        `¿Permitir?\n${describeTool(approval.tool, approval.input)}`,
        [
          [
            { text: "Sí", data: `y:${key}` },
            ...(command ? [{ text: "Siempre", data: `a:${key}` }] : []),
            { text: "No", data: `n:${key}` }
          ]
        ]
      )
    }
    const question = questions[0]
    if (approvals.length > 0 || !question) return
    if (question.tool === "plan_exit") {
      state.plan = question.toolCallId
      const plan = String((question.input as { plan?: string })?.plan ?? "")
      const key = this.button(chatId, current.telegramId, {
        kind: "plan",
        choice: "auto"
      })
      await this.options.bot.send(chatId, `El plan:\n\n${plan}`, [
        [
          { text: "Ejecutar (Automático)", data: `pa:${key}` },
          { text: "Ejecutar (Manual)", data: `pm:${key}` }
        ],
        [{ text: "Pedir cambios", data: `pc:${key}` }]
      ])
      return
    }
    const input = question.input as { questions?: Clarify["questions"] }
    state.clarify = {
      toolCallId: question.toolCallId,
      questions: (input?.questions ?? []).slice(0, 4),
      index: 0,
      answers: {}
    }
    await this.askClarify(current)
  }

  private async askClarify(current: TelegramLink) {
    const state = this.state(current.chatId)
    const clarify = state.clarify
    const question = clarify?.questions[clarify.index]
    if (!clarify || !question) return
    const buttons: Buttons = question.options.map((option, index) => [
      {
        text: option.label,
        data: `c:${this.button(current.chatId, current.telegramId, { kind: "clarify", question: clarify.index, option: index })}`
      }
    ])
    buttons.push([
      {
        text: "Otra respuesta…",
        data: `c:${this.button(current.chatId, current.telegramId, { kind: "clarify", question: clarify.index, option: "other" })}`
      }
    ])
    await this.options.bot.send(current.chatId, question.question, buttons)
  }

  private button(
    chatId: number,
    telegramId: number,
    action: ButtonAction
  ): string {
    const key = randomBytes(6).toString("base64url")
    const state = this.state(chatId)
    state.buttons.set(key, { ...action, telegramId })
    // Que no crezca sin fin.
    if (state.buttons.size > 200) {
      state.buttons.delete(state.buttons.keys().next().value!)
    }
    return key
  }

  private async onButton(callback: TgCallback) {
    const chatId = callback.message?.chat.id
    const [kind, key] = (callback.data ?? "").split(":")
    if (!chatId || !key) return this.options.bot.answer(callback.id)
    const state = this.state(chatId)
    const action = state.buttons.get(key)
    const current = linkOf(callback.from.id)
    if (!action || !current || action.telegramId !== callback.from.id) {
      return this.options.bot.answer(
        callback.id,
        "Ese botón ya no sirve. Escribe /status."
      )
    }
    const user = listUsers().find((item) => item.id === current.userId)
    if (!user) return this.options.bot.answer(callback.id)
    const space = spaceFor(user)
    const session = space.session(this.threadOf(current, space))
    state.buttons.delete(key)
    const messageId = callback.message!.message_id

    if (action.kind === "approval") {
      const approved = kind !== "n"
      if (kind === "a") {
        const result = allowAlways(
          space.store,
          action.approval.tool,
          action.approval.input
        )
        if ("error" in result) await this.say(chatId, result.error)
      }
      answerApproval(session, action.approval.approvalId, approved)
      await this.options.bot.answer(callback.id)
      await this.options.bot.edit(
        chatId,
        messageId,
        `${approved ? "✓" : "✗"} ${describeTool(action.approval.tool, action.approval.input)}`
      )
    }

    if (action.kind === "plan") {
      await this.options.bot.answer(callback.id)
      if (kind === "pc") {
        state.awaiting = "plan-changes"
        return this.say(chatId, "¿Qué cambio en el plan?")
      }
      const choice = kind === "pa" ? "auto" : "manual"
      answerPlan(session, state.plan ?? "", { choice })
      state.plan = null
      await this.options.bot.edit(
        chatId,
        messageId,
        `Plan aprobado (${choice === "auto" ? "Automático" : "Manual"}).`
      )
    }

    if (action.kind === "clarify") {
      await this.options.bot.answer(callback.id)
      const clarify = state.clarify
      const question = clarify?.questions[action.question]
      if (!clarify || !question) return
      if (action.option === "other") {
        state.awaiting = "clarify-other"
        return this.say(chatId, "Escribe tu respuesta.")
      }
      const label = question.options[action.option]?.label ?? ""
      await this.options.bot.edit(
        chatId,
        messageId,
        `${question.question}\n→ ${label}`
      )
      return this.answerClarify(current, space, label)
    }

    return this.continueIfReady(current, space)
  }

  private async onAwaited(
    text: string,
    current: TelegramLink,
    space: UserSpace
  ) {
    const state = this.state(current.chatId)
    const awaiting = state.awaiting
    state.awaiting = null
    if (awaiting === "clarify-other") {
      return this.answerClarify(current, space, text)
    }
    if (awaiting === "plan-changes" && state.plan) {
      const session = space.session(this.threadOf(current, space))
      answerPlan(session, state.plan, { choice: "changes", feedback: text })
      state.plan = null
      return this.continueIfReady(current, space)
    }
  }

  private async answerClarify(
    current: TelegramLink,
    space: UserSpace,
    answer: string
  ) {
    const state = this.state(current.chatId)
    const clarify = state.clarify
    if (!clarify) return
    clarify.answers[clarify.questions[clarify.index].question] = answer
    clarify.index += 1
    if (clarify.index < clarify.questions.length) {
      return this.askClarify(current)
    }
    state.clarify = null
    const session = space.session(this.threadOf(current, space))
    answerTool(session, clarify.toolCallId, { answers: clarify.answers })
    return this.continueIfReady(current, space)
  }

  /** Cuando ya respondiste todo lo pendiente, el turno sigue. */
  private async continueIfReady(current: TelegramLink, space: UserSpace) {
    const threadId = this.threadOf(current, space)
    const last = space.store.messages<UIMessage>(threadId).at(-1) ?? null
    const pending = pendingOf(last?.role === "assistant" ? last : null)
    if (pending.approvals.length > 0 || pending.questions.length > 0) return
    if (this.state(current.chatId).running) return
    return this.turn(current, space)
  }

  // --- Comandos -------------------------------------------------------------

  private async onCommand(
    text: string,
    current: TelegramLink,
    space: UserSpace
  ) {
    const { chatId } = current
    const [raw, ...rest] = text.split(/\s+/)
    const command = raw.slice(1).replace(/@.*$/, "").toLowerCase()
    const args = rest.join(" ").trim()
    const state = this.state(chatId)
    switch (command) {
      case "start":
      case "help":
        return this.say(chatId, HELP)
      case "new": {
        state.clarify = null
        state.awaiting = null
        const id = newThread(
          space.store,
          space.folderFor(),
          space.settings().mode ?? "manual"
        )
        setThread(current.telegramId, id)
        return this.say(chatId, "Conversación nueva.")
      }
      case "model": {
        if (!args) {
          return this.say(
            chatId,
            `Modelo: ${space.settings().model ?? "ninguno"}. Cámbialo con /model proveedor:modelo`
          )
        }
        const resolve = this.options.resolver?.(space) ?? space.resolve
        const resolved = await resolve(args)
        if ("error" in resolved) return this.say(chatId, resolved.error)
        space.saveSettings({ model: args })
        return this.say(chatId, `Modelo: ${args}`)
      }
      case "mode": {
        if (args !== "manual" && args !== "auto" && args !== "plan") {
          return this.say(
            chatId,
            "Los modos: /mode manual, /mode auto o /mode plan."
          )
        }
        space.store.updateThread(this.threadOf(current, space), {
          permissionMode: args
        })
        space.saveSettings({ mode: args })
        return this.say(chatId, `Modo: ${args}`)
      }
      case "stop":
        state.running?.abort()
        return this.say(
          chatId,
          state.running ? "Detenido." : "No estaba trabajando."
        )
      case "undo": {
        if (state.running)
          return this.say(chatId, "Estoy trabajando: /stop primero.")
        const dir = checkpointDir(space.session(this.threadOf(current, space)))
        if (!(await previewUndo(dir))) {
          return this.say(chatId, "No hay cambios para deshacer.")
        }
        const undone = await undoLast(dir, async (target) => {
          const info = await stat(target)
          await sendToRecycleBin(target, info.isDirectory())
        })
        return this.say(
          chatId,
          [
            "Deshecho:",
            ...(undone?.changes ?? []),
            ...(undone?.notes ?? [])
          ].join("\n")
        )
      }
      case "sethome":
        setHome(current.telegramId)
        return this.say(chatId, "Aquí te llegarán los trabajos programados.")
      case "status": {
        const threadId = this.threadOf(current, space)
        const thread = space.store.thread(threadId)
        await this.say(
          chatId,
          [
            `Modelo: ${space.settings().model ?? "ninguno"}`,
            `Modo: ${thread?.permissionMode ?? "manual"}`,
            `Conversación: ${thread?.title ?? "—"}`,
            state.running ? "Trabajando…" : ""
          ]
            .filter(Boolean)
            .join("\n")
        )
        // Lo pendiente otra vez (los botones de antes pudieron vencer).
        const last = space.store.messages<UIMessage>(threadId).at(-1) ?? null
        const pending = pendingOf(last?.role === "assistant" ? last : null)
        if (!state.running)
          await this.ask(current, pending.approvals, pending.questions)
        return
      }
      case "unlink":
        unlink(current.telegramId)
        return this.say(
          chatId,
          "Listo: este Telegram ya no está unido a tu servidor."
        )
      default:
        // /code, /study, /init, /compact… van al motor.
        if (state.running)
          return this.say(chatId, "Estoy trabajando: /stop primero.")
        return this.turn(current, space, text)
    }
  }

  // --- Trabajos programados -------------------------------------------------

  /** Corre los trabajos que tocan y los manda al chat de /sethome. */
  async runJobs() {
    for (const user of listUsers()) {
      // Solo la dueña crea trabajos (las invitadas no tienen job_manage hasta D8).
      if (user.role !== "admin") continue
      const space = spaceFor(user)
      const home = linksOf(user.id).find((item) => item.home)
      const resolve = this.options.resolver?.(space) ?? space.resolve
      const outcomes = await runDueJobs(
        space.store.dataDir,
        async (job) => {
          const resolved = await resolve(job.model)
          if ("error" in resolved) throw new Error(resolved.error)
          return createCliHost({
            resolved,
            config: { auxModel: space.settings().auxModel },
            folder: job.workspace ?? space.folderFor(),
            store: space.store,
            interactive: false,
            resolve,
            limits: { ...space.limits, surface: "headless" }
          })
        },
        async (job, _prompt, answer) => saveResult(space, job, answer)
      ).catch(() => [])
      for (const outcome of outcomes) {
        if (!home || outcome.job.deliver === "none" || !outcome.text) continue
        await this.say(
          home.chatId,
          `⏰ ${outcome.job.title}${outcome.status === "error" ? " (falló)" : ""}\n\n${outcome.text}`
        )
      }
    }
  }

  // --- Utilidades -----------------------------------------------------------

  private state(chatId: number): ChatState {
    let state = this.chats.get(chatId)
    if (!state) {
      state = {
        running: null,
        buttons: new Map(),
        clarify: null,
        plan: null,
        awaiting: null,
        sent: new Map()
      }
      this.chats.set(chatId, state)
    }
    return state
  }

  private say(chatId: number, text: string) {
    return this.options.bot.send(chatId, text)
  }
}

/** El resultado como dos mensajes en la conversación del trabajo. */
function saveResult(space: UserSpace, job: AgentJob, answer: string) {
  if (!job.threadId || !space.store.thread(job.threadId)) return
  const now = new Date().toISOString()
  space.store.saveMessage(job.threadId, {
    id: randomUUID(),
    role: "user",
    parts: [{ type: "text", text: `⏰ ${job.title} (trabajo programado)` }],
    metadata: { createdAt: now }
  })
  space.store.saveMessage(job.threadId, {
    id: randomUUID(),
    role: "assistant",
    parts: [{ type: "text", text: answer }],
    metadata: { model: job.model, createdAt: now }
  })
}
