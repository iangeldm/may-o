import { appendFileSync, existsSync, readFileSync } from "node:fs"
import os from "node:os"
import {
  FOREIGN_AGENT_LABELS,
  type ForeignAgent,
  detectForeignAgents,
  foreignInstructions,
  importForeignSessions,
  importMemoryText,
  readForeignSessions
} from "@may-o/agent"
import { dataDir, globalInstructionsFile } from "./config"
import { readStdin } from "./headless"
import { cliStore } from "./session"

/*
 * `mayo import …`: traer lo de otros agentes de este equipo.
 *
 *   mayo import                          qué hay (sesiones e instrucciones)
 *   mayo import claude-code|codex|opencode [--since 30]
 *                                        sus conversaciones (texto) a mayo
 *   mayo import memory <archivo|->       memorias copiadas de ChatGPT o Claude, una por línea
 *   mayo import instructions <agente>    su CLAUDE.md / AGENTS.md global al AGENTS.md de mayo
 */

export const IMPORT_HELP = `mayo import                           qué hay de Claude Code, Codex y OpenCode en este equipo
mayo import claude-code|codex|opencode trae sus conversaciones (--since <días>, --limit <n>)
mayo import memory <archivo|->        memorias copiadas (ChatGPT, Claude), una por línea
mayo import instructions <agente>     su CLAUDE.md o AGENTS.md global al de mayo`

export interface ImportCommandOptions {
  since?: string
  limit?: string
  /** Para pruebas. */
  home?: string
  readStdin?: () => Promise<string>
  out?: (text: string) => void
  err?: (text: string) => void
}

const AGENTS = Object.keys(FOREIGN_AGENT_LABELS) as ForeignAgent[]

export async function importCommand(
  args: string[],
  options: ImportCommandOptions = {}
): Promise<number> {
  const out = options.out ?? ((text) => process.stdout.write(`${text}\n`))
  const err = options.err ?? ((text) => process.stderr.write(`${text}\n`))
  const home = options.home ?? os.homedir()
  const [what, target] = args

  if (!what) {
    for (const item of detectForeignAgents(home)) {
      out(
        `${item.label.padEnd(12)} ${item.sessions ? `${item.sessions} sesiones` : "nada"}`
      )
    }
    const instructions = foreignInstructions(home)
    if (instructions.length) {
      out(
        `\nInstrucciones globales: ${instructions.map((item) => `${item.label} (${item.file})`).join(", ")}`
      )
    }
    out(`\n${IMPORT_HELP}`)
    return 0
  }

  if (isAgent(what)) {
    const days = options.since ? Number(options.since) : 0
    if (options.since && !(days > 0)) {
      err("--since va en días: --since 30")
      return 1
    }
    const limit = options.limit ? Number(options.limit) : 200
    const sessions = readForeignSessions(what, {
      home,
      since: days ? new Date(Date.now() - days * 86_400_000) : undefined,
      limit: limit > 0 ? limit : 200
    })
    if (sessions.length === 0) {
      out(`No encontré sesiones de ${FOREIGN_AGENT_LABELS[what]}.`)
      return 0
    }
    const result = importForeignSessions(cliStore(), sessions)
    out(
      `${FOREIGN_AGENT_LABELS[what]}: ${result.imported} conversaciones nuevas${result.skipped ? `, ${result.skipped} ya estaban` : ""}. Búscalas con /resume o pídele a mayo que las busque.`
    )
    return 0
  }

  if (what === "memory") {
    if (!target) {
      err("mayo import memory <archivo>   (o «-» para leer de la entrada)")
      return 1
    }
    const text =
      target === "-"
        ? await (options.readStdin ?? readStdin)()
        : existsSync(target)
          ? readFileSync(target, "utf8")
          : null
    if (text === null) {
      err(`No encontré «${target}».`)
      return 1
    }
    const result = importMemoryText(dataDir(), text)
    out(
      `Memoria: ${result.added.length} nuevas${result.skipped.length ? `, ${result.skipped.length} saltadas (repetidas, muy cortas o largas, o sospechosas)` : ""}.`
    )
    if (result.full) {
      err(
        "USER.md se llenó: borra o resume entradas viejas para que entren las demás."
      )
    }
    return 0
  }

  if (what === "instructions") {
    const found = foreignInstructions(home).find(
      (item) => item.agent === target
    )
    if (!found) {
      err(
        `No hay instrucciones globales de «${target ?? ""}». Prueba: ${AGENTS.join(", ")}.`
      )
      return 1
    }
    const file = globalInstructionsFile()
    const before = existsSync(file) ? readFileSync(file, "utf8") : ""
    if (before.includes(found.text)) {
      out("Ya estaban en el AGENTS.md de mayo.")
      return 0
    }
    appendFileSync(
      file,
      `${before.trim() ? "\n\n" : ""}<!-- De ${found.label} (${found.file}) -->\n${found.text}\n`
    )
    out(`Listo: las instrucciones de ${found.label} están en ${file}.`)
    return 0
  }

  err(`No entiendo «${what}».\n\n${IMPORT_HELP}`)
  return 1
}

function isAgent(value: string): value is ForeignAgent {
  return (AGENTS as string[]).includes(value)
}
