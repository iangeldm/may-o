import type { PromptSkill, SkillFile } from "@/libs/skills/skill-prompt"
import type { RequestAuth } from "@/types/auth"
import type { Json } from "@/types/database.types"

/** Una skill con su id (para no repetirla entre activas y del proyecto). */
export type SkillRow = PromptSkill & { id: string }

const COLUMNS = "id, name, description, instructions, command, files"

type StoredSkill = Omit<SkillRow, "files"> & { files: Json }

/** Las skills (`skills`, `project_skills`) de quien llama. */
export class SkillModel {
  static async listEnabled(auth: RequestAuth): Promise<SkillRow[]> {
    const { data } = await auth.supabase
      .from("skills")
      .select(COLUMNS)
      .eq("user_id", auth.user.id)
      .eq("enabled", true)
    return (data ?? []).map(toRow)
  }

  /** Las del proyecto, aunque estén apagadas. */
  static async listForProject(
    auth: RequestAuth,
    projectId: string
  ): Promise<SkillRow[]> {
    const { data } = await auth.supabase
      .from("project_skills")
      .select(`skills(${COLUMNS})`)
      .eq("project_id", projectId)
      .eq("user_id", auth.user.id)
    return (data ?? []).flatMap((link) =>
      link.skills ? [toRow(link.skills)] : []
    )
  }

  static async find(auth: RequestAuth, id: string): Promise<SkillRow | null> {
    const { data } = await auth.supabase
      .from("skills")
      .select(COLUMNS)
      .eq("id", id)
      .eq("user_id", auth.user.id)
      .maybeSingle()
    return data ? toRow(data) : null
  }

  /** Todas, sin sus instrucciones (las lee el servidor al responder). */
  static async list(auth: RequestAuth) {
    const { data } = await auth.supabase
      .from("skills")
      .select("id, name, description, command, plugin_id, files")
      .eq("user_id", auth.user.id)
      .order("name")

    return (data ?? []).map((row) => ({
      id: row.id,
      name: row.name,
      description: row.description,
      command: row.command,
      pluginId: row.plugin_id,
      fileCount: toFiles(row.files).length
    }))
  }

  /** Los comandos "/" de las activas (menú del cuadro de texto). */
  static async listCommands(auth: RequestAuth) {
    const { data } = await auth.supabase
      .from("skills")
      .select("id, command, name, description")
      .eq("user_id", auth.user.id)
      .eq("enabled", true)
      .not("command", "is", null)
      .order("command")

    return (data ?? []).map((row) => ({
      id: row.id,
      command: row.command ?? "",
      name: row.name,
      description: row.description
    }))
  }

  /** Los comandos que ya usa la persona (al instalar no se repiten). */
  static async usedCommands(auth: RequestAuth): Promise<Set<string | null>> {
    const { data } = await auth.supabase
      .from("skills")
      .select("command")
      .eq("user_id", auth.user.id)
      .not("command", "is", null)
    return new Set((data ?? []).map((row) => row.command))
  }

  /** Los ids de las skills de un proyecto. */
  static async projectSkillIds(
    auth: RequestAuth,
    projectId: string
  ): Promise<string[]> {
    const { data } = await auth.supabase
      .from("project_skills")
      .select("skill_id")
      .eq("project_id", projectId)
      .eq("user_id", auth.user.id)
    return (data ?? []).map((row) => row.skill_id)
  }

  /** Reemplaza la lista entera de skills de un proyecto. */
  static async setProjectSkills(
    auth: RequestAuth,
    projectId: string,
    skillIds: string[]
  ): Promise<boolean> {
    const { error: deleteError } = await auth.supabase
      .from("project_skills")
      .delete()
      .eq("project_id", projectId)
      .eq("user_id", auth.user.id)
    if (deleteError) return false
    if (skillIds.length === 0) return true

    const { error } = await auth.supabase.from("project_skills").insert(
      skillIds.map((skillId) => ({
        project_id: projectId,
        skill_id: skillId
      }))
    )
    return !error
  }

  /** Las skills de una extensión instalada; lanza si falló. */
  static async insertForPlugin(
    auth: RequestAuth,
    rows: {
      name: string
      description: string
      instructions: string
      command: string | null
      plugin_id: string
      files: SkillFile[]
    }[]
  ): Promise<void> {
    if (rows.length === 0) return
    const { error } = await auth.supabase
      .from("skills")
      .insert(
        rows.map((row) => ({ ...row, files: row.files as unknown as Json }))
      )
    if (error) throw error
  }

  static async deleteForPlugin(
    auth: RequestAuth,
    pluginId: string
  ): Promise<boolean> {
    const { error } = await auth.supabase
      .from("skills")
      .delete()
      .eq("user_id", auth.user.id)
      .eq("plugin_id", pluginId)
    return !error
  }
}

function toRow(skill: StoredSkill): SkillRow {
  return { ...skill, files: toFiles(skill.files) }
}

/** La columna jsonb `files` como lista (lo que no tenga forma se ignora). */
function toFiles(value: Json): SkillFile[] {
  if (!Array.isArray(value)) return []
  return value.flatMap((item) =>
    item &&
    typeof item === "object" &&
    !Array.isArray(item) &&
    typeof item.path === "string" &&
    typeof item.content === "string"
      ? [{ path: item.path, content: item.content }]
      : []
  )
}
