"use server"

import { revalidatePath } from "next/cache"
import { type AgentJob, listJobs, updateJob } from "@may-o/agent"
import { SITE } from "@/config/site"
import { NO_SESSION } from "@/libs/session"
import { workStore } from "../libs/local-store"
import { workUser } from "../libs/work-user"

/** Pausar, reanudar, borrar o correr ya un trabajo programado. */
export async function manageWorkJob(
  id: string,
  action: "pause" | "resume" | "delete" | "run"
): Promise<{ error?: string }> {
  const userId = await workUser()
  if (!userId) return { error: NO_SESSION }
  const store = workStore(userId)
  if (action === "delete") {
    store.deleteJob(id)
  } else if (action === "run") {
    // Queda vencido: el programador lo corre en el próximo minuto.
    const job = listJobs(store).find((item) => item.id === id)
    if (!job) return { error: "No encontré ese trabajo." }
    const due: AgentJob = {
      ...job,
      enabled: true,
      nextRun: new Date().toISOString()
    }
    store.saveJob(due)
  } else if (!updateJob(store, id, { enabled: action === "resume" })) {
    return { error: "No encontré ese trabajo." }
  }
  revalidatePath(SITE.routes.activity)
  return {}
}
