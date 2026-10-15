import { createInterface } from "node:readline/promises"
import {
  type HubFinding,
  type HubPlan,
  checkHubSkills,
  formatHubRef,
  installHubSkill,
  listHubCandidates,
  parseHubRef,
  prepareHubInstall,
  readHubLock,
  removeHubSkill
} from "@may-o/agent"
import { dataDir } from "./config"

/*
 * `mayo skills …`: el Skills Hub en la terminal. Instala skills del formato
 * de agentskills.io desde GitHub o una URL, revisadas antes (formato,
 * inyecciones, scripts) y con su procedencia (commit + sha256).
 *
 *   mayo skills                       las instaladas del hub y su estado
 *   mayo skills browse <fuente>       qué skills hay en un repo
 *   mayo skills install <fuente>      baja, revisa y pregunta (--yes: acepta «precaución»)
 *   mayo skills update [nombre]       vuelve a bajar de la misma fuente
 *   mayo skills remove <nombre>       la archiva
 */

export const SKILLS_HELP = `mayo skills                       las skills instaladas del hub y si siguen intactas
mayo skills browse <fuente>       qué skills hay en un repo (dueño/repo o URL de GitHub)
mayo skills install <fuente>      baja, revisa e instala (--yes acepta las de «precaución»)
mayo skills update [nombre]       las actualiza desde su misma fuente
mayo skills remove <nombre>       la quita (queda archivada)`

export interface SkillsCommandOptions {
  yes?: boolean
  /** Para pruebas. */
  dataDir?: string
  fetch?: typeof fetch
  confirm?: (question: string) => Promise<boolean>
  out?: (text: string) => void
  err?: (text: string) => void
}

const ICON: Record<HubFinding["level"], string> = {
  info: "·",
  precaución: "!",
  peligrosa: "✗"
}

export async function skillsCommand(
  args: string[],
  options: SkillsCommandOptions = {}
): Promise<number> {
  const out = options.out ?? ((text) => process.stdout.write(`${text}\n`))
  const err = options.err ?? ((text) => process.stderr.write(`${text}\n`))
  const data = options.dataDir ?? dataDir()
  const fetchOptions = {
    fetch: options.fetch,
    githubToken: process.env.GITHUB_TOKEN || process.env.GH_TOKEN || undefined
  }
  const confirm = options.confirm ?? askInTerminal
  const [action = "list", target] = args

  try {
    switch (action) {
      case "list": {
        const all = checkHubSkills(data)
        if (all.length === 0) {
          out(
            "Ninguna skill del hub todavía: mayo skills install dueño/repo/ruta"
          )
          return 0
        }
        for (const { entry, state, modified } of all) {
          const commit = entry.origin.commit
            ? `@${entry.origin.commit.slice(0, 7)}`
            : ""
          const flag =
            state === "ok"
              ? ""
              : state === "falta"
                ? "  (falta la carpeta)"
                : `  (modificada: ${modified.join(", ")})`
          out(
            `${entry.name.padEnd(28)} ${entry.verdict.padEnd(11)} ${entry.origin.ref}${commit}${flag}`
          )
        }
        return 0
      }
      case "browse": {
        if (!target) return fail(err, "mayo skills browse dueño/repo")
        const ref = parseHubRef(target)
        const found = await listHubCandidates(ref, fetchOptions)
        if (found.length === 0) {
          return fail(
            err,
            `No hay skills (carpetas con SKILL.md) en ${formatHubRef(ref)}.`
          )
        }
        const base =
          ref.kind === "github" ? `${ref.owner}/${ref.repo}` : ref.url
        for (const candidate of found) {
          out(
            ref.kind === "github"
              ? `${candidate.name.padEnd(28)} ${[base, candidate.path].filter(Boolean).join("/")}`
              : candidate.name
          )
        }
        return 0
      }
      case "install": {
        if (!target) return fail(err, "mayo skills install dueño/repo/ruta")
        const plan = await prepareHubInstall(data, target, fetchOptions)
        return finish(plan)
      }
      case "update": {
        const lock = readHubLock(data)
        const names = target ? [target] : Object.keys(lock)
        if (names.length === 0) {
          out("No hay skills del hub.")
          return 0
        }
        let code = 0
        for (const name of names) {
          const entry = lock[name]
          if (!entry) {
            code = fail(err, `«${name}» no se instaló desde el hub.`)
            continue
          }
          const plan = await prepareHubInstall(
            data,
            entry.origin.ref,
            fetchOptions
          )
          if (
            plan.download.origin.commit &&
            plan.download.origin.commit === entry.origin.commit
          ) {
            out(`${name}: al día.`)
            continue
          }
          const changes = plan.changes
          if (
            changes &&
            !changes.added.length &&
            !changes.changed.length &&
            !changes.removed.length
          ) {
            out(`${name}: al día.`)
            continue
          }
          code = Math.max(code, await finish(plan))
        }
        return code
      }
      case "remove": {
        if (!target) return fail(err, "mayo skills remove <nombre>")
        const removed = removeHubSkill(data, target)
        out(
          `«${removed.name}» quitada.${removed.archived ? ` Quedó en ${removed.archived}` : ""}`
        )
        return 0
      }
      case "help":
        out(SKILLS_HELP)
        return 0
      default:
        return fail(err, SKILLS_HELP)
    }
  } catch (error) {
    return fail(err, error instanceof Error ? error.message : String(error))
  }

  /** Muestra la revisión, pregunta si hace falta e instala. */
  async function finish(plan: HubPlan): Promise<number> {
    const { download, audit } = plan
    out(
      `${plan.name} — ${download.origin.ref}${download.origin.commit ? ` @${download.origin.commit.slice(0, 7)}` : ""}`
    )
    if (audit.meta.description) out(`  ${audit.meta.description}`)
    out(
      `  ${Object.keys(download.files).length} archivos${audit.meta.license ? ` · licencia: ${audit.meta.license}` : ""}`
    )
    if (plan.changes) {
      const { added, changed, removed } = plan.changes
      for (const file of added) out(`  + ${file}`)
      for (const file of changed) out(`  ~ ${file}`)
      for (const file of removed) out(`  - ${file}`)
    }
    for (const skipped of download.skipped) {
      out(`  · no se bajó ${skipped.path} (${skipped.reason})`)
    }
    out(`Revisión: ${audit.verdict}`)
    for (const finding of audit.findings) {
      out(`  ${ICON[finding.level]} ${finding.file}: ${finding.message}`)
    }
    if (plan.existing === "official") {
      out(
        `  · Reemplaza a la skill oficial «${plan.name}» mientras esté instalada.`
      )
    }
    if (audit.verdict === "peligrosa") {
      return fail(err, "No la instalo: la revisión la marcó como peligrosa.")
    }
    let accept = false
    if (audit.verdict === "precaución") {
      accept =
        options.yes || (await confirm("¿La instalo de todos modos? [s/N] "))
      if (!accept) {
        return fail(
          err,
          "No instalada. Revisa los avisos (o usa --yes si ya la revisaste)."
        )
      }
    }
    const entry = installHubSkill(data, plan, { accept })
    out(
      `${plan.existing === "hub" ? "Actualizada" : "Instalada"}: «${entry.name}». El agente la ve desde la próxima conversación.`
    )
    return 0
  }
}

function fail(err: (text: string) => void, text: string) {
  err(text)
  return 1
}

async function askInTerminal(question: string) {
  if (!process.stdin.isTTY) return false
  const rl = createInterface({ input: process.stdin, output: process.stdout })
  try {
    return /^(s|si|sí|y|yes)$/i.test((await rl.question(question)).trim())
  } finally {
    rl.close()
  }
}
