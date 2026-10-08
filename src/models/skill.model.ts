import type { PromptSkill } from "@/libs/skills/skill-prompt"
import { BaseModel } from "./base.model"

/** Una skill con su id (para no repetirla entre activas y del proyecto). */
export type SkillRow = PromptSkill & { id: string }

const COLUMNS = "id, name, description, instructions, command"

/** Las skills (`skills`, `project_skills`) de quien llama. */
export class SkillModel extends BaseModel {
  async listEnabled(): Promise<SkillRow[]> {
    const { data } = await this.db
      .from("skills")
      .select(COLUMNS)
      .eq("user_id", this.userId)
      .eq("enabled", true)
    return data ?? []
  }

  /** Las del proyecto, aunque estén apagadas. */
  async listForProject(projectId: string): Promise<SkillRow[]> {
    const { data } = await this.db
      .from("project_skills")
      .select(`skills(${COLUMNS})`)
      .eq("project_id", projectId)
      .eq("user_id", this.userId)
    return (data ?? []).flatMap((link) => (link.skills ? [link.skills] : []))
  }

  async find(id: string): Promise<SkillRow | null> {
    const { data } = await this.db
      .from("skills")
      .select(COLUMNS)
      .eq("id", id)
      .eq("user_id", this.userId)
      .maybeSingle()
    return data
  }
}
