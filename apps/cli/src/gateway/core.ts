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
  type Buttons,
  type Channel,
  type ChannelId,
  type Inbound,
  type Press,
  logError,
  safeFileName
} from "./channel"
import {
  type ChannelLink,
  channelLinkOf,
  channelLinksOf,
  consumeCode,
  deleteOutbox,
  homeOf,
  linkChannel,
  pendingOutbox,
  setChannelHome,
  setChannelThread,
  unlinkChannel
} from "./links"
import { type Transcriber, transcribe as whisper } from "./voice"

/*
 * El núcleo de `mayo gateway`: el agente de cada persona en sus canales.
 * Cada cuenta (de Telegram, WhatsApp, Discord, Slack o correo) queda unida a
 * una persona (links.ts) y trabaja con lo suyo (su carpeta, su memoria, sus
 * claves). Como en la TUI: permisos, preguntas y el plan con botones (o con
 * texto si el canal no tiene); lo que escribas mientras trabaja le llega al
 * agente; notas de voz, fotos y archivos; los trabajos programados y los
 * webhooks llegan al chat de /sethome.
 */

export interface CoreOptions {
  channels: Channel[]
  /** Pruebas: el modelo de cada persona. */
  resolver?: (space: UserSpace) => ModelResolver
  transcribe?: Transcriber
  /** A quien no está unido: una respuesta corta o silencio. */
  unknown?: "reply" | "ignore"
  /** Cada cuánto se miran los trabajos programados (0 = nunca). */
  jobsEveryMs?: number
  /** Cada cuánto se entrega la bandeja de salida (0 = nunca). */
  outboxEveryMs?: number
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

/** Una opción que se elige escribiendo (canales sin botones). */
interface Choice {
  text: string
  data: string
  aliases: string[]
}

interface ChatState {
  running: AbortController | null
  buttons: Map<string, ButtonAction & { senderId: string }>
  clarify: Clarify | null
  plan: string | null
  /** El próximo texto responde a esto (en vez de ser un mensaje nuevo). */
  awaiting: "clarify-other" | "plan-changes" | null
  /** Lo que se puede elegir escribiendo (sin botones). */
  choices: Choice[] | null
  /** Cuánto texto de cada respuesta ya se mandó (sigue tras un permiso). */
  sent: Map<string, number>
}

export const COMMANDS = [
  { command: "new", description: "Conversación nueva" },
  { command: "model", description: "Ver o cambiar el modelo" },
  { command: "mode", description: "manual, auto o plan" },
  { command: "undo", description: "Deshacer el último turno" },
  { command: "stop", description: "Detener la respuesta" },
  { command: "sethome", description: "Aquí llegan los trabajos programados" },
  { command: "status", description: "Modelo, modo y lo pendiente" },
  { command: "unlink", description: "Desconectar esta cuenta" },
  { command: "help", description: "Ayuda" }
]

const HELP = [
  "Escríbeme lo que necesitas; también notas de voz, fotos y archivos (quedan en tu carpeta).",
  "Mientras trabajo, lo que escribas me llega. /stop me detiene.",
  "",
  ...COMMANDS.map((item) => `/${item.command} — ${item.description}`)
].join("\n")

const YES = ["si", "s", "yes", "y", "ok", "dale", "vale", "claro", "aprobar"]
const NO = ["no", "n", "nop", "negar", "cancelar"]
const ALWAYS = ["siempre", "always"]

/** «Sí», «sí.» y «SI» son lo mismo. */
function normalize(text: string) {
  return text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[¡!¿?.,;:«»"'()]/g, "")
    .trim()
}

export class ChannelGateway {
  private readonly chats = new Map<string, ChatState>()
  private readonly byId = new Map<ChannelId, Channel>()
  private timers: NodeJS.Timeout[] = []
  private readonly transcribe: Transcriber

  constructor(protected readonly options: CoreOptions) {
    this.transcribe = options.transcribe ?? whisper
    for (const channel of options.channels) this.byId.set(channel.id, channel)
  }

  get channels() {
    return [...this.byId.values()]
  }

  /** Conecta cada canal (si uno falla, los demás siguen) y arranca los relojes. */
  async start() {
    const started: { channel: Channel; name: string }[] = []
    const failed: { channel: Channel; error: string }[] = []
    for (const channel of this.byId.values()) {
      try {
        const { name } = await channel.start({
          message: (message) => this.onInbound(channel, message),
          press: (press) => this.onPress(channel, press)
        })
        started.push({ channel, name })
      } catch (error) {
        failed.push({ channel, error: (error as Error).message })
        this.byId.delete(channel.id)
      }
    }
    const jobs = this.options.jobsEveryMs ?? 60_000
    if (jobs > 0) {
      this.timers.push(setInterval(() => void this.runJobs(), jobs))
    }
    const outbox = this.options.outboxEveryMs ?? 3_000
    if (outbox > 0) {
      this.timers.push(setInterval(() => void this.drainOutbox(), outbox))
    }
    return { started, failed }
  }

  stop() {
    for (const timer of this.timers) clearInterval(timer)
    this.timers = []
    for (const channel of this.byId.values()) channel.stop()
    for (const state of this.chats.values()) state.running?.abort()
  }

  /** Un mensaje de un canal (también lo usan las pruebas). */
  async onInbound(channel: Channel, message: Inbound) {
    if (!message.private) return
    const current = channelLinkOf(channel.id, message.senderId)
    if (!current) return this.onStranger(channel, message)
    const user = listUsers().find((item) => item.id === current.userId)
    if (!user) {
      unlinkChannel(channel.id, message.senderId)
      return this.say(channel, message.chatId, "Ya no estás en este servidor.")
    }
    return this.onMessage(channel, message, current, spaceFor(user))
  }

  // --- Quien no está unido: el código ----------------------------------------

  private async onStranger(channel: Channel, message: Inbound) {
    const candidates = message.codeIn ?? [message.text]
    let code: string | undefined
    for (const raw of candidates) {
      const text = (raw ?? "").trim()
      code =
        /^[/!]start\s+([A-Za-z0-9]{8})$/.exec(text)?.[1] ??
        /^([A-Za-z0-9]{8})$/.exec(text)?.[1]
      if (code) break
    }
    const quiet = this.options.unknown === "ignore" || !channel.replyToStrangers
    if (!code) {
      if (quiet) return
      return this.say(
        channel,
        message.chatId,
        `Hola. Soy el agente de un servidor de May-O. Para usarme, pide tu código de ${channel.label} en tu servidor y escríbeme ${channel.pairHint}.`
      )
    }
    const result = consumeCode(channel.id, message.senderId, code)
    if (!result.ok) {
      return this.say(
        channel,
        message.chatId,
        result.reason === "blocked"
          ? "Demasiados códigos equivocados. Espera una hora."
          : `Ese código no sirve o ya venció. Te quedan ${result.left} intentos.`
      )
    }
    const user = listUsers().find((item) => item.id === result.userId)
    if (!user) {
      return this.say(channel, message.chatId, "Esa persona ya no existe.")
    }
    linkChannel({
      channel: channel.id,
      externalId: message.senderId,
      userId: user.id,
      chatId: message.chatId,
      name: message.senderName
    })
    // La primera cuenta de la persona recibe los trabajos programados.
    if (channelLinksOf(user.id).length === 1) {
      setChannelHome(channel.id, message.senderId)
    }
    return this.say(channel, message.chatId, `Listo, ${user.name}. ${HELP}`)
  }

  // --- Mensajes de una persona -------------------------------------------------

  private async onMessage(
    channel: Channel,
    message: Inbound,
    current: ChannelLink,
    space: UserSpace
  ) {
    const { chatId } = current
    const state = this.state(current)
    let text = message.text.trim()
    // Slack se queda con lo que empieza con "/": ahí (y en todos) vale "!".
    if (/^![a-z]/i.test(text)) text = `/${text.slice(1)}`

    if (state.choices && text) {
      const choice = this.match(state.choices, text)
      state.choices = null
      if (choice) {
        return this.onPress(channel, {
          senderId: message.senderId,
          chatId,
          data: choice.data,
          ack: async () => undefined
        })
      }
    }

    if (text.startsWith("/"))
      return this.onCommand(channel, text, current, space)

    if (state.awaiting && text) {
      return this.onAwaited(channel, text, current, space)
    }

    let prompt = text
    try {
      if (message.voice) {
        await channel.typing?.(chatId)
        const data = await message.voice.download()
        const heard = await this.transcribe(data, message.voice.name, space.key)
        if (!heard)
          return this.say(channel, chatId, "No entendí la nota de voz.")
        await this.say(channel, chatId, `🎤 «${heard}»`)
        prompt = [heard, text].filter(Boolean).join("\n\n")
      }
      const saved: string[] = []
      for (const file of message.files ?? []) {
        saved.push(await this.saveAttachment(channel, file, space))
      }
      if (saved.length) {
        prompt = `${text || (saved.length > 1 ? "Te mandé unos archivos." : "Te mandé un archivo.")}\n\n${saved
          .map((item) => `[Adjunto guardado en ${item}]`)
          .join("\n")}`
      }
    } catch (error) {
      return this.say(channel, chatId, (error as Error).message)
    }
    if (!prompt) return

    if (state.running) {
      // Encaminar: le llega en el siguiente paso.
      space.store.pushSteer(this.threadOf(current, space), prompt)
      return this.say(channel, chatId, "→ Se lo paso.")
    }
    return this.turn(channel, current, space, prompt)
  }

  private async saveAttachment(
    channel: Channel,
    file: { name: string; download: () => Promise<Buffer> },
    space: UserSpace
  ) {
    const data = await file.download()
    const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-")
    const folder = space.folderFor(channel.id)
    const name = `${stamp}-${safeFileName(file.name)}`
    mkdirSync(folder, { recursive: true })
    writeFileSync(path.join(folder, name), data)
    return path.join(path.relative(space.folderFor(), folder), name)
  }

  private threadOf(current: ChannelLink, space: UserSpace) {
    if (current.threadId && space.store.thread(current.threadId)) {
      return current.threadId
    }
    const id = newThread(
      space.store,
      space.folderFor(),
      space.settings().mode ?? "manual"
    )
    setChannelThread(current.channel, current.externalId, id)
    current.threadId = id
    return id
  }

  /** Un turno (con texto) o seguir tras responder botones (sin texto). */
  private async turn(
    channel: Channel,
    current: ChannelLink,
    space: UserSpace,
    text?: string
  ) {
    const { chatId } = current
    const state = this.state(current)
    const threadId = this.threadOf(current, space)
    const modelId = space.settings().model
    if (!modelId) {
      return this.say(
        channel,
        chatId,
        "Primero elige un modelo: /model proveedor:modelo"
      )
    }
    const resolve = this.options.resolver?.(space) ?? space.resolve
    const resolved = await resolve(modelId)
    if ("error" in resolved) return this.say(channel, chatId, resolved.error)

    const controller = new AbortController()
    state.running = controller
    const progress = this.progress(channel, chatId)
    const typing = channel.typing
      ? setInterval(() => void channel.typing?.(chatId), 4000)
      : null
    void channel.typing?.(chatId)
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
      await this.sendAnswer(channel, current, outcome.message)
      if (outcome.error) await this.say(channel, chatId, `⚠️ ${outcome.error}`)
      await this.ask(channel, current, outcome.approvals, outcome.questions)
    } finally {
      if (typing) clearInterval(typing)
      state.running = null
    }
  }

  /** Una línea por herramienta en un mensaje que se va editando (si el canal edita). */
  private progress(channel: Channel, chatId: string) {
    const lines: string[] = []
    const seen = new Set<string>()
    let messageId = ""
    let last = 0
    let pending: Promise<unknown> = Promise.resolve()
    const render = () =>
      lines.length > 8
        ? [`… ${lines.length - 8} más`, ...lines.slice(-8)].join("\n")
        : lines.join("\n")
    const push = (force = false) => {
      if (lines.length === 0 || !channel.edit) return
      if (!force && Date.now() - last < 1200) return
      last = Date.now()
      pending = pending
        .then(async () => {
          if (messageId) await channel.edit!(chatId, messageId, render())
          else messageId = await channel.send(chatId, render())
        })
        .catch((error) => logError(channel.id, error))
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
  private async sendAnswer(
    channel: Channel,
    current: ChannelLink,
    message: UIMessage | null
  ) {
    if (!message) return
    const state = this.state(current)
    const text = message.parts
      .map((part) => (part.type === "text" ? part.text : ""))
      .join("")
      .trim()
    const already = state.sent.get(message.id) ?? 0
    const fresh = text.slice(already).trim()
    state.sent.set(message.id, text.length)
    if (fresh) await this.say(channel, current.chatId, fresh)
  }

  // --- Lo que espera a la persona: botones o texto ------------------------------

  /** ¿Este canal pregunta con texto (sin botones suficientes)? */
  private textual(channel: Channel, buttons = 3) {
    return channel.maxButtons < buttons
  }

  /**
   * Manda una pregunta con botones; si no caben, con texto: la persona
   * responde con el número, la palabra («sí», «siempre», «no») o la opción.
   */
  private async offer(
    channel: Channel,
    current: ChannelLink,
    text: string,
    buttons: Buttons,
    aliases: Record<string, string[]> = {}
  ) {
    const flat = buttons.flat()
    if (flat.length <= channel.maxButtons) {
      return channel.send(current.chatId, text, buttons)
    }
    const state = this.state(current)
    state.choices = flat.map((button) => ({
      text: button.text,
      data: button.data,
      aliases: aliases[button.text] ?? []
    }))
    const words = flat
      .filter((button) => aliases[button.text])
      .map((button) => `«${button.text.toLowerCase()}»`)
    const how = words.length
      ? `Responde ${words.slice(0, -1).join(", ")}${words.length > 1 ? " o " : ""}${words.at(-1)}.`
      : "Responde con el número."
    const list = words.length
      ? ""
      : `\n\n${flat.map((button, index) => `${index + 1}. ${button.text}`).join("\n")}`
    return channel.send(current.chatId, `${text}${list}\n\n${how}`)
  }

  private match(choices: Choice[], text: string): Choice | null {
    const wanted = normalize(text.split("\n")[0] ?? "")
    if (!wanted) return null
    const number = /^(\d{1,2})$/.exec(wanted)?.[1]
    if (number) return choices[Number(number) - 1] ?? null
    return (
      choices.find(
        (choice) =>
          normalize(choice.text) === wanted ||
          choice.aliases.some((alias) => normalize(alias) === wanted)
      ) ?? null
    )
  }

  private async ask(
    channel: Channel,
    current: ChannelLink,
    approvals: PendingApproval[],
    questions: PendingQuestion[]
  ) {
    const state = this.state(current)
    // Sin botones se pregunta de a uno (lo demás, al responder).
    const asked = this.textual(channel) ? approvals.slice(0, 1) : approvals
    for (const approval of asked) {
      const key = this.button(current, { kind: "approval", approval })
      const command = approval.tool === "sh_run" || approval.tool === "sh_start"
      await this.offer(
        channel,
        current,
        `¿Permitir?\n${describeTool(approval.tool, approval.input)}`,
        [
          [
            { text: "Sí", data: `y:${key}` },
            ...(command ? [{ text: "Siempre", data: `a:${key}` }] : []),
            { text: "No", data: `n:${key}` }
          ]
        ],
        { Sí: YES, Siempre: ALWAYS, No: NO }
      )
    }
    const question = questions[0]
    if (approvals.length > 0 || !question) return
    if (question.tool === "plan_exit") {
      state.plan = question.toolCallId
      const plan = String((question.input as { plan?: string })?.plan ?? "")
      const key = this.button(current, { kind: "plan", choice: "auto" })
      await this.offer(channel, current, `El plan:\n\n${plan}`, [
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
    await this.askClarify(channel, current)
  }

  private async askClarify(channel: Channel, current: ChannelLink) {
    const state = this.state(current)
    const clarify = state.clarify
    const question = clarify?.questions[clarify.index]
    if (!clarify || !question) return
    const buttons: Buttons = question.options.map((option, index) => [
      {
        text: option.label,
        data: `c:${this.button(current, { kind: "clarify", question: clarify.index, option: index })}`
      }
    ])
    buttons.push([
      {
        text: "Otra respuesta…",
        data: `c:${this.button(current, { kind: "clarify", question: clarify.index, option: "other" })}`
      }
    ])
    await this.offer(channel, current, question.question, buttons)
  }

  private button(current: ChannelLink, action: ButtonAction): string {
    const key = randomBytes(6).toString("base64url")
    const state = this.state(current)
    state.buttons.set(key, { ...action, senderId: current.externalId })
    // Que no crezca sin fin.
    if (state.buttons.size > 200) {
      state.buttons.delete(state.buttons.keys().next().value!)
    }
    return key
  }

  /** Alguien pulsó un botón (o eligió escribiendo). */
  async onPress(channel: Channel, press: Press) {
    const [kind, key] = press.data.split(":")
    const current = channelLinkOf(channel.id, press.senderId)
    if (!key || !current) {
      return press.ack(current ? undefined : "Ese botón ya no sirve.")
    }
    const state = this.state(current)
    const action = state.buttons.get(key)
    if (!action || action.senderId !== press.senderId) {
      return press.ack("Ese botón ya no sirve. Escribe /status.")
    }
    const user = listUsers().find((item) => item.id === current.userId)
    if (!user) return press.ack()
    const space = spaceFor(user)
    const session = space.session(this.threadOf(current, space))
    state.buttons.delete(key)
    const chatId = current.chatId
    const mark = async (text: string) => {
      if (press.messageId && channel.edit) {
        await channel.edit(press.chatId, press.messageId, text)
      }
    }

    if (action.kind === "approval") {
      const approved = kind !== "n"
      if (kind === "a") {
        const result = allowAlways(
          space.store,
          action.approval.tool,
          action.approval.input
        )
        if ("error" in result) await this.say(channel, chatId, result.error)
      }
      answerApproval(session, action.approval.approvalId, approved)
      await press.ack()
      await mark(
        `${approved ? "✓" : "✗"} ${describeTool(action.approval.tool, action.approval.input)}`
      )
    }

    if (action.kind === "plan") {
      await press.ack()
      if (kind === "pc") {
        state.awaiting = "plan-changes"
        return this.say(channel, chatId, "¿Qué cambio en el plan?")
      }
      const choice = kind === "pa" ? "auto" : "manual"
      answerPlan(session, state.plan ?? "", { choice })
      state.plan = null
      await mark(
        `Plan aprobado (${choice === "auto" ? "Automático" : "Manual"}).`
      )
    }

    if (action.kind === "clarify") {
      await press.ack()
      const clarify = state.clarify
      const question = clarify?.questions[action.question]
      if (!clarify || !question) return
      if (action.option === "other") {
        state.awaiting = "clarify-other"
        return this.say(channel, chatId, "Escribe tu respuesta.")
      }
      const label = question.options[action.option]?.label ?? ""
      await mark(`${question.question}\n→ ${label}`)
      return this.answerClarify(channel, current, space, label)
    }

    return this.continueIfReady(channel, current, space)
  }

  private async onAwaited(
    channel: Channel,
    text: string,
    current: ChannelLink,
    space: UserSpace
  ) {
    const state = this.state(current)
    const awaiting = state.awaiting
    state.awaiting = null
    if (awaiting === "clarify-other") {
      return this.answerClarify(channel, current, space, text)
    }
    if (awaiting === "plan-changes" && state.plan) {
      const session = space.session(this.threadOf(current, space))
      answerPlan(session, state.plan, { choice: "changes", feedback: text })
      state.plan = null
      return this.continueIfReady(channel, current, space)
    }
  }

  private async answerClarify(
    channel: Channel,
    current: ChannelLink,
    space: UserSpace,
    answer: string
  ) {
    const state = this.state(current)
    const clarify = state.clarify
    if (!clarify) return
    clarify.answers[clarify.questions[clarify.index].question] = answer
    clarify.index += 1
    if (clarify.index < clarify.questions.length) {
      return this.askClarify(channel, current)
    }
    state.clarify = null
    const session = space.session(this.threadOf(current, space))
    answerTool(session, clarify.toolCallId, { answers: clarify.answers })
    return this.continueIfReady(channel, current, space)
  }

  /** Cuando ya respondiste todo lo pendiente, el turno sigue. */
  private async continueIfReady(
    channel: Channel,
    current: ChannelLink,
    space: UserSpace
  ) {
    const threadId = this.threadOf(current, space)
    const last = space.store.messages<UIMessage>(threadId).at(-1) ?? null
    const pending = pendingOf(last?.role === "assistant" ? last : null)
    const state = this.state(current)
    if (pending.approvals.length > 0 || pending.questions.length > 0) {
      // Sin botones se preguntó de a uno: ahora el siguiente.
      if (
        this.textual(channel) &&
        !state.choices &&
        !state.clarify &&
        pending.approvals.length > 0
      ) {
        await this.ask(channel, current, pending.approvals, pending.questions)
      }
      return
    }
    if (state.running) return
    return this.turn(channel, current, space)
  }

  // --- Comandos -------------------------------------------------------------

  private async onCommand(
    channel: Channel,
    text: string,
    current: ChannelLink,
    space: UserSpace
  ) {
    const { chatId } = current
    const [raw, ...rest] = text.split(/\s+/)
    const command = raw.slice(1).replace(/@.*$/, "").toLowerCase()
    const args = rest.join(" ").trim()
    const state = this.state(current)
    switch (command) {
      case "start":
      case "help":
        return this.say(channel, chatId, HELP)
      case "new": {
        state.clarify = null
        state.awaiting = null
        state.choices = null
        const id = newThread(
          space.store,
          space.folderFor(),
          space.settings().mode ?? "manual"
        )
        setChannelThread(current.channel, current.externalId, id)
        return this.say(channel, chatId, "Conversación nueva.")
      }
      case "model": {
        if (!args) {
          return this.say(
            channel,
            chatId,
            `Modelo: ${space.settings().model ?? "ninguno"}. Cámbialo con /model proveedor:modelo`
          )
        }
        const resolve = this.options.resolver?.(space) ?? space.resolve
        const resolved = await resolve(args)
        if ("error" in resolved)
          return this.say(channel, chatId, resolved.error)
        space.saveSettings({ model: args })
        return this.say(channel, chatId, `Modelo: ${args}`)
      }
      case "mode": {
        if (args !== "manual" && args !== "auto" && args !== "plan") {
          return this.say(
            channel,
            chatId,
            "Los modos: /mode manual, /mode auto o /mode plan."
          )
        }
        space.store.updateThread(this.threadOf(current, space), {
          permissionMode: args
        })
        space.saveSettings({ mode: args })
        return this.say(channel, chatId, `Modo: ${args}`)
      }
      case "stop":
        state.running?.abort()
        return this.say(
          channel,
          chatId,
          state.running ? "Detenido." : "No estaba trabajando."
        )
      case "undo": {
        if (state.running) {
          return this.say(channel, chatId, "Estoy trabajando: /stop primero.")
        }
        const dir = checkpointDir(space.session(this.threadOf(current, space)))
        if (!(await previewUndo(dir))) {
          return this.say(channel, chatId, "No hay cambios para deshacer.")
        }
        const undone = await undoLast(dir, async (target) => {
          const info = await stat(target)
          await sendToRecycleBin(target, info.isDirectory())
        })
        return this.say(
          channel,
          chatId,
          [
            "Deshecho:",
            ...(undone?.changes ?? []),
            ...(undone?.notes ?? [])
          ].join("\n")
        )
      }
      case "sethome":
        setChannelHome(current.channel, current.externalId)
        return this.say(
          channel,
          chatId,
          "Aquí te llegarán los trabajos programados y los webhooks."
        )
      case "status": {
        const threadId = this.threadOf(current, space)
        const thread = space.store.thread(threadId)
        await this.say(
          channel,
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
        if (!state.running) {
          await this.ask(channel, current, pending.approvals, pending.questions)
        }
        return
      }
      case "unlink":
        unlinkChannel(current.channel, current.externalId)
        return this.say(
          channel,
          chatId,
          `Listo: este ${channel.label} ya no está unido a tu servidor.`
        )
      default:
        // /code, /study, /init, /compact… van al motor.
        if (state.running) {
          return this.say(channel, chatId, "Estoy trabajando: /stop primero.")
        }
        return this.turn(channel, current, space, text)
    }
  }

  // --- Entregas: trabajos programados y bandeja de salida ------------------------

  /** Al chat «home» de la persona, si su canal está conectado aquí. */
  async deliver(userId: string, text: string): Promise<boolean> {
    const home = homeOf(userId)
    const channel = home ? this.byId.get(home.channel) : undefined
    if (!home || !channel) return false
    await this.say(channel, home.chatId, text)
    return true
  }

  /** Corre los trabajos que tocan y los manda al chat de /sethome. */
  async runJobs() {
    for (const user of listUsers()) {
      // Solo la dueña crea trabajos (las invitadas no tienen job_manage hasta D8).
      if (user.role !== "admin") continue
      const space = spaceFor(user)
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
        if (outcome.job.deliver === "none" || !outcome.text) continue
        await this.deliver(
          user.id,
          `⏰ ${outcome.job.title}${outcome.status === "error" ? " (falló)" : ""}\n\n${outcome.text}`
        ).catch((error) => logError("jobs", error))
      }
    }
  }

  /** Lo que `serve` dejó para entregar (resultados de webhooks). */
  async drainOutbox() {
    for (const item of pendingOutbox()) {
      const home = homeOf(item.userId)
      // Sin «home» no hay a dónde: queda en su conversación y se descarta.
      if (!home) {
        deleteOutbox(item.id)
        continue
      }
      // Su canal no corre en este gateway: espera (hasta 24 h).
      if (!this.byId.has(home.channel)) continue
      try {
        await this.deliver(item.userId, item.text)
        deleteOutbox(item.id)
      } catch (error) {
        logError(home.channel, error)
      }
    }
  }

  // --- Utilidades -----------------------------------------------------------

  private state(current: ChannelLink): ChatState {
    const id = `${current.channel}:${current.chatId}`
    let state = this.chats.get(id)
    if (!state) {
      state = {
        running: null,
        buttons: new Map(),
        clarify: null,
        plan: null,
        awaiting: null,
        choices: null,
        sent: new Map()
      }
      this.chats.set(id, state)
    }
    return state
  }

  private say(channel: Channel, chatId: string, text: string) {
    return channel.send(chatId, text)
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
