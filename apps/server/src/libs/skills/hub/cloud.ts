import { createHash } from "node:crypto"
import { SITE } from "@/config/site"
import type { SkillFile } from "../skill-prompt"
import type { HubAudit, HubFinding, HubVerdict } from "./audit"
import { type HubDownload, HubError, type HubRef } from "./source"

/*
 * Skills Hub en la nube: lo que se bajó y se revisó (`source.ts`, `audit.ts`)
 * pasa a una fila de `skills` con su procedencia en la columna `hub`. En el
 * escritorio y el CLI la skill va a una carpeta (packages/agent skills/hub);
 * aquí, SKILL.md queda como `instructions` y lo demás como `files`.
 *
 * Revisar e instalar son dos pedidos sin estado (Vercel no guarda memoria
 * entre uno y otro): la revisión devuelve el commit y un `digest` de los
 * archivos, y al instalar se vuelve a bajar ese commit y el digest tiene que
 * coincidir. Así se instala exactamente lo que la persona vio.
 */

const LIMITS = SITE.server.skillsHub

/** La procedencia de una skill del hub (columna `skills.hub`). */
export interface HubInfo {
  /** Para mostrar y para volver a bajarla al actualizar (sin el commit fijado). */
  ref: string
  url: string
  commit?: string
  license?: string
  verdict: HubVerdict
  /** La persona aceptó una con «precaución». */
  accepted?: boolean
  installedAt: string
  updatedAt: string
  digest: string
  /** sha256 de cada archivo bajado (para ver qué cambia al actualizar). */
  files: Record<string, string>
}

/** Una skill lista para guardar en `skills`. */
export interface CloudSkill {
  name: string
  description: string
  instructions: string
  files: SkillFile[]
}

/** Lo que dijo la revisión, tal como lo ve la persona antes de instalar. */
export interface HubReview {
  name: string
  description: string
  /** Lo que se manda de vuelta al instalar. */
  source: string
  ref: string
  url: string
  commit?: string
  digest: string
  license?: string
  verdict: HubVerdict
  findings: HubFinding[]
  files: string[]
  skipped: HubDownload["skipped"]
  /** Qué hay ya con ese nombre: una del hub (se actualiza) u otra tuya. */
  existing: "hub" | "propia" | null
  changes?: { added: string[]; changed: string[]; removed: string[] }
  /** Ya instalada en este mismo contenido. */
  upToDate: boolean
}

/** «Facturas mensuales» → «facturas-mensuales». Copia de `slug` en packages/agent. */
export function slug(name: string) {
  return name
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60)
}

/** La misma fuente, pero fijada a un commit (para instalar lo revisado). */
export function pinRef(ref: HubRef, commit: string | undefined): HubRef {
  return ref.kind === "github" && commit ? { ...ref, ref: commit } : ref
}

/**
 * Lo que se guarda como `ref`: dónde está la skill, con la rama que pidió la
 * persona (no el commit fijado), para que «Actualizar» siga a la rama.
 */
export function originRef(download: HubDownload, asked: HubRef) {
  if (download.origin.kind !== "github" || asked.kind !== "github") {
    return download.origin.ref
  }
  const location = [download.origin.repo, download.origin.path]
    .filter(Boolean)
    .join("/")
  return asked.ref ? `${location}@${asked.ref}` : location
}

/** Una huella de todos los archivos (mismo contenido → mismo digest). */
export function digestFiles(files: Record<string, string>) {
  const hash = createHash("sha256")
  for (const path of Object.keys(files).sort()) {
    hash.update(`${path}\u0000${files[path]}\u0000`)
  }
  return hash.digest("hex")
}

export function hashFiles(files: Record<string, string>) {
  return Object.fromEntries(
    Object.entries(files).map(([path, text]) => [path, sha256(text)])
  )
}

/** Qué archivos cambian respecto a lo instalado. */
export function diffFiles(
  before: Record<string, string>,
  files: Record<string, string>
) {
  const after = hashFiles(files)
  return {
    added: Object.keys(after).filter((path) => !(path in before)),
    changed: Object.keys(after).filter(
      (path) => path in before && before[path] !== after[path]
    ),
    removed: Object.keys(before).filter((path) => !(path in after))
  }
}

/** SKILL.md → `instructions` (sin frontmatter); lo demás → `files`. */
export function toCloudSkill(
  name: string,
  download: HubDownload,
  audit: HubAudit
): CloudSkill {
  const instructions = stripFrontmatter(download.files["SKILL.md"] ?? "").trim()
  if (!instructions) throw new HubError("El SKILL.md no trae instrucciones.")
  if (instructions.length > LIMITS.instructionsLength) {
    throw new HubError(
      `El SKILL.md pasa de ${LIMITS.instructionsLength} caracteres: es muy largo para guardarlo en tu cuenta.`
    )
  }
  return {
    name,
    description: audit.meta.description.slice(0, LIMITS.descriptionLength),
    instructions,
    files: Object.entries(download.files)
      .filter(([path]) => path !== "SKILL.md")
      .map(([path, content]) => ({ path, content }))
  }
}

/** Lee la columna `hub` (lo que no tenga forma cuenta como «no es del hub»). */
export function readHubInfo(value: unknown): HubInfo | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null
  const info = value as Partial<HubInfo>
  if (typeof info.ref !== "string" || typeof info.digest !== "string") {
    return null
  }
  return info as HubInfo
}

function stripFrontmatter(text: string) {
  return text.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/, "")
}

function sha256(text: string) {
  return createHash("sha256").update(text, "utf8").digest("hex")
}
