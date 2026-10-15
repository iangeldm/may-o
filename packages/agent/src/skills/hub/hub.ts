import { createHash } from "node:crypto"
import {
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync
} from "node:fs"
import path from "node:path"
import { personalSkillsDir, slug } from "../local-skills"
import { OFFICIAL_SKILLS } from "../official"
import { type HubAudit, auditHubSkill } from "./audit"
import { type HubEntry, readHubLock, writeHubLock } from "./lock"
import {
  type HubDownload,
  HubError,
  type HubFetchOptions,
  downloadHubSkill,
  parseHubRef
} from "./source"

/*
 * Skills Hub: instalar skills de afuera (GitHub o una URL) como skills
 * personales, con su procedencia anotada en <dataDir>/skills/.hub.json:
 * de dónde salió, qué commit, cuándo, qué dijo la revisión y el sha256 de
 * cada archivo (así se sabe si alguien la cambió después).
 *
 *   prepareHubInstall   baja y revisa, sin escribir nada
 *   installHubSkill     escribe lo preparado (peligrosa nunca; precaución si la persona aceptó)
 *   checkHubSkills      ¿siguen como se instalaron?
 *   removeHubSkill      la archiva (nunca se borra) y la saca del candado
 */

export interface HubPlan {
  /** Nombre de la carpeta (slug). */
  name: string
  download: HubDownload
  audit: HubAudit
  /** Qué hay ya con ese nombre. */
  existing: "hub" | "personal" | "official" | null
  /** Si ya estaba instalada del hub: los archivos que cambian. */
  changes?: { added: string[]; changed: string[]; removed: string[] }
}

export interface HubStatus {
  entry: HubEntry
  /** ok, modificada (un archivo no coincide) o falta (borraron la carpeta). */
  state: "ok" | "modificada" | "falta"
  modified: string[]
}

/** Baja y revisa una skill sin instalarla. */
export async function prepareHubInstall(
  dataDir: string,
  input: string,
  options: HubFetchOptions = {}
): Promise<HubPlan> {
  const download = await downloadHubSkill(parseHubRef(input), options)
  const audit = auditHubSkill(download.name, download.files)
  const name = slug(audit.meta.name) || slug(download.name)
  if (!name) throw new HubError("La skill no tiene un nombre válido.")
  const lock = readHubLock(dataDir)
  const dir = path.join(personalSkillsDir(dataDir), name)
  const existing = lock[name]
    ? "hub"
    : existsSync(path.join(dir, "SKILL.md"))
      ? "personal"
      : OFFICIAL_SKILLS.some((skill) => slug(skill.name) === name)
        ? "official"
        : null
  return {
    name,
    download,
    audit,
    existing,
    ...(lock[name] && { changes: diffFiles(lock[name].files, download.files) })
  }
}

/**
 * Instala lo preparado. Una «peligrosa» nunca; una con «precaución» solo si
 * `accept`. No pisa una skill personal que no vino del hub.
 */
export function installHubSkill(
  dataDir: string,
  plan: HubPlan,
  options: { accept?: boolean; now?: Date } = {}
): HubEntry {
  if (plan.audit.verdict === "peligrosa") {
    throw new HubError(
      `No instalo «${plan.name}»: la revisión la marcó como peligrosa.`
    )
  }
  if (plan.audit.verdict === "precaución" && !options.accept) {
    throw new HubError(
      `«${plan.name}» necesita tu confirmación (revisión: precaución).`
    )
  }
  if (plan.existing === "personal") {
    throw new HubError(
      `Ya tienes una skill personal «${plan.name}» que no vino del hub. Archívala o renómbrala primero.`
    )
  }
  const root = personalSkillsDir(dataDir)
  const dir = path.join(root, plan.name)
  // Primero a una carpeta temporal: si algo falla, la anterior sigue intacta.
  const temp = path.join(root, `.hub-${plan.name}-${Date.now()}`)
  mkdirSync(temp, { recursive: true })
  try {
    for (const [file, content] of Object.entries(plan.download.files)) {
      const target = path.resolve(temp, file)
      if (!isInside(temp, target)) {
        throw new HubError(`«${file}» saldría de la carpeta de la skill.`)
      }
      mkdirSync(path.dirname(target), { recursive: true })
      writeFileSync(target, content, "utf8")
    }
    if (existsSync(dir)) {
      const archive = path.join(root, ".archive")
      mkdirSync(archive, { recursive: true })
      renameSync(dir, path.join(archive, `${plan.name}-${Date.now()}`))
    }
    renameSync(temp, dir)
  } catch (error) {
    rmSync(temp, { recursive: true, force: true })
    throw error
  }
  const now = (options.now ?? new Date()).toISOString()
  const lock = readHubLock(dataDir)
  const entry: HubEntry = {
    name: plan.name,
    origin: plan.download.origin,
    installedAt: lock[plan.name]?.installedAt ?? now,
    updatedAt: now,
    ...(plan.audit.meta.license && { license: plan.audit.meta.license }),
    verdict: plan.audit.verdict,
    ...(plan.audit.verdict === "precaución" && { accepted: true }),
    files: hashFiles(plan.download.files)
  }
  lock[plan.name] = entry
  writeHubLock(dataDir, lock)
  return entry
}

/** Las instaladas del hub y si siguen como se bajaron. */
export function checkHubSkills(dataDir: string): HubStatus[] {
  const lock = readHubLock(dataDir)
  return Object.values(lock).map((entry) => {
    const dir = path.join(personalSkillsDir(dataDir), entry.name)
    if (!existsSync(path.join(dir, "SKILL.md"))) {
      return { entry, state: "falta", modified: [] }
    }
    const modified = Object.entries(entry.files)
      .filter(([file, hash]) => {
        const target = path.join(dir, file)
        return (
          !existsSync(target) || sha256(readFileSync(target, "utf8")) !== hash
        )
      })
      .map(([file]) => file)
    return { entry, state: modified.length ? "modificada" : "ok", modified }
  })
}

/** La archiva (a .archive, nunca se borra) y la saca del candado. */
export function removeHubSkill(dataDir: string, name: string) {
  const lock = readHubLock(dataDir)
  const id = slug(name)
  if (!lock[id]) throw new HubError(`«${name}» no se instaló desde el hub.`)
  const root = personalSkillsDir(dataDir)
  const dir = path.join(root, id)
  let archived: string | undefined
  if (existsSync(dir)) {
    const archive = path.join(root, ".archive")
    mkdirSync(archive, { recursive: true })
    archived = path.join(archive, `${id}-${Date.now()}`)
    renameSync(dir, archived)
  }
  delete lock[id]
  writeHubLock(dataDir, lock)
  return { name: id, ...(archived && { archived }) }
}

function hashFiles(files: Record<string, string>) {
  return Object.fromEntries(
    Object.entries(files).map(([file, text]) => [file, sha256(text)])
  )
}

function diffFiles(
  before: Record<string, string>,
  files: Record<string, string>
) {
  const after = hashFiles(files)
  return {
    added: Object.keys(after).filter((file) => !(file in before)),
    changed: Object.keys(after).filter(
      (file) => file in before && before[file] !== after[file]
    ),
    removed: Object.keys(before).filter((file) => !(file in after))
  }
}

function sha256(text: string) {
  return createHash("sha256").update(text, "utf8").digest("hex")
}

function isInside(root: string, target: string) {
  const rel = path.relative(root, target)
  return !!rel && !rel.startsWith("..") && !path.isAbsolute(rel)
}
