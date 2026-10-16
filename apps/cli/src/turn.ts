import {
  type LanguageModelUsage,
  type ToolSet,
  type UIMessage,
  type UIMessageChunk,
  convertToModelMessages,
  createUIMessageStream,
  getToolName,
  isToolUIPart,
  readUIMessageStream
} from "ai"
import { randomUUID } from "node:crypto"
import path from "node:path"
import {
  type AgentHost,
  INIT_PROMPT,
  type MainProfileId,
  PR_PROMPT,
  ShadowGit,
  createCheckpoint,
  expandAgentMention,
  expandCustomCommand,
  expandSkillCommand,
  forcedProfile,
  isContextOverflow,
  isGitRepo,
  isMainProfile,
  partsTouchedExternal,
  prepareHistory,
  reviewConversation,
  runAgent,
  shouldReview
} from "@may-o/agent"
import { type AgentEvent, toDataPart } from "@may-o/agent/protocol"
import type { CliConfig, PermissionMode } from "./config"
import { type HostLimits, createCliHost } from "./host"
import type { ModelResolver, ResolvedModel } from "./models"
import type { CliSession } from "./session"

/*
 * Un turno del agente en la terminal: lo mismo que hace la ruta de Work del
 * escritorio (app/api/work/route.ts), sin HTTP. Guarda la pregunta, elige el
 * perfil, compacta si hace falta, saca la foto para deshacer, corre el motor y
 * va devolviendo la respuesta mientras se escribe. Si el modelo pide permiso o
 * pregunta algo (clarify, plan_exit), el turno se pausa: la cara responde con
 * `answerApproval` / `answerTool` y vuelve a llamar `runTurn` sin texto.
 */

export interface PendingApproval {
  approvalId: string
  toolCallId: string
  tool: string
  input: unknown
}

export interface PendingQuestion {
  toolCallId: string
  tool: "clarify" | "plan_exit"
  input: unknown
}

export interface TurnOutcome {
  message: UIMessage | null
  approvals: PendingApproval[]
  questions: PendingQuestion[]
  error: string | null
  usage: LanguageModelUsage | null
  /** Lo que gastó el último paso (cuánto del contexto está en uso ahora). */
  lastStep?: LanguageModelUsage | null
  /** Dólares que reportó el proveedor (OpenRouter), si los reportó. */
  cost?: number | null
}

export interface TurnInput {
  session: CliSession
  resolved: ResolvedModel
  config: CliConfig
  /** Lo que escribió la persona; sin texto, sigue tras un permiso o una pregunta. */
  text?: string
  /** Archivos adjuntos con @ (van como otra parte del mensaje). */
  attachments?: string
  interactive: boolean
  abortSignal?: AbortSignal
  onMessage?: (message: UIMessage) => void
  onEvent?: (event: AgentEvent) => void
  /** Modelos auxiliares (el servidor: con las claves de esa persona). */
  resolve?: ModelResolver
  /** Lo que el servidor limita (jaula, herramientas). */
  limits?: HostLimits
  /**
   * El pedido trae contenido de afuera (un webhook): el turno arranca
   * «contaminado» y escribir o ejecutar pide permiso (sin nadie, se niega).
   */
  tainted?: boolean
}

export interface StartedTurn {
  /** Las partes de la respuesta para otra cara (SSE de `mayo serve`). */
  stream: ReadableStream<UIMessageChunk>
  /** Cuando terminó y quedó guardada. */
  done: Promise<TurnOutcome>
}

/** Un turno en la terminal: corre y espera el resultado. */
export async function runTurn(input: TurnInput): Promise<TurnOutcome> {
  const { stream, done } = await startTurn(input)
  void stream.cancel()
  return done
}

/**
 * Arranca un turno: devuelve el stream de la respuesta (para quien lo quiera
 * mandar) y una promesa con el resultado. Se guarda aunque nadie lea el stream.
 */
export async function startTurn(input: TurnInput): Promise<StartedTurn> {
  const { session, resolved } = input
  const { store, threadId, folder } = session
  const thread = store.thread(threadId)
  if (!thread) throw new Error("No encontramos esta conversación.")

  // 1. La pregunta guardada (la primera también nombra la conversación).
  if (input.text !== undefined) {
    const text = input.text.trim()
    if (store.messages(threadId).length === 0) {
      store.updateThread(threadId, { title: titleOf(text) })
    }
    store.saveMessage(threadId, {
      id: randomUUID(),
      role: "user",
      parts: [
        { type: "text", text },
        ...(input.attachments
          ? [{ type: "text" as const, text: input.attachments }]
          : [])
      ],
      metadata: { createdAt: new Date().toISOString() }
    })
  }
  const stored = withoutPendingTools(store.messages<UIMessage>(threadId))
  const lastQuestion = stored.findLast((item) => item.role === "user")
  const turnId = (lastQuestion?.id ?? "turno").replace(/[^a-z0-9-]/gi, "-")
  const questionText = textOf(lastQuestion)

  // 2. El host: los eventos del motor llegan a la cara y a la respuesta.
  const pending: AgentEvent[] = []
  let emitNow: ((event: AgentEvent) => void) | null = null
  const host = await createCliHost({
    resolved,
    config: input.config,
    folder,
    store,
    interactive: input.interactive,
    resolve: input.resolve,
    limits: input.limits,
    emit: (event) => {
      input.onEvent?.(event)
      if (emitNow) emitNow(event)
      else pending.push(event)
    }
  })

  // 3. El perfil: el modo Plan manda; /code, /study, /assistant lo cambian.
  let profile: MainProfileId = isMainProfile(thread.profile)
    ? thread.profile
    : "codigo"
  const forced = forcedProfile(questionText)
  if (thread.permissionMode === "plan") {
    profile = "plan"
  } else if (forced && input.text !== undefined) {
    profile = forced
    store.updateThread(threadId, { profile: forced })
    host.emit({ type: "profile.changed", profile: forced, reason: "forced" })
  }

  // 4. Contexto largo: el último resumen y, si no cabe, compactar ahora.
  const history = await prepareHistory({
    store,
    threadId,
    messages: stored,
    modelId: resolved.id,
    auxModel: host.auxModel,
    force:
      /^\/compact\b/i.test(questionText) ||
      store.meta(`forceCompact:${threadId}`) === "1",
    abortSignal: input.abortSignal
  })
  store.setMeta(`forceCompact:${threadId}`, "0")
  if (history.compacted && history.summary) {
    host.emit({ type: "session.compacted", summary: history.summary })
  }
  const forModel = expandCommands(history.messages, lastQuestion?.id, host)
  const toModelMessages = async (tools: ToolSet) => {
    const converted = await convertToModelMessages(forModel, {
      tools,
      convertDataPart: (part) =>
        part.type === "data-steer"
          ? {
              type: "text",
              text: `<encaminar>${(part.data as { text: string }).text}</encaminar>`
            }
          : undefined
    })
    return history.preface
      ? [{ role: "user" as const, content: history.preface }, ...converted]
      : converted
  }

  // 5. Deshacer: foto del repo solo al empezar un turno.
  if (stored.at(-1)?.role === "user" && isGitRepo(folder)) {
    await new ShadowGit(store.dataDir, folder)
      .snapshot()
      .then((snapshot) =>
        store.addEvent({
          threadId,
          turnId,
          kind: "snapshot",
          detail: snapshot.hash,
          undoable: true
        })
      )
      .catch(() => undefined)
  }

  // 6. El turno, en streaming.
  const lastAnswer = stored.at(-1)?.role === "assistant" ? stored.at(-1) : null
  const denials = (lastAnswer?.parts ?? []).filter(
    (part) => (part as { state?: string }).state === "output-denied"
  ).length
  let error: string | null = null
  let usage: LanguageModelUsage | null = null
  let lastStep: LanguageModelUsage | null = null
  let cost: number | null = null

  const stream = createUIMessageStream<UIMessage>({
    originalMessages: stored,
    generateId: randomUUID,
    execute: async ({ writer }) => {
      emitNow = (event) => {
        const part = toDataPart(event)
        if (part) writer.write(part as never)
      }
      for (const event of pending.splice(0)) emitNow(event)
      const { result } = await runAgent({
        host,
        threadId,
        turnId,
        profile,
        mode: thread.permissionMode === "auto" ? "auto" : "manual",
        allowed: new Set(),
        messages: toModelMessages,
        denials,
        tainted:
          input.tainted === true ||
          partsTouchedExternal(lastAnswer?.parts ?? []),
        checkpoint: createCheckpoint(checkpointDir(session), turnId),
        abortSignal: input.abortSignal
      })
      writer.merge(
        result.toUIMessageStream<UIMessage>({
          sendSources: true,
          onError: (failure) => {
            if (isContextOverflow(failure)) {
              store.setMeta(`forceCompact:${threadId}`, "1")
              error =
                "La conversación es demasiado larga para el modelo: la resumí. Vuelve a enviar tu mensaje."
            } else {
              error = friendly(failure)
            }
            return error
          },
          messageMetadata: ({ part }) => {
            if (part.type === "start") {
              return {
                model: resolved.id,
                createdAt: new Date().toISOString()
              }
            }
            if (part.type === "finish-step") {
              lastStep = part.usage
              const reported = (
                part.providerMetadata?.openrouter as
                  { usage?: { cost?: number } } | undefined
              )?.usage?.cost
              if (typeof reported === "number") cost = (cost ?? 0) + reported
            }
            if (part.type === "finish") {
              usage = part.totalUsage
              return { usage: part.totalUsage }
            }
          }
        })
      )
    },
    onStepEnd: ({ responseMessage }) => {
      if (hasContent(responseMessage))
        store.saveMessage(threadId, responseMessage)
    },
    onError: (failure) => {
      error ??= friendly(failure)
      return error
    }
  })

  const [forCaller, forUs] = stream.tee()
  const done = (async (): Promise<TurnOutcome> => {
    let message: UIMessage | null = lastAnswer ?? null
    for await (const update of readUIMessageStream<UIMessage>({
      message: lastAnswer ?? undefined,
      stream: forUs,
      onError: (failure) => {
        error ??= friendly(failure)
      }
    })) {
      message = update
      input.onMessage?.(update)
    }
    finish(message)
    if (input.abortSignal?.aborted) error ??= "Detenido."
    return { message, ...pendingOf(message), error, usage, lastStep, cost }
  })()
  return { stream: forCaller, done }

  function finish(message: UIMessage | null) {
    if (!message || message.role !== "assistant" || !hasContent(message)) return
    store.saveMessage(threadId, message)
    if (input.interactive && shouldReview(store, threadId)) {
      void reviewConversation({
        store,
        threadId,
        dataDir: store.dataDir,
        workspace: folder,
        model: host.auxModel()
      }).catch(() => undefined)
    }
  }
}

/** Lo que quedó esperando a la persona en la última respuesta. */
export function pendingOf(message: UIMessage | null) {
  const approvals: PendingApproval[] = []
  const questions: PendingQuestion[] = []
  for (const part of message?.parts ?? []) {
    if (!isToolUIPart(part)) continue
    const tool = getToolName(part)
    if (part.state === "approval-requested") {
      approvals.push({
        approvalId: part.approval.id,
        toolCallId: part.toolCallId,
        tool,
        input: part.input
      })
    }
    if (
      part.state === "input-available" &&
      (tool === "clarify" || tool === "plan_exit")
    ) {
      questions.push({ toolCallId: part.toolCallId, tool, input: part.input })
    }
  }
  return { approvals, questions }
}

/** Sí o no a un permiso (como `addToolApprovalResponse` del AI SDK). */
export function answerApproval(
  session: CliSession,
  approvalId: string,
  approved: boolean,
  reason?: string
) {
  updateLastAnswer(session, (part) =>
    part.state === "approval-requested" && part.approval.id === approvalId
      ? {
          ...part,
          state: "approval-responded",
          approval: { ...part.approval, approved, reason }
        }
      : part
  )
}

/** La respuesta de la persona a clarify o plan_exit (como `addToolOutput`). */
export function answerTool(
  session: CliSession,
  toolCallId: string,
  output: unknown
) {
  updateLastAnswer(session, (part) =>
    part.toolCallId === toolCallId && part.state === "input-available"
      ? { ...part, state: "output-available", output }
      : part
  )
}

/** Lo que eligió la persona sobre el plan: también cambia el modo de la conversación. */
export function answerPlan(
  session: CliSession,
  toolCallId: string,
  choice: { choice: "auto" | "manual" | "changes"; feedback?: string }
): PermissionMode | null {
  answerTool(session, toolCallId, choice)
  if (choice.choice === "changes") return null
  session.store.updateThread(session.threadId, {
    permissionMode: choice.choice,
    profile: "codigo"
  })
  return choice.choice
}

/** ¿La última respuesta ya tiene todo lo que pidió para seguir? */
export function readyToContinue(session: CliSession): boolean {
  const last = session.store.messages<UIMessage>(session.threadId).at(-1)
  if (last?.role !== "assistant") return false
  const { approvals, questions } = pendingOf(last)
  if (approvals.length > 0 || questions.length > 0) return false
  return last.parts.some(
    (part) =>
      isToolUIPart(part) &&
      (part.state === "approval-responded" ||
        (part.state === "output-available" &&
          ["clarify", "plan_exit"].includes(getToolName(part)) &&
          isLastStep(last, part)))
  )
}

function isLastStep(message: UIMessage, part: UIMessage["parts"][number]) {
  const start = message.parts.findLastIndex(
    (item) => item.type === "step-start"
  )
  return message.parts.indexOf(part) > start
}

type ToolPart = Extract<UIMessage["parts"][number], { toolCallId: string }>

function updateLastAnswer(
  session: CliSession,
  change: (part: ToolPart) => ToolPart
) {
  const { store, threadId } = session
  const last = store.messages<UIMessage>(threadId).at(-1)
  if (last?.role !== "assistant") return
  const parts = last.parts.map((part) =>
    isToolUIPart(part) ? change(part as ToolPart) : part
  )
  store.saveMessage(threadId, { ...last, parts } as UIMessage)
}

export function checkpointDir(session: CliSession) {
  return path.join(session.store.dataDir, "checkpoints", session.threadId)
}

// Los estados en que una herramienta ya tiene su resultado (o su "no").
const DONE = new Set(["output-available", "output-error", "output-denied"])

/**
 * Sin herramientas a medias (los proveedores rechazan una llamada sin
 * resultado). En el último mensaje se deja el permiso que acabas de responder.
 */
export function withoutPendingTools(messages: UIMessage[]): UIMessage[] {
  return messages.map((message, index) => {
    const last = index === messages.length - 1
    const parts = message.parts.filter((part) => {
      if (!isToolUIPart(part)) return true
      if (part.state === "output-available" && part.preliminary) return false
      return (
        DONE.has(part.state) || (last && part.state === "approval-responded")
      )
    })
    return parts.length === message.parts.length
      ? message
      : { ...message, parts }
  })
}

/**
 * Comandos que cambian lo que ve el modelo (lo guardado queda igual): /init
 * pide escribir el AGENTS.md; /compact ya se hizo; /code, /study y
 * /assistant solo cambian el perfil.
 */
function expandCommands(
  messages: UIMessage[],
  questionId: string | undefined,
  host: AgentHost
) {
  return messages.map((message) => {
    if (message.id !== questionId || message.role !== "user") return message
    return {
      ...message,
      parts: message.parts.map((part) => {
        if (part.type !== "text") return part
        const text = part.text.trim()
        if (/^\/init\b/i.test(text)) return { ...part, text: INIT_PROMPT }
        // /pr con notas: van al final («contra develop», «en borrador»).
        if (/^\/pr\b/i.test(text)) {
          const notes = text.replace(/^\/pr\b/i, "").trim()
          return {
            ...part,
            text: notes
              ? `${PR_PROMPT}\nNotas de la persona: ${notes}`
              : PR_PROMPT
          }
        }
        if (/^\/compact\b/i.test(text)) {
          return {
            ...part,
            text:
              text.replace(/^\/compact\b/i, "").trim() ||
              "Compacté la conversación. Resume en una frase dónde quedamos."
          }
        }
        // Los propios (.mayo/commands/): su texto con los argumentos.
        const custom = expandCustomCommand(text, {
          dataDir: host.dataDir,
          workspace: host.workspace
        })
        if (custom) return { ...part, text: custom.text }
        const context = { dataDir: host.dataDir, workspace: host.workspace }
        // `/skill …` y `@agente …` (la TUI los sugiere; el gateway también sirve).
        const skill = expandSkillCommand(text, context)
        if (skill) return { ...part, text: skill.text }
        const agent = expandAgentMention(text, context)
        if (agent) return { ...part, text: agent.text }
        const stripped = text.replace(/^\/(code|assistant|study)\b/i, "")
        return stripped !== text
          ? { ...part, text: stripped.trim() || "Hola" }
          : part
      })
    }
  })
}

function textOf(message: UIMessage | undefined) {
  return (message?.parts ?? [])
    .map((part) => (part.type === "text" ? part.text : ""))
    .join(" ")
    .trim()
}

function hasContent(message: UIMessage) {
  return message.parts.some(
    (part) =>
      (part.type === "text" && part.text.trim()) ||
      isToolUIPart(part) ||
      part.type.startsWith("data-")
  )
}

function titleOf(text: string) {
  const line = text.replace(/\s+/g, " ").trim()
  return line.length > 60 ? `${line.slice(0, 57)}…` : line || "Conversación"
}

/** Un error del proveedor, dicho para una persona. */
export function friendly(error: unknown): string {
  const text = error instanceof Error ? error.message : String(error)
  if (/401|unauthorized|invalid.*key|api key/i.test(text)) {
    return "El proveedor rechazó la clave. Revísala con `mayo setup`."
  }
  if (/429|rate limit|quota/i.test(text)) {
    return "El proveedor dice que hay demasiados pedidos o se acabó el saldo. Espera un poco o cambia de modelo."
  }
  if (/ECONNREFUSED|fetch failed|ENOTFOUND/i.test(text)) {
    return `No pude conectarme con el modelo (${text}). Corre \`mayo doctor\`.`
  }
  return text || "Algo falló con el modelo."
}
