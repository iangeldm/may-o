import { parse } from "yaml"
import type { Skill, SkillSource } from "./local-skills"

/*
 * Leer una skill desde texto, sin tocar el disco: lo usan las oficiales
 * (importadas como texto) y local-skills.ts (carpetas).
 */

/** Lee un SKILL.md (frontmatter + cuerpo). */
export function parseSkill(text: string, fallbackName: string) {
  const match = text.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/)
  if (!match)
    return {
      name: fallbackName,
      description: "",
      body: text.trim(),
      pinned: false
    }
  let front: Record<string, unknown> = {}
  try {
    front = (parse(match[1]) as Record<string, unknown>) ?? {}
  } catch {
    front = {}
  }
  return {
    name: typeof front.name === "string" ? front.name : fallbackName,
    description: typeof front.description === "string" ? front.description : "",
    body: match[2].trim(),
    pinned: front.pinned === true
  }
}

/** Una skill que viene como textos en memoria ({ "SKILL.md": …, "references/x.md": … }). */
export function skillFromFiles(
  files: Record<string, string>,
  source: SkillSource,
  fallbackName = "skill"
): Skill {
  const parsed = parseSkill(files["SKILL.md"] ?? "", fallbackName)
  const contents = Object.fromEntries(
    Object.entries(files).filter(([file]) => file !== "SKILL.md")
  )
  return {
    ...parsed,
    source,
    files: Object.keys(contents),
    contents
  }
}
