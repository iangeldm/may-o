import type { MainProfileId } from "../profiles/profiles"
import type { AgentStore } from "../session/store"
import { type ParsedSchedule, nextRun, parseSchedule } from "./schedule"

/*
 * Trabajos programados (idea de hermes-agent, cron/jobs.py): «Mayo, cada
 * lunes a las 8 resúmeme mis correos». Cada uno tiene su perfil, sus skills,
 * un script previo opcional (si basta con él, no se llama al modelo), su
 * carpeta y cómo se entrega. Si el agente responde exactamente [SILENT], no
 * se avisa: así sirven los vigilantes ("avísame si baja el precio").
 */

export const SILENT = "[SILENT]"

export interface AgentJob {
  id: string
  title: string
  prompt: string
  schedule: ParsedSchedule
  profile: MainProfileId
  skills: string[]
  /** Comando de PowerShell cuya salida entra al prompt. */
  preScript: string | null
  workspace: string | null
  /** Cómo se avisa: notificación de Windows, en voz al volver, o nada. */
  deliver: "notify" | "voice" | "none"
  enabled: boolean
  createdAt: string
  nextRun: string | null
  lastRun: string | null
  lastStatus: string | null
  /** La conversación de Work donde quedan los resultados. */
  threadId: string | null
  /** El modelo con que se creó ("proveedor:modelo"). */
  model: string
}

export function listJobs(store: AgentStore): AgentJob[] {
  return store
    .jobs<AgentJob>()
    .sort((a, b) => (a.nextRun ?? "z").localeCompare(b.nextRun ?? "z"))
}

export function createJob(
  store: AgentStore,
  input: Pick<
    AgentJob,
    | "title"
    | "prompt"
    | "profile"
    | "skills"
    | "preScript"
    | "workspace"
    | "deliver"
    | "model"
  > & { schedule: string; threadId?: string | null }
): AgentJob {
  const schedule = parseSchedule(input.schedule)
  const now = new Date()
  const job: AgentJob = {
    id: crypto.randomUUID(),
    title: input.title.trim().slice(0, 80),
    prompt: input.prompt.trim(),
    schedule,
    profile: input.profile,
    skills: input.skills,
    preScript: input.preScript?.trim() || null,
    workspace: input.workspace,
    deliver: input.deliver,
    enabled: true,
    createdAt: now.toISOString(),
    nextRun: nextRun(schedule, now)?.toISOString() ?? null,
    lastRun: null,
    lastStatus: null,
    threadId: input.threadId ?? null,
    model: input.model
  }
  store.saveJob(job)
  return job
}

export function updateJob(
  store: AgentStore,
  id: string,
  patch: Partial<Pick<AgentJob, "enabled" | "title" | "prompt" | "deliver">>
): AgentJob | null {
  const job = listJobs(store).find((item) => item.id === id)
  if (!job) return null
  const next = { ...job, ...patch }
  if (patch.enabled && !job.enabled) {
    next.nextRun = nextRun(job.schedule, new Date())?.toISOString() ?? null
  }
  store.saveJob(next)
  return next
}

/**
 * Los que tocan ahora. Un trabajo que se perdió con el PC apagado corre una
 * sola vez al volver (no una vez por cada vez que se perdió).
 */
export function dueJobs(store: AgentStore, now = new Date()): AgentJob[] {
  return listJobs(store).filter(
    (job) => job.enabled && job.nextRun && new Date(job.nextRun) <= now
  )
}

/** Marca que corrió y calcula la próxima vez. */
export function finishJob(
  store: AgentStore,
  job: AgentJob,
  status: string,
  now = new Date()
) {
  const next = nextRun(job.schedule, now, now)
  const done: AgentJob = {
    ...job,
    lastRun: now.toISOString(),
    lastStatus: status,
    nextRun: next?.toISOString() ?? null,
    enabled: next ? job.enabled : false
  }
  store.saveJob(done)
}
