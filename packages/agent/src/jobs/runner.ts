// Idea de hermes-agent (MIT, © 2025 Nous Research): cron/scheduler.py
import type { LanguageModelUsage } from "ai"
import { AGENT_CONFIG } from "../config"
import type { AgentHost } from "../host"
import { classifyCommand } from "../permissions/command-policy"
import { hardlineReason } from "../permissions/hardline"
import { redact } from "../permissions/redact"
import { runAgent } from "../session/loop"
import { openStore } from "../session/store"
import { runCommand } from "../tools/shell/shell"
import { type AgentJob, SILENT, dueJobs, finishJob } from "./jobs"

/*
 * Corre los trabajos que tocan. Sin persona presente: lo que pediría permiso
 * se niega y el agente busca otra forma. Vigilante de inactividad, una sola
 * vez por trabajo (aunque el PC haya estado apagado varias veces) y el
 * resultado queda en la conversación del trabajo. Si responde [SILENT], no se
 * avisa.
 */

export interface JobOutcome {
  job: AgentJob
  status: "ok" | "silent" | "error"
  /** Lo que se le avisa a la persona (vacío si fue [SILENT]). */
  text: string
  /** Tokens usados (para los límites de gasto de la cuenta). */
  usage?: LanguageModelUsage
}

const running = new Set<string>()

/** Corre los trabajos vencidos de esta persona, de a uno. */
export async function runDueJobs(
  dataDir: string,
  makeHost: (job: AgentJob) => Promise<AgentHost>,
  save: (job: AgentJob, prompt: string, answer: string) => Promise<void>
): Promise<JobOutcome[]> {
  const store = openStore(dataDir)
  const outcomes: JobOutcome[] = []
  for (const job of dueJobs(store)) {
    if (running.has(job.id)) continue
    running.add(job.id)
    const runId = store.startJobRun(job.id)
    try {
      const outcome = await runJob(job, await makeHost(job))
      store.finishJobRun(runId, outcome.status, outcome.text)
      finishJob(store, job, outcome.status)
      if (outcome.status !== "silent") await save(job, job.prompt, outcome.text)
      outcomes.push(outcome)
    } catch (error) {
      const message = redact(
        error instanceof Error ? error.message : String(error)
      )
      store.finishJobRun(runId, "error", message)
      finishJob(store, job, "error")
      outcomes.push({ job, status: "error", text: message })
    } finally {
      running.delete(job.id)
    }
  }
  return outcomes
}

async function runJob(job: AgentJob, host: AgentHost): Promise<JobOutcome> {
  // El script previo: si su salida basta (vacía o "[SILENT]"), no se llama al modelo.
  let scriptOutput = ""
  if (job.preScript) {
    // Sin persona presente: lo prohibido o peligroso no corre (aunque lo hayan aprobado al crearlo).
    const refused = preScriptRefusal(job.preScript)
    if (refused) throw new Error(refused)
    const result = await runCommand(
      job.preScript,
      job.workspace ?? process.cwd(),
      120_000
    )
    scriptOutput = String((result as { output?: string }).output ?? "").trim()
    if (!scriptOutput || scriptOutput === SILENT) {
      return { job, status: "silent", text: "" }
    }
  }

  const controller = new AbortController()
  let idle = setTimeout(() => controller.abort(), AGENT_CONFIG.jobs.idleMs)
  const touch = () => {
    clearTimeout(idle)
    idle = setTimeout(() => controller.abort(), AGENT_CONFIG.jobs.idleMs)
  }
  try {
    const prompt = [
      job.skills.length > 0 &&
        `Usa estas skills (cárgalas con load_skill): ${job.skills.join(", ")}.`,
      scriptOutput &&
        `Salida del script previo:\n<salida>\n${scriptOutput.slice(0, 20_000)}\n</salida>`,
      job.prompt
    ]
      .filter(Boolean)
      .join("\n\n")
    const { result } = await runAgent({
      host: { ...host, interactive: false, surface: "headless" },
      threadId: `job-${job.id}`,
      turnId: `job-${Date.now()}`,
      profile: job.profile,
      mode: "manual",
      allowed: new Set(),
      messages: [{ role: "user", content: prompt }],
      abortSignal: controller.signal,
      onChunk: touch
    })
    const [raw, usage] = await Promise.all([result.text, result.totalUsage])
    const text = raw.trim()
    if (text === SILENT || text.endsWith(SILENT)) {
      return { job, status: "silent", text: "", usage }
    }
    return { job, status: "ok", text, usage }
  } finally {
    clearTimeout(idle)
  }
}

/** Por qué un script previo no puede correr solo (null = puede). */
export function preScriptRefusal(command: string): string | null {
  const hard = hardlineReason(command)
  if (hard) return `El script previo hace algo que nunca hago: ${hard}.`
  if (classifyCommand(command) === "dangerous") {
    return "El script previo es peligroso y no hay nadie presente para aprobarlo."
  }
  return null
}
