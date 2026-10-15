import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  realpathSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync
} from "node:fs"
import path from "node:path"
import { stringify } from "yaml"
import { AGENT_CONFIG } from "../config"
import { guardContext, scanText } from "../prompt/scan"
import { SKILL_FILE_PATTERN } from "../protocol"
import { readHubLock } from "./hub/lock"
import { OFFICIAL_SKILLS } from "./official"
import { parseSkill } from "./parse"

export { parseSkill, skillFromFiles } from "./parse"

/*
 * Skills en formato del ecosistema (docs/skills.md): una carpeta con SKILL.md
 * (frontmatter `name`, `description`, `pinned`) y archivos de apoyo en
 * references/, templates/ y examples/.
 *
 *   oficiales   vienen con May-O (skills/official)
 *   personales  <dataDir>/skills/<nombre>/SKILL.md (las crea la persona o el agente)
 *   proyecto    <carpeta>/.mayo/skills/<nombre>/SKILL.md
 *   cuenta      las de May-O Server (las pasa la cara)
 *   hub         personales bajadas de GitHub o una URL (skills/hub): se
 *               revisan al cargarse, como las del proyecto
 *
 * Tres niveles: el prompt lleva el índice (nombre + cuándo usarla), load_skill
 * trae el cuerpo y la lista de archivos, read_skill_file un archivo.
 */

export type SkillSource = "official" | "personal" | "project" | "account"

export interface Skill {
  name: string
  description: string
  body: string
  source: SkillSource
  /** Archivos de apoyo, rutas relativas ("references/checklist.md"). */
  files: string[]
  /** Contenido de los archivos cuando no están en disco (oficiales, cuenta). */
  contents?: Record<string, string>
  /** Carpeta de la skill (personales y de proyecto). */
  dir?: string
  /** La creó el agente (el curador solo archiva esas). */
  byAgent?: boolean
  pinned?: boolean
  /** Vino del Skills Hub: de dónde y qué commit. */
  hub?: { url: string; commit?: string }
}

interface UsageFile {
  [key: string]: { lastUsed?: string; createdAt?: string; byAgent?: boolean }
}

export class SkillError extends Error {
  override name = "ToolError"
}

const FOLDERS = ["references", "templates", "examples"]
// Orden al deduplicar: la más cercana a la persona gana.
const PRIORITY: SkillSource[] = ["project", "personal", "account", "official"]
const LIMITS = AGENT_CONFIG.skills

export function personalSkillsDir(dataDir: string) {
  return path.join(dataDir, "skills")
}

/** Todas las locales (oficiales, personales y del proyecto), sin repetidas. */
export function listLocalSkills(
  dataDir: string,
  workspace: string | null
): Skill[] {
  const usage = readUsage(dataDir)
  const lock = readHubLock(dataDir)
  const personal = readSkillDirs(personalSkillsDir(dataDir), "personal").map(
    (skill) => {
      const entry = lock[path.basename(skill.dir ?? "")]
      if (!entry) {
        return { ...skill, byAgent: usage[slug(skill.name)]?.byAgent ?? false }
      }
      // Del hub: más archivos (scripts/, assets/) y revisada como externa.
      return guardExternalSkill({
        ...skill,
        files: listHubFiles(skill.dir!),
        byAgent: false,
        hub: {
          url: entry.origin.url,
          ...(entry.origin.commit && { commit: entry.origin.commit })
        }
      })
    }
  )
  const project = workspace
    ? readSkillDirs(path.join(workspace, ".mayo", "skills"), "project")
    : []
  return mergeSkills([...OFFICIAL_SKILLS, ...personal, ...project])
}

/**
 * Una sola por nombre: proyecto > personal > cuenta > oficial. Así una skill
 * del proyecto o personal reemplaza a la oficial que se llama igual.
 */
export function mergeSkills(skills: Skill[]): Skill[] {
  const byKey = new Map<string, Skill>()
  for (const skill of skills) {
    const id = slug(skill.name)
    const current = byKey.get(id)
    if (
      !current ||
      PRIORITY.indexOf(skill.source) < PRIORITY.indexOf(current.source)
    ) {
      byKey.set(id, skill)
    }
  }
  // Conserva el orden de llegada (oficiales primero, como en el índice).
  return skills.filter((skill) => byKey.get(slug(skill.name)) === skill)
}

/** Busca por nombre o por slug («Facturas mensuales» = «facturas-mensuales»). */
export function findSkill(skills: Skill[], name: string): Skill | undefined {
  const wanted = name.trim().toLowerCase()
  return (
    skills.find((skill) => skill.name.toLowerCase() === wanted) ??
    skills.find((skill) => slug(skill.name) === slug(name))
  )
}

/** Las que más se parecen a lo que se busca (nombre > descripción > cuerpo). */
export function searchSkills(skills: Skill[], query: string, limit = 8) {
  const words = normalize(query)
    .split(/\s+/)
    .filter((word) => word.length > 2)
  if (words.length === 0) return []
  return skills
    .map((skill) => {
      const name = normalize(skill.name)
      const description = normalize(skill.description)
      const body = normalize(skill.body)
      const score = words.reduce(
        (sum, word) =>
          sum +
          (name.includes(word) ? 5 : 0) +
          (description.includes(word) ? 3 : 0) +
          (body.includes(word) ? 1 : 0),
        0
      )
      return { skill, score }
    })
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map(({ skill }) => skill)
}

/**
 * Un archivo de apoyo de una skill. Nunca sale de su carpeta, y los de un
 * proyecto (pueden venir de un repo clonado) se revisan contra inyecciones.
 */
export function readSkillFile(skill: Skill, file: string) {
  const wanted = file.trim().replaceAll("\\", "/").replace(/^\.\//, "")
  if (!skill.files.includes(wanted)) {
    throw new SkillError(
      skill.files.length
        ? `«${skill.name}» no tiene «${file}». Sus archivos: ${skill.files.join(", ")}`
        : `«${skill.name}» no tiene archivos de apoyo.`
    )
  }
  let text = skill.contents?.[wanted]
  if (text === undefined && skill.dir) {
    const target = path.resolve(skill.dir, wanted)
    const root = realpathSync.native(skill.dir)
    const real = existsSync(target) ? realpathSync.native(target) : ""
    if (!real || !isInside(root, real)) {
      throw new SkillError(`«${file}» no está dentro de la skill.`)
    }
    text = readFileSync(real, "utf8")
  }
  if (text === undefined) throw new SkillError(`No pude leer «${file}».`)
  if (skill.source === "project" || skill.hub) {
    text = guardContext(`${skill.name}/${wanted}`, text)
  }
  const truncated = text.length > LIMITS.fileChars
  return {
    path: wanted,
    content: truncated ? text.slice(0, LIMITS.fileChars) : text,
    ...(truncated && { nota: "Archivo recortado por largo." })
  }
}

/** Anota que se usó (el curador archiva las del agente que nadie usa). */
export function markUsed(dataDir: string, skill: Skill) {
  const usage = readUsage(dataDir)
  const id = usageKey(skill)
  usage[id] = { ...usage[id], lastUsed: new Date().toISOString() }
  writeUsage(dataDir, usage)
}

/** Crea o reemplaza el SKILL.md de una skill personal (la usa skill_manage). */
export function saveSkill(
  dataDir: string,
  input: { name: string; description: string; body: string; byAgent: boolean }
) {
  const name = slug(input.name)
  if (!name) throw new SkillError("El nombre de la skill no es válido.")
  const description = input.description.trim().slice(0, LIMITS.descriptionChars)
  assertSafe(`${description}\n${input.body}`)
  const dir = path.join(personalSkillsDir(dataDir), name)
  const file = path.join(dir, "SKILL.md")
  // Corregirla no la desfija.
  const pinned =
    existsSync(file) && parseSkill(readFileSync(file, "utf8"), name).pinned
  mkdirSync(dir, { recursive: true })
  const front = stringify({
    name,
    description,
    ...(pinned && { pinned: true })
  }).trim()
  writeFileSync(file, `---\n${front}\n---\n\n${input.body.trim()}\n`, "utf8")
  const usage = readUsage(dataDir)
  usage[name] = {
    ...usage[name],
    createdAt: usage[name]?.createdAt ?? new Date().toISOString(),
    byAgent: usage[name]?.byAgent ?? input.byAgent
  }
  writeUsage(dataDir, usage)
  return { name, dir }
}

/** Escribe un archivo de apoyo de una skill personal que ya existe. */
export function saveSkillFile(
  dataDir: string,
  name: string,
  file: string,
  content: string
) {
  const dir = personalDir(dataDir, name)
  const wanted = checkFilePath(file)
  if (content.length > LIMITS.fileChars) {
    throw new SkillError(
      `El archivo pasa de ${LIMITS.fileChars} caracteres: divídelo.`
    )
  }
  const current = listFiles(dir)
  if (!current.includes(wanted) && current.length >= LIMITS.maxFiles) {
    throw new SkillError(`Una skill tiene hasta ${LIMITS.maxFiles} archivos.`)
  }
  assertSafe(content)
  const target = path.join(dir, wanted)
  mkdirSync(path.dirname(target), { recursive: true })
  writeFileSync(target, content.trim() + "\n", "utf8")
  return { name: slug(name), file: wanted }
}

/** Quita un archivo de apoyo (a .archive, nunca de verdad). */
export function removeSkillFile(dataDir: string, name: string, file: string) {
  const dir = personalDir(dataDir, name)
  const wanted = checkFilePath(file)
  const target = path.join(dir, wanted)
  if (!existsSync(target)) throw new SkillError(`No existe «${wanted}».`)
  const archive = path.join(personalSkillsDir(dataDir), ".archive")
  mkdirSync(archive, { recursive: true })
  const moved = path.join(
    archive,
    `${slug(name)}-${wanted.replaceAll("/", "_")}-${Date.now()}`
  )
  renameSync(target, moved)
  return { archived: moved }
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
  const limit = AGENT_CONFIG.curatorDays * 24 * 60 * 60 * 1000
  const archived: string[] = []
  for (const skill of readSkillDirs(personalSkillsDir(dataDir), "personal")) {
    const info = usage[slug(skill.name)]
    if (!info?.byAgent || skill.pinned) continue
    const last = Date.parse(info.lastUsed ?? info.createdAt ?? "")
    if (Number.isNaN(last) || now - last < limit) continue
    archiveSkill(dataDir, skill.name)
    archived.push(skill.name)
  }
  return archived
}

/** El curador como mucho una vez al día (lo llama el programador de trabajos). */
export function curateSkillsDaily(dataDir: string, now = Date.now()) {
  const marker = path.join(personalSkillsDir(dataDir), ".curated")
  const day = new Date(now).toISOString().slice(0, 10)
  if (existsSync(marker) && readFileSync(marker, "utf8").trim() === day) {
    return []
  }
  const archived = curateSkills(dataDir, now)
  mkdirSync(personalSkillsDir(dataDir), { recursive: true })
  writeFileSync(marker, day, "utf8")
  return archived
}

/**
 * El índice para el prompt (sin cuerpos). Si no cabe en `indexChars`, van
 * primero las fijadas y se avisa cuántas faltan (las encuentra skill_search).
 */
export function skillsIndexPrompt(skills: Skill[]): string {
  if (skills.length === 0) return ""
  const ordered = [
    ...skills.filter((skill) => skill.pinned),
    ...skills.filter((skill) => !skill.pinned)
  ]
  const lines: string[] = []
  let size = 0
  for (const skill of ordered) {
    const extra = skill.files.length ? ` (+${skill.files.length} guías)` : ""
    const line = `- ${skill.name}${skill.description ? `: ${skill.description}` : ""}${extra}`
    if (size + line.length > LIMITS.indexChars && lines.length > 0) break
    lines.push(line)
    size += line.length + 1
  }
  const missing = ordered.length - lines.length
  const more = missing
    ? `\n…y ${missing} más: búscalas con skill_search si ninguna de estas sirve.`
    : ""
  return `Tus skills (procedimientos probados). Si una sirve aunque sea en parte para lo que pide la persona, cárgala con load_skill ANTES de responder y síguela paso a paso. Sus guías se leen con read_skill_file solo cuando el cuerpo lo indique:\n${lines.join("\n")}${more}`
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
        const skill: Skill = { ...parsed, source, dir, files: listFiles(dir) }
        return [source === "project" ? guardExternalSkill(skill) : skill]
      } catch {
        return []
      }
    })
}

/** Una skill de un repo clonado o del hub que intenta cambiar las reglas no entra. */
function guardExternalSkill(skill: Skill): Skill {
  const scan = scanText(`${skill.description}\n${skill.body}`)
  if (scan.ok) return skill
  return {
    ...skill,
    description: "(bloqueada: posible inyección)",
    body: guardContext(
      `la skill ${skill.name}`,
      `${skill.description}\n${skill.body}`
    ),
    files: []
  }
}

/** Los archivos de apoyo de una carpeta (dos niveles, rutas con "/"). */
function listFiles(dir: string): string[] {
  const found: string[] = []
  const walk = (folder: string, depth: number) => {
    if (!existsSync(folder) || found.length >= LIMITS.maxFiles) return
    for (const entry of readdirSync(folder, { withFileTypes: true })) {
      if (entry.name.startsWith(".")) continue
      const full = path.join(folder, entry.name)
      if (entry.isDirectory()) {
        if (depth < 1) walk(full, depth + 1)
        continue
      }
      const rel = path.relative(dir, full).replaceAll("\\", "/")
      if (!SKILL_FILE_PATTERN.test(rel.toLowerCase())) continue
      if (statSync(full).size > LIMITS.fileChars * 4) continue
      found.push(rel)
      if (found.length >= LIMITS.maxFiles) return
    }
  }
  for (const folder of FOLDERS)
    walk(path.join(/*turbopackIgnore: true*/ dir, folder), 0)
  return found.sort()
}

/**
 * Los archivos de una skill del hub: cualquier carpeta (scripts/, assets/…)
 * hasta tres niveles, solo texto. Nunca se ejecutan solos: la IA los lee con
 * read_skill_file o los corre con sh_* (y eso pregunta).
 */
function listHubFiles(dir: string): string[] {
  const found: string[] = []
  const max = AGENT_CONFIG.skills.hub.maxFiles
  const walk = (folder: string, depth: number) => {
    if (found.length >= max) return
    for (const entry of readdirSync(folder, { withFileTypes: true })) {
      if (entry.name.startsWith(".")) continue
      const full = path.join(folder, entry.name)
      if (entry.isDirectory()) {
        if (depth < 2) walk(full, depth + 1)
        continue
      }
      const rel = path.relative(dir, full).replaceAll("\\", "/")
      if (rel === "SKILL.md" || !entry.isFile()) continue
      if (statSync(full).size > AGENT_CONFIG.skills.hub.fileBytes) continue
      found.push(rel)
      if (found.length >= max) return
    }
  }
  walk(dir, 0)
  return found.sort()
}

function personalDir(dataDir: string, name: string) {
  const dir = path.join(personalSkillsDir(dataDir), slug(name))
  if (!existsSync(path.join(dir, "SKILL.md"))) {
    throw new SkillError(`No hay una skill personal «${name}». Créala primero.`)
  }
  return dir
}

function checkFilePath(file: string) {
  const wanted = file.trim().replaceAll("\\", "/").replace(/^\.\//, "")
  if (!SKILL_FILE_PATTERN.test(wanted)) {
    throw new SkillError(
      "Ruta no válida: usa references/, templates/ o examples/ con un nombre en minúsculas y .md, .txt, .csv, .json o .yaml."
    )
  }
  return wanted
}

function assertSafe(text: string) {
  const scan = scanText(text, "strict")
  if (!scan.ok) {
    throw new SkillError(
      `No guardo esa skill: parece una instrucción peligrosa (${scan.reasons.join(", ")}).`
    )
  }
}

function isInside(root: string, target: string) {
  const rel = path.relative(root, target)
  return !!rel && !rel.startsWith("..") && !path.isAbsolute(rel)
}

function usageKey(skill: Skill) {
  const id = slug(skill.name)
  return skill.source === "personal" ? id : `${skill.source}:${id}`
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

function normalize(text: string) {
  return text.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "")
}

/** «Facturas mensuales» → «facturas-mensuales» (nombre de la carpeta). */
export function slug(name: string) {
  return normalize(name.trim())
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60)
}

/** Para pruebas: borra las skills personales. */
export function removePersonalSkills(dataDir: string) {
  rmSync(personalSkillsDir(dataDir), { recursive: true, force: true })
}
