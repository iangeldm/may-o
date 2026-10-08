import type { PromptSkill } from "@/libs/skills/skill-prompt"
import { SkillModel, type SkillRow } from "@/models/skill.model"
import { BaseService } from "./base.service"

/** Las skills de una respuesta: las disponibles y la pedida con "/". */
export interface ChatSkills {
  available: PromptSkill[]
  forced: PromptSkill | null
}

/** Las skills que puede usar una conversación. */
export class SkillService extends BaseService {
  /**
   * Las activas, las del proyecto (aunque estén apagadas) y la del "/"
   * (`skillId`).
   */
  async loadForChat(
    projectId: string | null,
    skillId: string | null
  ): Promise<ChatSkills> {
    const skills = this.model(SkillModel)
    const [enabled, fromProject, forced] = await Promise.all([
      skills.listEnabled(),
      projectId ? skills.listForProject(projectId) : Promise.resolve([]),
      skillId ? skills.find(skillId) : Promise.resolve(null)
    ])

    const byId = new Map<string, SkillRow>(
      [...enabled, ...fromProject].map((skill) => [skill.id, skill])
    )
    return { available: [...byId.values()], forced }
  }
}
