import {
  type AgentHost,
  type AgentStore,
  INIT_PROMPT,
  INSIGHTS_PROMPT,
  type MainProfileId,
  PR_PROMPT,
  ShadowGit,
  computeInsights,
  expandCustomCommand,
  forcedProfile,
  formatInsights,
  isContextOverflow,
  isGitRepo,
  isMainProfile,
  partsTouchedExternal,
  prepareHistory,
  reviewConversation,
  runAgent,
  selectProfile,
  shouldReview
} from "@may-o/agent"
import { toDataPart } from "@may-o/agent/protocol"
import {
  type ToolSet,
  convertToModelMessages,
  createUIMessageStream,
  createUIMessageStreamResponse
} from "ai"
import { existsSync } from "node:fs"
import path from "node:path"
import { SITE } from "@/config/site"
import type { ChatMessage } from "@/features/chat"
import { answerFacts, buildTitle, hasContent } from "@/features/chat/server"
import { VOICE_THREAD_ID } from "@/features/work"
import {
  createCheckpoint,
  createWorkHost,
  deleteThread,
  ensureThread,
  getProject,
  getWorkProfile,
  isValidId,
  localWorkAvailable,
  readMessages,
  readWorkRequest,
  removeLastAnswer,
  rewindMessages,
  saveMessage,
  startWorktree,
  turnIdOf,
  updateThread,
  userDir,
  workStore
} from "@/features/work/server"
import { withoutPendingTools } from "@/libs/ai/messages"
import { toFriendlyError } from "@/libs/ai/server/friendly-error"
import {
  createCostMeter,
  reasoningOptions
} from "@/libs/ai/server/language-model"
import { recordUsage } from "@/libs/ai/server/remote-model"
import { resolveWorkModel } from "@/libs/ai/server/work-model"
import { createSpeedMeter } from "@/libs/ai/speed"

/*
 * Las conversaciones de Work y la de la voz («Mayo · voz»), con el motor del
 * agente (@may-o/agent): bucle con guardas, compactación, perfiles, memoria y
 * permisos. Todo se guarda en este equipo (SQLite), nunca en la base de datos.
 * Solo existe en el escritorio. Un turno largo (cientos de pasos) puede tardar:
 * hasta una hora por respuesta.
 */
export const maxDuration = 3600

export async function POST(request: Request) {
  // 1. Quién pide y qué pide.
  // Sin red, la copia guardada del perfil: Work sigue con un modelo local.
  const profile = await getWorkProfile()
  if (!profile) {
    return new Response("Inicia sesión para chatear.", { status: 401 })
  }
  if (!localWorkAvailable()) {
    return new Response("Work solo existe en May-O Desktop.", { status: 404 })
  }

  const parsed = await readWorkRequest(request)
  if ("error" in parsed) return new Response(parsed.error, { status: 400 })
  const { body } = parsed
  const { id, message, trigger, model, effort, voice, desktop, edit } = body
  if (!isValidId(id) || !message) {
    return new Response("Conversación no válida.", { status: 400 })
  }

  // 2. El modelo elegido: local o con clave propia, directo; si no, May-O
  // Server revisa su clave y el límite de gasto.
  const key = await resolveWorkModel(model)
  if ("error" in key) return new Response(key.error, { status: 400 })
  const { source, spendWarning } = key

  // 3. La conversación (se crea con su primer mensaje) y su carpeta.
  const userId = profile.id
  const thread = await ensureThread(userId, {
    id,
    projectId: body.projectId ?? null,
    title: buildTitle(message),
    permissionMode:
      body.permissionMode === "auto" || body.permissionMode === "plan"
        ? body.permissionMode
        : "manual"
  })
  const project = thread?.projectId
    ? await getProject(userId, thread.projectId)
    : null
  if (!thread || (id !== VOICE_THREAD_ID && !project)) {
    return new Response("No encontramos esta conversación.", { status: 404 })
  }
  // Un worktree propio, si se pidió al empezar (solo con el primer mensaje).
  if (
    body.worktree &&
    project &&
    !thread.worktree &&
    (await readMessages(userId, id)).length === 0
  ) {
    try {
      thread.worktree = await startWorktree(userId, thread, project.folder)
    } catch (error) {
      await deleteThread(userId, id)
      const reason = error instanceof Error ? error.message : ""
      return new Response(`No pude crear el worktree. ${reason}`.trim(), {
        status: 400
      })
    }
  }
  if (thread.worktree && !existsSync(thread.worktree.folder)) {
    return new Response(
      `El worktree de esta conversación ya no existe (${thread.worktree.folder}). Quítalo desde la barra de la carpeta para seguir en el proyecto.`,
      { status: 409 }
    )
  }
  const folder =
    thread.worktree?.folder ??
    project?.folder ??
    (typeof body.workspace === "string" && body.workspace.trim()
      ? body.workspace.trim().slice(0, 1000)
      : null)

  // 4. La pregunta guardada (o, al regenerar, la última respuesta quitada).
  let versions: NonNullable<ChatMessage["metadata"]>["versions"] = []
  if (trigger === "regenerate-message") {
    const last = await removeLastAnswer(userId, id)
    if (last) {
      const { versions: previous = [], ...facts } = last.metadata ?? {}
      versions = [
        ...previous,
        {
          ...answerFacts(facts),
          parts: last.parts,
          createdAt: facts.createdAt
        }
      ].slice(-SITE.limits.chat.answerVersions)
    }
  } else {
    if (edit) await rewindMessages(userId, id, message.id)
    await saveMessage(userId, id, message)
  }
  const stored = await readMessages(userId, id)

  // 5. El turno: el mensaje de la persona que lo empezó es su punto de restauración.
  const lastQuestion = stored.findLast((item) => item.role === "user")
  const turnId = turnIdOf(lastQuestion?.id ?? "turno")
  const questionText = textOf(lastQuestion)
  const store = workStore(userId)
  const surface = voice ? "voice" : "work"
  const canUseTools = Boolean(body.tools)

  // 6. La cara de escritorio para el motor (herramientas, prompts, reglas).
  const pending: Parameters<typeof toDataPart>[0][] = []
  let emitNow: ((event: Parameters<typeof toDataPart>[0]) => void) | null = null
  const { host, accountSkills, allowed } = await createWorkHost({
    userId,
    profile,
    model,
    resolved: key,
    folder,
    surface,
    desktop: Boolean(desktop),
    skillId: body.skillId ?? null,
    autoApprove: thread.permissionMode === "auto",
    emit: (event) => (emitNow ? emitNow(event) : pending.push(event))
  })

  // 7. El perfil: el modo Plan manda; si no, forzado con /code, /study… o elegido al empezar.
  const planning = thread.permissionMode === "plan"
  let agentProfile: MainProfileId = isMainProfile(thread.profile)
    ? thread.profile
    : "asistente"
  const forced = forcedProfile(questionText)
  if (planning) {
    agentProfile = "plan"
  } else if (forced) {
    agentProfile = forced
    await updateThread(userId, id, { profile: forced })
    host.emit({ type: "profile.changed", profile: forced, reason: "forced" })
  } else if (!isMainProfile(thread.profile)) {
    agentProfile = await selectProfile(questionText, {
      workspace: folder,
      voice: Boolean(voice),
      model: host.auxModel(),
      abortSignal: request.signal
    })
    await updateThread(userId, id, { profile: agentProfile })
    host.emit({
      type: "profile.changed",
      profile: agentProfile,
      reason: "auto"
    })
  }

  // 8. Contexto largo: el último resumen y, si no cabe, compactar ahora.
  const history = await prepareHistory({
    store,
    threadId: id,
    messages: withoutPendingTools(stored),
    modelId: model,
    auxModel: host.auxModel,
    force:
      /^\/compact\b/i.test(questionText) ||
      store.meta(`forceCompact:${id}`) === "1",
    // La voz guarda todo, pero el modelo solo ve lo reciente: lo viejo va resumido.
    keepMessages: voice ? SITE.assistant.historyMessages : undefined,
    abortSignal: request.signal
  })
  store.setMeta(`forceCompact:${id}`, "0")
  if (history.compacted && history.summary) {
    host.emit({ type: "session.compacted", summary: history.summary })
  }
  const forModel = expandCommands(
    history.messages,
    lastQuestion?.id,
    host,
    store
  )
  // Con las herramientas del turno: toModelOutput (imágenes, contenido externo) corre sobre el historial.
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

  // 9. Deshacer: foto del repo (shadow git) solo al empezar un turno (no al
  // seguir tras un permiso o una acción del PC).
  if (stored.at(-1)?.role === "user" && isGitRepo(folder)) {
    await new ShadowGit(store.dataDir, folder)
      .snapshot()
      .then((snapshot) =>
        store.addEvent({
          threadId: id,
          turnId,
          kind: "snapshot",
          detail: snapshot.hash,
          undoable: true
        })
      )
      .catch(() => undefined)
  }

  // 10. Responder en streaming (con los eventos del motor como partes data-*).
  const speed = createSpeedMeter()
  const cost = createCostMeter(source, model)
  const lastAnswer = stored.at(-1)?.role === "assistant" ? stored.at(-1) : null
  const denials = (lastAnswer?.parts ?? []).filter(
    (part) => (part as { state?: string }).state === "output-denied"
  ).length

  const stream = createUIMessageStream<ChatMessage>({
    originalMessages: stored,
    generateId: () => crypto.randomUUID(),
    execute: async ({ writer }) => {
      emitNow = (event) => {
        const part = toDataPart(event)
        if (part) writer.write(part as never)
      }
      for (const event of pending.splice(0)) emitNow(event)

      const { result } = await runAgent({
        host,
        threadId: id,
        turnId,
        profile: agentProfile,
        // En Plan no se cambia nada: los permisos son los de Manual.
        mode: thread.permissionMode === "auto" ? "auto" : "manual",
        allowed,
        messages: toModelMessages,
        noTools: !canUseTools,
        denials,
        tainted: partsTouchedExternal(lastAnswer?.parts ?? []),
        checkpoint: createCheckpoint(
          path.join(userDir(userId), "checkpoints", id),
          turnId
        ),
        accountSkills,
        providerOptions: effort
          ? reasoningOptions(source, effort, key.modelId)
          : undefined,
        abortSignal: request.signal,
        onChunk: ({ chunk }) => {
          const writes =
            chunk.type === "text-delta" ||
            chunk.type === "reasoning-delta" ||
            chunk.type === "tool-input-delta"
          if (writes) speed.wrote()
        }
      })

      writer.merge(
        result.toUIMessageStream<ChatMessage>({
          sendSources: true,
          onError: (error) => {
            if (isContextOverflow(error)) {
              store.setMeta(`forceCompact:${id}`, "1")
              return "La conversación es demasiado larga para el modelo: la resumí. Vuelve a enviar tu mensaje."
            }
            return toFriendlyError(error)
          },
          messageMetadata: ({ part }) => {
            if (part.type === "start") {
              return {
                model,
                createdAt: new Date().toISOString(),
                ...(versions.length > 0 && { versions }),
                ...(spendWarning && { spendWarning })
              }
            }
            if (part.type === "finish-step") cost.addStep(part.providerMetadata)
            if (part.type === "finish") {
              return {
                usage: part.totalUsage,
                cost: cost.total(part.totalUsage),
                ...speed.finish(part.totalUsage.outputTokens ?? 0)
              }
            }
          }
        })
      )
    },
    // Cada paso se guarda apenas termina: si se cierra la app, no se pierde.
    onStepEnd: async ({ responseMessage }) => {
      if (hasContent(responseMessage)) {
        await saveMessage(userId, id, responseMessage)
      }
    },
    onEnd: async ({ messages }) => {
      const answer = messages.at(-1)
      if (!answer || answer.role !== "assistant" || !hasContent(answer)) return
      await saveMessage(userId, id, answer)
      // Solo cifras (modelo, tokens y costo) para tus límites de gasto: el texto no sale del equipo.
      // Lo llamado desde el equipo no pasa por la cuenta (ni sus límites).
      if (!key.direct) await recordUsage(model, answer.metadata)
      // Aprender en segundo plano (nunca bloquea la respuesta).
      if (shouldReview(store, id)) {
        void reviewConversation({
          store,
          threadId: id,
          dataDir: store.dataDir,
          workspace: folder,
          model: host.auxModel()
        }).catch(() => undefined)
      }
    },
    onError: toFriendlyError
  })

  return createUIMessageStreamResponse({ stream })
}

function textOf(message: ChatMessage | undefined) {
  return (message?.parts ?? [])
    .map((part) => (part.type === "text" ? part.text : ""))
    .join(" ")
    .trim()
}

/**
 * Comandos del composer que cambian lo que ve el modelo (el mensaje guardado
 * queda igual): /init pide escribir el AGENTS.md; /compact ya se hizo;
 * /insights [días] le pasa las estadísticas de este equipo para presentarlas;
 * /code, /study y /assistant solo cambian el perfil.
 */
function expandCommands(
  messages: ChatMessage[],
  questionId: string | undefined,
  host: AgentHost,
  store: AgentStore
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
        if (/^\/insights\b/i.test(text)) {
          const days = Number(text.replace(/^\/insights\b/i, "").trim()) || 30
          const stats = formatInsights(computeInsights(store, { days }))
          return {
            ...part,
            text: `${INSIGHTS_PROMPT}\n\n${stats}`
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
        const stripped = text.replace(/^\/(code|assistant|study)\b/i, "")
        return stripped !== text
          ? { ...part, text: stripped.trim() || "Hola" }
          : part
      })
    }
  })
}
