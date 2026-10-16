import type { AgentStore, StoredMessage } from "../session/store"

/*
 * `/insights`: cómo se ha usado el agente en este equipo, sacado de mayo.db
 * (nada sale del equipo). Conversaciones y mensajes, modelos con sus tokens y
 * costo, herramientas más usadas, proyectos, días y horas con más trabajo, y
 * lo que cambió (eventos de la línea de tiempo).
 */

export interface Insights {
  days: number
  from: string
  to: string
  conversations: number
  messages: { user: number; assistant: number }
  activeDays: number
  /** La hora del día (0-23) con más mensajes tuyos, si hubo alguno. */
  busiestHour: number | null
  tokens: { input: number; output: number }
  /** Dólares; `null` si ningún mensaje trajo costo (modelos locales, por ejemplo). */
  cost: number | null
  models: { id: string; turns: number; tokens: number; cost: number | null }[]
  tools: { name: string; calls: number; failed: number }[]
  projects: { name: string; conversations: number }[]
  /** Lo que anotó la línea de tiempo: archivos, comandos, imágenes… */
  events: { kind: string; count: number }[]
}

/** Lo que el modelo recibe con `/insights` en Work (las estadísticas van debajo). */
export const INSIGHTS_PROMPT =
  "Pedí /insights: abajo están mis estadísticas de uso de May-O en este equipo. Muéstramelas claras (puedes dejar las listas tal cual) y di en dos o tres frases lo que más se nota: el modelo que más gasta, la herramienta que más falla, cuándo trabajo más. No inventes números que no estén abajo."

interface Metadata {
  model?: string
  usage?: { inputTokens?: number; outputTokens?: number }
  cost?: number | null
}

/** Las estadísticas de los últimos `days` días (por defecto 30). */
export function computeInsights(
  store: AgentStore,
  options: { days?: number; now?: Date } = {}
): Insights {
  const days = Math.min(Math.max(Math.round(options.days ?? 30), 1), 3650)
  const now = options.now ?? new Date()
  const since = new Date(now.getTime() - days * 86_400_000).toISOString()
  const rows = store.messagesSince(since)

  const threads = new Set<string>()
  const dayKeys = new Set<string>()
  const hours = new Array<number>(24).fill(0)
  const models = new Map<
    string,
    { turns: number; tokens: number; cost: number | null }
  >()
  const tools = new Map<string, { calls: number; failed: number }>()
  const messages = { user: 0, assistant: 0 }
  const tokens = { input: 0, output: 0 }
  let cost: number | null = null

  for (const { threadId, createdAt, message } of rows) {
    threads.add(threadId)
    const at = new Date(createdAt)
    dayKeys.add(at.toISOString().slice(0, 10))
    if (message.role === "user") {
      messages.user += 1
      hours[at.getHours()] += 1
      continue
    }
    if (message.role !== "assistant") continue
    messages.assistant += 1
    const meta = (message.metadata ?? {}) as Metadata
    const input = meta.usage?.inputTokens ?? 0
    const output = meta.usage?.outputTokens ?? 0
    tokens.input += input
    tokens.output += output
    if (typeof meta.cost === "number") cost = (cost ?? 0) + meta.cost
    if (meta.model) {
      const row = models.get(meta.model) ?? { turns: 0, tokens: 0, cost: null }
      row.turns += 1
      row.tokens += input + output
      if (typeof meta.cost === "number") row.cost = (row.cost ?? 0) + meta.cost
      models.set(meta.model, row)
    }
    for (const call of toolCalls(message)) {
      const row = tools.get(call.name) ?? { calls: 0, failed: 0 }
      row.calls += 1
      if (call.failed) row.failed += 1
      tools.set(call.name, row)
    }
  }

  const projectNames = new Map(
    store.projects().map((project) => [project.id, project.name])
  )
  const perProject = new Map<string, number>()
  for (const thread of store.threads()) {
    if (!threads.has(thread.id) || !thread.projectId) continue
    const name = projectNames.get(thread.projectId)
    if (name) perProject.set(name, (perProject.get(name) ?? 0) + 1)
  }

  const events = new Map<string, number>()
  for (const event of store.events({ since, limit: 100_000 })) {
    events.set(event.kind, (events.get(event.kind) ?? 0) + 1)
  }

  const busiest = Math.max(...hours)
  return {
    days,
    from: since,
    to: now.toISOString(),
    conversations: threads.size,
    messages,
    activeDays: dayKeys.size,
    busiestHour: busiest > 0 ? hours.indexOf(busiest) : null,
    tokens,
    cost,
    models: [...models]
      .map(([id, row]) => ({ id, ...row }))
      .sort((a, b) => b.turns - a.turns || b.tokens - a.tokens),
    tools: [...tools]
      .map(([name, row]) => ({ name, ...row }))
      .sort((a, b) => b.calls - a.calls)
      .slice(0, 12),
    projects: [...perProject]
      .map(([name, conversations]) => ({ name, conversations }))
      .sort((a, b) => b.conversations - a.conversations)
      .slice(0, 8),
    events: [...events]
      .map(([kind, count]) => ({ kind, count }))
      .sort((a, b) => b.count - a.count)
  }
}

/** Las llamadas a herramientas de un mensaje (partes `tool-<nombre>` o `dynamic-tool`). */
function toolCalls(message: StoredMessage) {
  return message.parts.flatMap((part) => {
    const item = part as { type?: string; toolName?: string; state?: string }
    const name =
      item.type === "dynamic-tool"
        ? item.toolName
        : item.type?.startsWith("tool-")
          ? item.type.slice(5)
          : undefined
    return name ? [{ name, failed: item.state === "output-error" }] : []
  })
}

/** Las estadísticas como texto (Markdown) para la terminal y Work. */
export function formatInsights(insights: Insights): string {
  if (insights.messages.user === 0) {
    return `Sin actividad en los últimos ${insights.days} días.`
  }
  const number = (value: number) => value.toLocaleString("es-CO")
  const lines = [
    `## Tus últimos ${insights.days} días con May-O`,
    "",
    `- **${number(insights.conversations)}** conversaciones, **${number(insights.messages.user)}** pedidos tuyos y **${number(insights.messages.assistant)}** respuestas, en **${insights.activeDays}** ${insights.activeDays === 1 ? "día" : "días"}.`,
    `- Tokens: **${number(insights.tokens.input)}** de entrada y **${number(insights.tokens.output)}** de salida${insights.cost !== null ? ` (≈ US$${insights.cost.toFixed(2)})` : ""}.`
  ]
  if (insights.busiestHour !== null) {
    lines.push(
      `- Trabajas más a las **${String(insights.busiestHour).padStart(2, "0")}:00**.`
    )
  }
  if (insights.models.length) {
    lines.push("", "### Modelos", "")
    for (const model of insights.models.slice(0, 6)) {
      lines.push(
        `- ${model.id}: ${number(model.turns)} respuestas, ${number(model.tokens)} tokens${model.cost !== null ? `, US$${model.cost.toFixed(2)}` : ""}`
      )
    }
  }
  if (insights.tools.length) {
    lines.push("", "### Herramientas más usadas", "")
    for (const tool of insights.tools) {
      lines.push(
        `- ${tool.name}: ${number(tool.calls)}${tool.failed ? ` (${tool.failed} con error)` : ""}`
      )
    }
  }
  if (insights.projects.length) {
    lines.push("", "### Proyectos", "")
    for (const project of insights.projects) {
      lines.push(
        `- ${project.name}: ${project.conversations} ${project.conversations === 1 ? "conversación" : "conversaciones"}`
      )
    }
  }
  if (insights.events.length) {
    lines.push(
      "",
      `Línea de tiempo: ${insights.events.map((event) => `${event.kind} ${number(event.count)}`).join(" · ")}.`
    )
  }
  return lines.join("\n")
}
