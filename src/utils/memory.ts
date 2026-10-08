import type { LanguageModel } from "ai"
import { SITE } from "@/config/site"
import { rewriteMemory, scheduleAfterAnswer } from "@/libs/ai/memory"
import { ProfileModel } from "@/models/profile.model"
import { ProjectModel } from "@/models/project.model"
import type { RequestAuth } from "@/types/auth"

/*
 * Las memorias que se reescriben después de responder: la del proyecto y la
 * de la persona. Cada una devuelve `{ finish }`: el chat la llama con la
 * charla (o con `null` si no toca) cuando termina la respuesta.
 */

export function scheduleProjectMemory(
  auth: RequestAuth,
  projectId: string,
  model: LanguageModel,
  signal: AbortSignal
) {
  return scheduleAfterAnswer(signal, async (transcript) => {
    const current = await ProjectModel.findMemory(auth, projectId)
    if (current === null) return

    const memory = await rewriteMemory(
      model,
      "project",
      current,
      transcript,
      SITE.limits.projects.memoryChars
    )
    if (memory) await ProjectModel.updateMemory(auth, projectId, memory)
  })
}

export function scheduleUserMemory(
  auth: RequestAuth,
  model: LanguageModel,
  signal: AbortSignal
) {
  return scheduleAfterAnswer(signal, async (transcript) => {
    const current = await ProfileModel.findMemory(auth)
    // Si la apagó mientras respondía, no se escribe.
    if (!current?.enabled) return

    const memory = await rewriteMemory(
      model,
      "person",
      current.memory,
      transcript,
      SITE.limits.personalization.memoryChars
    )
    if (memory) await ProfileModel.updateMemory(auth, memory)
  })
}
