import {
  type HubPlan,
  type HubStatus,
  checkHubSkills,
  formatHubRef,
  installHubSkill,
  listHubCandidates,
  parseHubRef,
  prepareHubInstall,
  readHubLock,
  removeHubSkill
} from "@may-o/agent"
import { randomUUID } from "node:crypto"
import "server-only"
import type { HubCandidateRow, HubReview, HubSkillRow } from "../types"
import { workStore } from "./local-store"

/*
 * El Skills Hub (`@may-o/agent` skills/hub) en el escritorio: lo mismo que
 * `mayo skills`, sobre las skills personales de Work de quien inició sesión.
 * Revisar e instalar son dos pasos: lo revisado se guarda unos minutos aquí
 * (`token`) para instalar exactamente eso, el mismo commit que se vio.
 */

// Lo revisado y no instalado se olvida a los 15 minutos.
const PLAN_TTL_MS = 15 * 60_000

const plans = new Map<string, { userId: string; plan: HubPlan; at: number }>()

function options() {
  const token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN
  return token ? { githubToken: token } : {}
}

function dataDir(userId: string) {
  return workStore(userId).dataDir
}

/** Las skills del hub instaladas y si siguen como se bajaron. */
export function listHubSkills(userId: string): HubSkillRow[] {
  return checkHubSkills(dataDir(userId)).map(toRow)
}

/** Qué skills hay en un repo (dueño/repo o URL). */
export async function browseHubSkills(
  input: string
): Promise<HubCandidateRow[]> {
  const ref = parseHubRef(input)
  const found = await listHubCandidates(ref, options())
  const base = ref.kind === "github" ? `${ref.owner}/${ref.repo}` : ref.url
  return found.map((candidate) => ({
    name: candidate.name,
    source:
      ref.kind === "github"
        ? [base, candidate.path].filter(Boolean).join("/")
        : formatHubRef(ref)
  }))
}

/** Baja y revisa sin instalar. `update`: vuelve a bajar una instalada de su misma fuente. */
export async function reviewHubSkill(
  userId: string,
  input: string,
  update = false
): Promise<HubReview> {
  forgetOld()
  const source = update
    ? readHubLock(dataDir(userId))[input]?.origin.ref
    : input
  if (!source) throw new Error(`«${input}» no se instaló desde el hub.`)
  const plan = await prepareHubInstall(dataDir(userId), source, options())
  const token = randomUUID()
  plans.set(token, { userId, plan, at: Date.now() })
  const installed = readHubLock(dataDir(userId))[plan.name]
  return {
    token,
    name: plan.name,
    description: plan.audit.meta.description,
    ref: plan.download.origin.ref,
    url: plan.download.origin.url,
    commit: plan.download.origin.commit,
    license: plan.audit.meta.license,
    verdict: plan.audit.verdict,
    findings: plan.audit.findings,
    files: Object.keys(plan.download.files),
    skipped: plan.download.skipped,
    existing: plan.existing,
    changes: plan.changes,
    upToDate: Boolean(
      installed?.origin.commit &&
      installed.origin.commit === plan.download.origin.commit
    )
  }
}

/** Instala lo revisado con ese `token` («precaución» solo con `accept`). */
export function installReviewed(
  userId: string,
  token: string,
  accept: boolean
) {
  const saved = plans.get(token)
  if (!saved || saved.userId !== userId || isOld(saved.at)) {
    throw new Error("La revisión venció: vuelve a revisarla.")
  }
  const entry = installHubSkill(dataDir(userId), saved.plan, { accept })
  plans.delete(token)
  return entry.name
}

/** La archiva (nunca se borra) y la saca del candado. */
export function removeInstalled(userId: string, name: string) {
  return removeHubSkill(dataDir(userId), name).name
}

function toRow({ entry, state, modified }: HubStatus): HubSkillRow {
  return {
    name: entry.name,
    ref: entry.origin.ref,
    url: entry.origin.url,
    commit: entry.origin.commit,
    verdict: entry.verdict,
    license: entry.license,
    updatedAt: entry.updatedAt,
    state,
    modified
  }
}

function isOld(at: number) {
  return Date.now() - at > PLAN_TTL_MS
}

function forgetOld() {
  for (const [token, saved] of plans) {
    if (isOld(saved.at)) plans.delete(token)
  }
}
