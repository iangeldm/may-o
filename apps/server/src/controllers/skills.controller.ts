import type { Request, Response } from "express"
import { ENV } from "@/config/env"
import { logger } from "@/libs/logger"
import { type HubAudit, auditHubSkill } from "@/libs/skills/hub/audit"
import {
  type HubInfo,
  type HubReview,
  diffFiles,
  digestFiles,
  hashFiles,
  originRef,
  pinRef,
  slug,
  toCloudSkill
} from "@/libs/skills/hub/cloud"
import {
  type HubDownload,
  HubError,
  type HubRef,
  downloadHubSkill,
  formatHubRef,
  listHubCandidates,
  parseHubRef
} from "@/libs/skills/hub/source"
import { SkillModel } from "@/models/skill.model"
import type { RequestAuth } from "@/types/auth"
import { loadChatSkills } from "@/utils/chat-context"
import { getAuth } from "@/utils/http"

// Un id de skill (uuid); lo demás se ignora.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
// Lo que acepta la columna `command`.
const COMMAND = /^[a-z0-9-]{2,24}$/

/** /api/skills: las skills de quien llama. */
export class SkillsController {
  /** GET /api/skills — sin sus instrucciones (las lee el servidor al responder). */
  static async list(req: Request, res: Response) {
    res.json(await SkillModel.list(getAuth(req)))
  }

  /** GET /api/skills/commands — los comandos "/" de las activas. */
  static async commands(req: Request, res: Response) {
    res.json(await SkillModel.listCommands(getAuth(req)))
  }

  /**
   * GET /api/skills/chat?skillId= — las que puede usar una respuesta, con sus
   * instrucciones (`{ available, forced }`), para Work en el escritorio.
   */
  static async chat(req: Request, res: Response) {
    const skillId = String(req.query.skillId ?? "")
    res.json(
      await loadChatSkills(
        getAuth(req),
        null,
        UUID.test(skillId) ? skillId : null
      )
    )
  }

  /** GET /api/skills/hub — las instaladas desde el Skills Hub. */
  static async hubList(req: Request, res: Response) {
    const rows = await SkillModel.listHub(getAuth(req))
    res.json(
      rows.map(({ id, name, hub }) => ({
        id,
        name,
        ref: hub.ref,
        url: hub.url,
        commit: hub.commit,
        verdict: hub.verdict,
        license: hub.license,
        updatedAt: hub.updatedAt
      }))
    )
  }

  /** POST /api/skills/hub/browse — `{ source }` → las skills que hay ahí. */
  static async hubBrowse(req: Request, res: Response) {
    try {
      const ref = parseHubRef(req.body.source)
      const found = await listHubCandidates(ref, fetchOptions())
      const base = ref.kind === "github" ? `${ref.owner}/${ref.repo}` : ""
      res.json({
        found: found.map((candidate) => ({
          name: candidate.name,
          source:
            ref.kind === "github"
              ? [base, candidate.path].filter(Boolean).join("/") +
                (ref.ref ? `@${ref.ref}` : "")
              : formatHubRef(ref)
        }))
      })
    } catch (error) {
      res.json({ error: hubMessage(error, "No pude leer esa fuente.") })
    }
  }

  /**
   * POST /api/skills/hub/review — `{ source }`: baja y revisa sin instalar.
   * Para actualizar una instalada, `source` es su `ref`.
   */
  static async hubReview(req: Request, res: Response) {
    const auth = getAuth(req)
    const source: string = req.body.source
    try {
      const asked = parseHubRef(source)
      const prepared = await prepare(asked)
      const { name, download, audit, digest } = prepared
      const existing = await SkillModel.findByName(auth, name)
      const installed = existing.find((skill) => skill.hub)?.hub ?? null
      const review: HubReview = {
        name,
        description: audit.meta.description,
        source,
        ref: originRef(download, asked),
        url: download.origin.url,
        commit: download.origin.commit,
        digest,
        license: audit.meta.license,
        verdict: audit.verdict,
        findings: audit.findings,
        files: Object.keys(download.files),
        skipped: download.skipped,
        existing: installed ? "hub" : existing.length ? "propia" : null,
        ...(installed && {
          changes: diffFiles(installed.files, download.files)
        }),
        upToDate: installed?.digest === digest
      }
      res.json({ review })
    } catch (error) {
      res.json({ error: hubMessage(error, "No pude revisarla.") })
    }
  }

  /**
   * POST /api/skills/hub/install — `{ source, commit, digest, accept }`:
   * vuelve a bajar el commit revisado y lo instala si no cambió. Una
   * «peligrosa» nunca; una con «precaución» solo con `accept`.
   */
  static async hubInstall(req: Request, res: Response) {
    const auth = getAuth(req)
    const { source, commit, digest, accept } = req.body as {
      source: string
      commit?: string
      digest: string
      accept: boolean
    }
    try {
      const asked = parseHubRef(source)
      const prepared = await prepare(pinRef(asked, commit))
      const { name, download, audit } = prepared
      if (prepared.digest !== digest) {
        return res.json({
          error: "La skill cambió desde que la revisaste: vuelve a revisarla."
        })
      }
      if (audit.verdict === "peligrosa") {
        return res.json({
          error: `No instalo «${name}»: la revisión la marcó como peligrosa.`
        })
      }
      if (audit.verdict === "precaución" && !accept) {
        return res.json({
          error: `«${name}» necesita tu confirmación (revisión: precaución).`
        })
      }

      const existing = await SkillModel.findByName(auth, name)
      const previous = existing.find((skill) => skill.hub)
      if (!previous && existing.length > 0) {
        return res.json({
          error: `Ya tienes una skill «${name}» que no vino de aquí. Quítala o renómbrala primero.`
        })
      }

      const command = previous
        ? previous.command
        : await freeCommand(auth, name)
      const now = new Date().toISOString()
      const hub: HubInfo = {
        ref: originRef(download, asked),
        url: download.origin.url,
        ...(download.origin.commit && { commit: download.origin.commit }),
        ...(audit.meta.license && { license: audit.meta.license }),
        verdict: audit.verdict,
        ...(audit.verdict === "precaución" && { accepted: true }),
        installedAt: previous?.hub?.installedAt ?? now,
        updatedAt: now,
        digest: prepared.digest,
        files: hashFiles(download.files)
      }
      const saved = await SkillModel.saveHub(auth, {
        id: previous?.id ?? null,
        ...toCloudSkill(name, download, audit),
        command,
        hub
      })
      if (!saved)
        return res.json({ error: "No pude guardarla. Intenta otra vez." })

      res.json({
        message: previous
          ? `«${name}» quedó actualizada.`
          : command
            ? `«${name}» quedó instalada. Úsala con /${command} o deja que la IA la elija.`
            : `«${name}» quedó instalada. La IA la usa cuando sirva.`
      })
    } catch (error) {
      res.json({ error: hubMessage(error, "No pude instalarla.") })
    }
  }

  /** DELETE /api/skills/hub/:id — la borra de la cuenta. */
  static async hubRemove(req: Request, res: Response) {
    const removed = await SkillModel.deleteHub(
      getAuth(req),
      req.params.id as string
    )
    res.json(removed ? {} : { error: "No pude quitarla." })
  }
}

interface Prepared {
  name: string
  download: HubDownload
  audit: HubAudit
  digest: string
}

/** Baja, revisa y comprueba que quepa en la cuenta (sin guardar nada). */
async function prepare(ref: HubRef): Promise<Prepared> {
  const download = await downloadHubSkill(ref, fetchOptions())
  const audit = auditHubSkill(download.name, download.files)
  const name = slug(audit.meta.name) || slug(download.name)
  if (!name) throw new HubError("La skill no tiene un nombre válido.")
  // Si es muy grande para guardarla, mejor saberlo al revisar.
  toCloudSkill(name, download, audit)
  return { name, download, audit, digest: digestFiles(download.files) }
}

/** El nombre como "/comando" si sirve y nadie lo usa; si no, sin comando. */
async function freeCommand(auth: RequestAuth, name: string) {
  if (!COMMAND.test(name)) return null
  const used = await SkillModel.usedCommands(auth)
  return used.has(name) ? null : name
}

function fetchOptions() {
  return ENV.GITHUB_TOKEN ? { githubToken: ENV.GITHUB_TOKEN } : {}
}

/** Los errores del hub ya están en español para la persona; los demás no. */
function hubMessage(error: unknown, fallback: string) {
  if (error instanceof HubError) return error.message
  logger.warn({ err: error }, "Skills Hub")
  return fallback
}
