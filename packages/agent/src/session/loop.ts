// Bucle por pasos inspirado en opencode (session/prompt.ts, runLoop) con las
// guardas de hermes-agent; ambos MIT.
import {
  type ModelMessage,
  type StepResult,
  type ToolSet,
  isStepCount,
  streamText
} from "ai"
import type { AgentHost } from "../host"
import { PROFILES, type ProfileId, maxStepsFor } from "../profiles/profiles"
import { systemPrompt } from "../prompt/build"
import maxStepsPrompt from "../prompt/text/max-steps.md"
import planReminder from "../prompt/text/plan-reminder.md"
import type { AgentRuntime } from "../runtime"
import type { Skill } from "../skills/local-skills"
import type { Checkpoint } from "../snapshot/checkpoints"
import { ReadTracker } from "../tools/fs/read-tracker"
import { activeToolNames, buildTools } from "../tools/registry"
import { createTurnBudget } from "../tools/truncate"
import { cachedInstructions, usesPromptCache, withCacheMarks } from "./cache"
import {
  compactAt,
  estimateTokens,
  pruneToolOutputs,
  usableTokens
} from "./compaction"
import { withFallback } from "./fallback"
import { type GuardStep, TurnGuards } from "./guards"
import { repairToolCall } from "./repair"
import { withRetry } from "./retry"
import { openStore } from "./store"

/*
 * Un turno del agente. El AI SDK corre el modelo y las herramientas paso a
 * paso; entre pasos (`prepareStep`) el motor:
 *
 *   1. entrega lo que la persona escribió o dijo mientras trabajaba (encaminar)
 *   2. poda salidas viejas si el contexto se llena
 *   3. agrega recordatorios (modo plan, presupuesto, ciclos, rechazos)
 *   4. mueve las marcas del caché del prompt (Claude)
 *   5. en el último paso apaga las herramientas y pide cerrar
 *   6. cambia las herramientas si cambió el perfil (plan → código)
 *
 * y `stopWhen` detiene el turno si una guarda lo pide. Las aprobaciones
 * siguen siendo las del AI SDK: la respuesta se pausa y vuelve con el sí/no.
 */

/** Las tareas de los trackers de lectura sobreviven entre turnos (en memoria). */
const trackers = new Map<string, ReadTracker>()
const MAX_TRACKERS = 200

export interface RunAgentInput {
  host: AgentHost
  threadId: string
  turnId: string
  profile: ProfileId
  mode: "manual" | "auto"
  allowed: Set<string>
  /**
   * La historia para el modelo. Como función, recibe las herramientas del
   * turno: así `toModelOutput` (imágenes, contenido externo) corre también
   * sobre lo que ya pasó.
   */
  messages: ModelMessage[] | ((tools: ToolSet) => Promise<ModelMessage[]>)
  /** El modelo no usa herramientas: solo responde con texto. */
  noTools?: boolean
  /** Permisos rechazados ya en este turno (denial breaker). */
  denials?: number
  /** El turno ya trajo contenido de afuera en un pedido anterior (gate.ts). */
  tainted?: boolean
  checkpoint?: Checkpoint
  accountSkills?: Skill[]
  providerOptions?: Parameters<typeof streamText>[0]["providerOptions"]
  abortSignal?: AbortSignal
  onChunk?: Parameters<typeof streamText>[0]["onChunk"]
}

/** Arma el turno y devuelve el resultado de `streamText` y su estado. */
export async function runAgent(input: RunAgentInput) {
  const { host } = input
  const store = openStore(host.dataDir)
  const maxSteps = maxStepsFor(host.surface, false, host.maxSteps)
  const runtime: AgentRuntime = {
    host,
    store,
    threadId: input.threadId,
    turnId: input.turnId,
    profile: { current: input.profile },
    mode: input.mode,
    allowed: input.allowed,
    tainted: { value: input.tainted ?? false },
    budget: createTurnBudget(),
    guards: new TurnGuards(maxSteps, input.denials ?? 0),
    tracker: trackerFor(input.threadId),
    checkpoint: input.checkpoint,
    accountSkills: input.accountSkills ?? [],
    depth: 0,
    abortSignal: input.abortSignal
  }

  const tools = input.noTools ? {} : buildTools(runtime)
  const messages =
    typeof input.messages === "function"
      ? await input.messages(tools)
      : input.messages
  const firstActive = activeToolNames(tools, runtime)
  const system = systemPrompt({
    host,
    profile: PROFILES[runtime.profile.current],
    // La guía de herramientas cubre todo lo que el turno puede llegar a usar.
    toolNames: Object.keys(tools),
    store,
    threadId: input.threadId
  })
  const usable = usableTokens(host.modelId, host.contextWindow)
  let stopReason: string | null = null

  const result = streamText({
    model: turnModel(host),
    instructions: cachedInstructions(system, host.modelId),
    messages,
    ...(!input.noTools && { tools, activeTools: firstActive }),
    maxRetries: 0,
    stopWhen: [
      isStepCount(maxSteps),
      ({ steps }) => {
        stopReason = runtime.guards.stopReason(steps.map(toGuardStep))
        return stopReason !== null
      }
    ],
    prepareStep: ({ stepNumber, steps, messages }) =>
      prepareStep(runtime, tools, input.noTools ?? false, {
        stepNumber,
        steps,
        messages,
        maxSteps,
        usable,
        cache: usesPromptCache(host.modelId)
      }),
    repairToolCall,
    providerOptions: input.providerOptions,
    abortSignal: input.abortSignal,
    onChunk: input.onChunk
  })

  return { result, runtime, tools, stopReason: () => stopReason }
}

const REMINDER_KEY = "mayo"

function prepareStep(
  runtime: AgentRuntime,
  tools: ToolSet,
  noTools: boolean,
  {
    stepNumber,
    steps,
    messages,
    maxSteps,
    usable,
    cache
  }: {
    stepNumber: number
    steps: StepResult<ToolSet>[]
    messages: ModelMessage[]
    maxSteps: number
    usable: number
    cache: boolean
  }
) {
  // Los recordatorios del paso anterior no se acumulan.
  let next = messages.filter((message) => !isReminder(message))
  let changed = next.length !== messages.length

  // 1. Encaminar: lo que la persona mandó mientras trabajaba (se queda).
  const steer = runtime.store.takeSteer(runtime.threadId)
  for (const text of steer) {
    const internal = text.startsWith("<resultado_subagente")
    next.push({
      role: "user",
      content: internal
        ? text
        : `<encaminar>La persona escribió esto mientras trabajabas; tenlo en cuenta desde ya:\n${text}</encaminar>`
    })
    if (!internal) runtime.host.emit({ type: "steer.delivered", text })
    changed = true
  }

  // 2. Podar si se llena.
  if (estimateTokens(next) > compactAt(usable)) {
    next = pruneToolOutputs(next)
    changed = true
  }

  // 3. Recordatorios del paso (al final: no rompen el caché del prefijo).
  const notes = runtime.guards.reminders(stepNumber, steps.map(toGuardStep))
  if (runtime.profile.current === "plan") notes.push(planReminder.trim())
  const toolsOff =
    runtime.guards.toolsOff(stepNumber) || stepNumber >= maxSteps - 1
  if (stepNumber >= maxSteps - 1) notes.push(maxStepsPrompt.trim())
  if (notes.length > 0) {
    next.push(reminder(notes))
    changed = true
  }

  // 4. Caché de Claude: la marca avanza con la historia (ver cache.ts).
  if (cache) {
    next = withCacheMarks(next, isReminder)
    changed = true
  }

  // 5 y 6. Las herramientas de este paso (ninguna en el último).
  const activeTools = toolsOff ? [] : activeToolNames(tools, runtime)
  return {
    ...(!noTools && { activeTools }),
    ...(changed && { messages: next })
  }
}

function reminder(notes: string[]): ModelMessage {
  const text = notes
    .map((note) =>
      note.startsWith("<recordatorio>")
        ? note
        : `<recordatorio>${note}</recordatorio>`
    )
    .join("\n")
  return {
    role: "user",
    content: text,
    providerOptions: { [REMINDER_KEY]: { reminder: true } }
  }
}

function isReminder(message: ModelMessage) {
  return Boolean(
    (
      message.providerOptions?.[REMINDER_KEY] as
        { reminder?: boolean } | undefined
    )?.reminder
  )
}

function toGuardStep(step: StepResult<ToolSet>): GuardStep {
  return {
    toolCalls: step.toolCalls.map((call) => ({
      toolName: call.toolName,
      input: call.input
    })),
    text: step.text
  }
}

function trackerFor(threadId: string) {
  let tracker = trackers.get(threadId)
  if (!tracker) {
    tracker = new ReadTracker()
    trackers.set(threadId, tracker)
    // Sin crecer para siempre: se queda con las últimas conversaciones.
    if (trackers.size > MAX_TRACKERS) {
      const oldest = trackers.keys().next().value
      if (oldest) trackers.delete(oldest)
    }
  }
  return tracker
}

/** El modelo del turno: con reintentos y, si hay, con los de respaldo. */
function turnModel(host: AgentHost) {
  const retrying = (model: AgentHost["model"]) =>
    withRetry(model, (info) =>
      host.emit({
        type: "session.status",
        status: "retry",
        attempt: info.attempt,
        waitMs: info.waitMs,
        detail: info.message
      })
    )
  const primary = retrying(host.model)
  const backups = (host.fallbackModels ?? []).filter(
    (item) => item.id !== host.modelId
  )
  if (backups.length === 0) return primary
  return withFallback(
    { model: primary, id: host.modelId },
    backups.map((item) => ({ ...item, model: retrying(item.model) })),
    (info) => host.emit({ type: "model.fallback", ...info })
  )
}
