import type { LanguageModel } from "ai"
import { SITE } from "@/config/site"
import { rewriteMemory, scheduleAfterAnswer } from "@/libs/ai/memory"
import { ProfileModel } from "@/models/profile.model"
import { ProjectModel } from "@/models/project.model"
import { BaseService } from "./base.service"

/*
 * Las memorias que se reescriben después de responder: la del proyecto y la
 * de la persona. Cada una devuelve `{ finish }`: el chat la llama con la
 * charla (o con `null` si no toca) cuando termina la respuesta.
 */
export class MemoryService extends BaseService {
  scheduleProject(
    projectId: string,
    model: LanguageModel,
    signal: AbortSignal
  ) {
    return scheduleAfterAnswer(signal, async (transcript) => {
      const projects = this.model(ProjectModel)
      const current = await projects.findMemory(projectId)
      if (current === null) return

      const memory = await rewriteMemory(
        model,
        "project",
        current,
        transcript,
        SITE.limits.projects.memoryChars
      )
      if (memory) await projects.updateMemory(projectId, memory)
    })
  }

  scheduleUser(model: LanguageModel, signal: AbortSignal) {
    return scheduleAfterAnswer(signal, async (transcript) => {
      const profiles = this.model(ProfileModel)
      const current = await profiles.findMemory()
      // Si la apagó mientras respondía, no se escribe.
      if (!current?.enabled) return

      const memory = await rewriteMemory(
        model,
        "person",
        current.memory,
        transcript,
        SITE.limits.personalization.memoryChars
      )
      if (memory) await profiles.updateMemory(memory)
    })
  }
}
