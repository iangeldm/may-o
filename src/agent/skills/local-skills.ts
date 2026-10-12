import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  writeFileSync
} from "node:fs"
import path from "node:path"
import { parse, stringify } from "yaml"
import { SITE } from "@/config/site"
import { scanText } from "../prompt/scan"
import { OFFICIAL_SKILLS } from "./official"

/*
 * Skills en formato del ecosistema: una carpeta con SKILL.md (frontmatter
 * `name` y `description`) y, si hace falta, references/, templates/ y scripts/.
 *
 *   oficiales   vienen con May-O (src/agent/skills/official)
 *   personales  <dataDir>/skills/<nombre>/SKILL.md (las crea la persona o el agente)
 *   proyecto    <carpeta>/.mayo/skills/<nombre>/SKILL.md
 *   cuenta      las de May-O Server (las pasa la cara)
 *
 * El prompt solo lleva el índice; el cuerpo llega con load_skill.
 */

export type SkillSource = "official" | "personal" | "project" | "account"

export interface Skill {
  name: string
  description: string
  body: string
  source: SkillSource
  /** Carpeta de la skill (no en las oficiales ni las de la cuenta). */
  dir?: string
  /** La creó el agente (el curador solo archiva esas). */
  byAgent?: boolean
  pinned?: boolean
}

interface UsageFile {
  [name: string]: { lastUsed?: string; createdAt?: string; byAgent?: boolean }
}

export class SkillError extends Error {
  override name = "ToolError"
}

export function personalSkillsDir(dataDir: string) {
  return path.join(dataDir, "skills")
}

/** Todas las locales (oficiales, personales y del proyecto). */
export function listLocalSkills(
  dataDir: string,
  workspace: string | null
): Skill[] {
  const usage = readUsage(dataDir)
  const personal = readSkillDirs(personalSkillsDir(dataDir), "personal").map(
    (skill) => ({ ...skill, byAgent: usage[skill.name]?.byAgent ?? false })
  )
  const project = workspace
    ? readSkillDirs(path.join(workspace, ".mayo", "skills"), "project")
    : []
  // Una personal o del proyecto con el mismo nombre reemplaza a la oficial.
  const names = new Set(
    [...personal, ...project].map((skill) => key(skill.name))
  )
  const official = OFFICIAL_SKILLS.filter(
    (skill) => !names.has(key(skill.name))
  )
  return [...official, ...personal, ...project]
}

/** Anota que se usó (el curador archiva las del agente que nadie usa). */
export function markUsed(dataDir: string, name: string) {
  const usage = readUsage(dataDir)
  usage[name] = { ...usage[name], lastUsed: new Date().toISOString() }
  writeUsage(dataDir, usage)
}

/** Crea o reemplaza una skill personal (la usa skill_manage). */
export function saveSkill(
  dataDir: string,
  input: { name: string; description: string; body: string; byAgent: boolean }
) {
  const name = slug(input.name)
  if (!name) throw new SkillError("El nombre de la skill no es válido.")
  const description = input.description.trim().slice(0, 120)
  const scan = scanText(`${description}\n${input.body}`, "strict")
  if (!scan.ok) {
    throw new SkillError(
      `No guardo esa skill: parece una instrucción peligrosa (${scan.reasons.join(", ")}).`
    )
  }
  const dir = path.join(personalSkillsDir(dataDir), name)
  mkdirSync(dir, { recursive: true })
  const front = stringify({ name, description }).trim()
  writeFileSync(
    path.join(dir, "SKILL.md"),
    `---\n${front}\n---\n\n${input.body.trim()}\n`,
    "utf8"
  )
  const usage = readUsage(dataDir)
  usage[name] = {
    ...usage[name],
    createdAt: usage[name]?.createdAt ?? new Date().toISOString(),
    byAgent: usage[name]?.byAgent ?? input.byAgent
  }
  writeUsage(dataDir, usage)
  return { name, dir }
}

/** Borra una skill personal (a .archive, nunca de verdad). */
export function archiveSkill(dataDir: string, name: string) {
  const dir = path.join(personalSkillsDir(dataDir), slug(name))
  if (!existsSync(dir)) throw new SkillError(`No hay una skill «${name}».`)
  const archive = path.join(personalSkillsDir(dataDir), ".archive")
  mkdirSync(archive, { recursive: true })
  const target = path.join(archive, `${slug(name)}-${Date.now()}`)
  renameSync(dir, target)
  return { archived: target }
}

/**
 * El curador: las skills creadas por el agente que nadie usó en
 * `curatorDays` días se archivan (nunca se borran). Las fijadas no se tocan.
 */
export function curateSkills(dataDir: string, now = Date.now()) {
  const usage = readUsage(dataDir)
  const limit = SITE.ai.agent.curatorDays * 24 * 60 * 60 * 1000
  const archived: string[] = []
  for (const skill of readSkillDirs(personalSkillsDir(dataDir), "personal")) {
    const info = usage[skill.name]
    if (!info?.byAgent || skill.pinned) continue
    const last = Date.parse(info.lastUsed ?? info.createdAt ?? "")
    if (Number.isNaN(last) || now - last < limit) continue
    archiveSkill(dataDir, skill.name)
    archived.push(skill.name)
  }
  return archived
}

/** El índice para el prompt (sin cuerpos). */
export function skillsIndexPrompt(skills: Skill[]): string {
  if (skills.length === 0) return ""
  const lines = skills.map(
    (skill) =>
      `- ${skill.name}${skill.description ? `: ${skill.description}` : ""}`
  )
  return `Tus skills (procedimientos guardados). Si una sirve aunque sea en parte para lo que pide la persona, cárgala con load_skill ANTES de responder y síguela:\n${lines.join("\n")}`
}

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

function readSkillDirs(root: string, source: SkillSource): Skill[] {
  if (!existsSync(root)) return []
  return readdirSync(root, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && !entry.name.startsWith("."))
    .flatMap((entry) => {
      const dir = path.join(root, entry.name)
      const file = path.join(dir, "SKILL.md")
      if (!existsSync(file)) return []
      try {
        const parsed = parseSkill(readFileSync(file, "utf8"), entry.name)
        return [{ ...parsed, source, dir }]
      } catch {
        return []
      }
    })
}

function usageFile(dataDir: string) {
  return path.join(personalSkillsDir(dataDir), ".usage.json")
}

function readUsage(dataDir: string): UsageFile {
  try {
    return JSON.parse(readFileSync(usageFile(dataDir), "utf8")) as UsageFile
  } catch {
    return {}
  }
}

function writeUsage(dataDir: string, usage: UsageFile) {
  mkdirSync(personalSkillsDir(dataDir), { recursive: true })
  writeFileSync(usageFile(dataDir), JSON.stringify(usage, null, 1), "utf8")
}

function slug(name: string) {
  return name
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60)
}

function key(name: string) {
  return slug(name)
}

/** Para pruebas: borra las skills personales. */
export function removePersonalSkills(dataDir: string) {
  rmSync(personalSkillsDir(dataDir), { recursive: true, force: true })
}
