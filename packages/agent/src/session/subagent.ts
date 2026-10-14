// Idea de opencode (MIT, © 2025 opencode): packages/opencode/src/tool/task.ts
import { generateText, isStepCount } from "ai"
import { AGENT_CONFIG } from "../config"
import { type CustomAgent, customProfile } from "../custom/agents"
import { PROFILES, type SubagentId, maxStepsFor } from "../profiles/profiles"
import { buildSystemPrompt } from "../prompt/build"
import type { AgentRuntime } from "../runtime"
import { ReadTracker } from "../tools/fs/read-tracker"
import { activeToolNames, buildTools } from "../tools/registry"
import { createTurnBudget } from "../tools/truncate"
import { cachedInstructions, usesPromptCache, withCacheMarks } from "./cache"
import { TurnGuards } from "./guards"
import { repairToolCall } from "./repair"
import { withRetry } from "./retry"

/*
 * Un subagente: una conversación hija con su perfil (explorar, investigar,
 * organizar), permisos que nunca superan los del padre, sin todo, task ni
 * preguntas (profundidad 1), y que devuelve solo un informe. Mantiene limpio
 * el contexto del agente principal. Hasta 3 a la vez por conversación.
 *
 * También los agentes propios (`.mayo/agents/*.md`, custom/agents.ts): su
 * prompt, sus herramientas, sus pasos y, si la cara lo sabe llamar, su modelo.
 *
 * Puede usar otro modelo (Configuración → Agente → «Modelo de subagentes»):
 * explorar con uno rápido y barato mientras el principal razona con el mejor.
 */

const running = new Map<string, number>()
const waiting = new Map<string, (() => void)[]>()

export async function runSubagent(
  parent: AgentRuntime,
  agent: SubagentId | CustomAgent,
  prompt: string
): Promise<{ summary: string; steps: number }> {
  await acquire(parent.threadId)
  try {
    const custom = typeof agent === "string" ? undefined : agent
    const profile = custom
      ? customProfile(custom)
      : PROFILES[agent as SubagentId]
    // Nadie responde preguntas adentro: lo que pediría permiso se niega.
    const host = { ...parent.host, interactive: false }
    const maxSteps = Math.min(
      custom?.steps ?? Number.POSITIVE_INFINITY,
      maxStepsFor(host.surface, true)
    )
    const child: AgentRuntime = {
      ...parent,
      host,
      // `current` solo importa sin `custom` (los de May-O).
      profile: custom
        ? { current: "explorar", custom: profile }
        : { current: agent as SubagentId },
      depth: 1,
      guards: new TurnGuards(maxSteps),
      budget: createTurnBudget(),
      tainted: { value: parent.tainted.value },
      tracker: new ReadTracker()
    }
    const tools = buildTools(child)
    const names = activeToolNames(tools, child)
    const own =
      custom?.model && host.resolveModel
        ? await host.resolveModel(custom.model).catch(() => null)
        : null
    const model = own ??
      host.subagentModel ?? { model: host.model, id: host.modelId }
    const cache = usesPromptCache(model.id)
    const result = await generateText({
      model: withRetry(model.model),
      instructions: cachedInstructions(
        buildSystemPrompt({ host, profile, toolNames: names }),
        model.id
      ),
      prompt,
      tools,
      activeTools: names,
      stopWhen: isStepCount(maxSteps),
      // Claude: cada paso lee del caché lo que ya leyó el anterior.
      prepareStep: cache
        ? ({ messages }) => ({
            messages: withCacheMarks(messages, () => false)
          })
        : undefined,
      repairToolCall,
      maxRetries: 0,
      abortSignal: parent.abortSignal
    })
    // Lo que el hijo trajo de afuera también cuenta para el padre.
    if (child.tainted.value) parent.tainted.value = true
    const summary =
      result.text.trim() ||
      "El subagente terminó sin un informe (se quedó sin pasos)."
    return { summary, steps: result.steps.length }
  } finally {
    release(parent.threadId)
  }
}

async function acquire(key: string) {
  const limit = AGENT_CONFIG.parallelTasks
  if ((running.get(key) ?? 0) < limit) {
    running.set(key, (running.get(key) ?? 0) + 1)
    return
  }
  await new Promise<void>((resolve) => {
    waiting.set(key, [...(waiting.get(key) ?? []), resolve])
  })
  running.set(key, (running.get(key) ?? 0) + 1)
}

function release(key: string) {
  running.set(key, Math.max(0, (running.get(key) ?? 1) - 1))
  const queue = waiting.get(key) ?? []
  const next = queue.shift()
  waiting.set(key, queue)
  next?.()
}
