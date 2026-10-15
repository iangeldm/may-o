"use server"

import { workStore } from "../libs/local-store"
import { workUser } from "../libs/work-user"
import { VOICE_THREAD_ID } from "../types"

// Lo que cuenta como «lo que estaba haciendo».
const DAYS = 3
const THREADS = 3
const EVENTS = 6

/**
 * Lo último de Work en este equipo, como texto para el asistente de voz
 * («¿qué estaba haciendo?»): las conversaciones tocadas en los últimos días,
 * su proyecto, el último pedido y lo que cambió. "" si no hay nada.
 */
export async function getRecentActivity(): Promise<string> {
  const userId = await workUser()
  if (!userId) return ""
  const store = workStore(userId)
  const since = new Date(Date.now() - DAYS * 86_400_000).toISOString()
  const projects = new Map(
    store.projects().map((project) => [project.id, project.name])
  )
  const threads = store
    .threads()
    .filter(
      (thread) => thread.id !== VOICE_THREAD_ID && thread.updatedAt >= since
    )
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .slice(0, THREADS)
  const lines = threads.map((thread) => {
    const ask = lastQuestion(store.messagesSince(since), thread.id)
    const project = thread.projectId ? projects.get(thread.projectId) : null
    return [
      `- «${thread.title}»`,
      project ? `en ${project}` : "",
      `(${when(thread.updatedAt)})`,
      ask ? `: lo último que pediste fue «${ask}»` : ""
    ]
      .filter(Boolean)
      .join(" ")
  })
  const events = store
    .events({ since, limit: EVENTS })
    .map((event) => `- ${event.kind}: ${event.detail.slice(0, 80)}`)
  if (lines.length === 0 && events.length === 0) return ""
  return [
    lines.length ? `Conversaciones de Work:\n${lines.join("\n")}` : "",
    events.length ? `Lo último que cambió:\n${events.join("\n")}` : ""
  ]
    .filter(Boolean)
    .join("\n\n")
}

function lastQuestion(
  rows: ReturnType<ReturnType<typeof workStore>["messagesSince"]>,
  threadId: string
) {
  const message = rows
    .filter((row) => row.threadId === threadId && row.message.role === "user")
    .at(-1)?.message
  const text = (message?.parts ?? [])
    .map((part) => part as { type?: string; text?: string })
    .filter((part) => part.type === "text" && part.text)
    .map((part) => part.text)
    .join(" ")
    .replace(/\s+/g, " ")
    .trim()
  return text.length > 160 ? `${text.slice(0, 157)}…` : text
}

function when(iso: string) {
  const minutes = Math.round((Date.now() - new Date(iso).getTime()) / 60_000)
  if (minutes < 60) return `hace ${Math.max(minutes, 1)} min`
  const hours = Math.round(minutes / 60)
  if (hours < 24) return `hace ${hours} h`
  return `hace ${Math.round(hours / 24)} días`
}
