import { type AgentJob, curateSkillsDaily, runDueJobs } from "@may-o/agent"
import { SITE } from "@/config/site"
import type { ChatMessage } from "@/features/chat"
import {
  createWorkHost,
  getThread,
  getWorkProfile,
  saveMessage,
  workStore,
  workUser
} from "@/features/work/server"
import { recordUsage } from "@/libs/ai/server/remote-model"
import { resolveWorkModel } from "@/libs/ai/server/work-model"

/*
 * Corre los trabajos programados que tocan (lo llama Electron cada minuto,
 * electron/scheduler.ts). Sin nadie presente: el agente no pregunta, lo que
 * pediría permiso se niega. El resultado queda en la conversación donde se
 * creó el trabajo y vuelve a Electron para avisar.
 */
export const maxDuration = 600

export async function POST() {
  const userId = await workUser()
  const profile = await getWorkProfile()
  if (!userId || !profile) {
    return new Response("Inicia sesión.", { status: 401 })
  }
  const store = workStore(userId)
  // Una vez al día: archiva las skills del agente que nadie usó (nunca borra).
  curateSkillsDaily(store.dataDir)

  // Los modelos llamados desde el equipo no cuentan para los límites de la cuenta.
  const direct = new Set<string>()
  const outcomes = await runDueJobs(
    store.dataDir,
    async (job) => {
      const resolved = await resolveWorkModel(job.model)
      if ("error" in resolved) throw new Error(resolved.error)
      if (resolved.direct) direct.add(job.model)
      const { host } = await createWorkHost({
        userId,
        profile,
        model: job.model,
        resolved,
        folder: job.workspace,
        surface: "headless",
        desktop: false,
        skillId: null,
        autoApprove: false
      })
      return host
    },
    (job, _prompt, answer) => saveResult(userId, job, answer)
  )

  for (const outcome of outcomes) {
    if (outcome.usage && !direct.has(outcome.job.model)) {
      await recordUsage(outcome.job.model, { usage: outcome.usage })
    }
  }

  return Response.json({
    outcomes: outcomes.map((outcome) => ({
      title: outcome.job.title,
      text: outcome.text,
      status: outcome.status,
      deliver: outcome.job.deliver,
      path: outcome.job.threadId
        ? `${SITE.routes.work}/${outcome.job.threadId}`
        : undefined
    }))
  })
}

/** El resultado como dos mensajes en la conversación del trabajo. */
async function saveResult(userId: string, job: AgentJob, answer: string) {
  if (!job.threadId || !(await getThread(userId, job.threadId))) return
  const now = new Date().toISOString()
  const question: ChatMessage = {
    id: crypto.randomUUID(),
    role: "user",
    parts: [{ type: "text", text: `⏰ ${job.title} (trabajo programado)` }],
    metadata: { createdAt: now }
  }
  const reply: ChatMessage = {
    id: crypto.randomUUID(),
    role: "assistant",
    parts: [{ type: "text", text: answer }],
    metadata: { model: job.model, createdAt: now }
  }
  await saveMessage(userId, job.threadId, question)
  await saveMessage(userId, job.threadId, reply)
}
