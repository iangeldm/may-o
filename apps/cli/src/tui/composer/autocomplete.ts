import {
  type AgentInfo,
  type CommandInfo,
  suggestCommands
} from "../../commands"
import { fuzzyFilter } from "../../fuzzy"
import type { Buffer } from "./buffer"

/*
 * Qué sugerir mientras escribes (sin Ink):
 *
 *   /…   comandos de la terminal, del motor, los tuyos y las skills
 *   @…   agentes, @diff/@staged, carpetas (terminan en /) y archivos
 *
 * Cada sugerencia sabe cómo queda el texto si la eliges.
 */

export interface Suggestion {
  key: string
  label: string
  hint: string
  /** Grupo para mostrar a la derecha («Skills», «Agente», «Carpeta»…). */
  tag: string
  apply: (buffer: Buffer) => Buffer
  /** Un comando sin argumentos: Enter lo corre de una. */
  runs?: boolean
}

export interface Sources {
  extra: CommandInfo[]
  agents: AgentInfo[]
  files: () => string[]
  folders: () => string[]
}

const LIMIT = 8

export function suggest(buffer: Buffer, sources: Sources): Suggestion[] {
  const before = buffer.text.slice(0, buffer.cursor)

  // «/» solo al inicio y en una sola palabra.
  const slash = /^\/([a-z0-9-]*)$/i.exec(before)
  if (slash && buffer.cursor === buffer.text.length) {
    return suggestCommands(slash[1] ?? "", sources.extra, LIMIT).map(
      (command) => ({
        key: `/${command.name}`,
        label: `/${command.name}${command.args ? ` ${command.args}` : ""}`,
        hint: command.description,
        tag: command.category,
        runs: !command.args && !command.engine,
        apply: () => {
          const text = `/${command.name}${command.args ? " " : ""}`
          return { text, cursor: text.length }
        }
      })
    )
  }

  const mention = /(?:^|\s)@([^\s@]*)$/.exec(before)
  if (!mention) return []
  const partial = mention[1] ?? ""
  const start = buffer.cursor - partial.length
  const replace =
    (value: string, space = true) =>
    (current: Buffer) => {
      const inserted = `${value}${space ? " " : ""}`
      return {
        text:
          current.text.slice(0, start) +
          inserted +
          current.text.slice(current.cursor),
        cursor: start + inserted.length
      }
    }

  // Los agentes solo al inicio del mensaje (el motor los busca ahí).
  const atStart = before.trimStart().startsWith("@") && start <= 1
  const agents = atStart
    ? fuzzyFilter(sources.agents, partial, (agent) => [agent.name]).map(
        (agent): Suggestion => ({
          key: `agent:${agent.name}`,
          label: `@${agent.name}`,
          hint: agent.description,
          tag: agent.builtIn ? "Agente" : "Tu agente",
          apply: replace(agent.name)
        })
      )
    : []

  const git = fuzzyFilter(["diff", "staged"], partial, (item) => [item]).map(
    (item): Suggestion => ({
      key: `git:${item}`,
      label: `@${item}`,
      hint:
        item === "diff"
          ? "Lo que cambiaste y no has preparado (git diff)"
          : "Lo preparado para el commit (git diff --staged)",
      tag: "Git",
      apply: replace(item)
    })
  )

  const paths = [
    ...sources.folders().map((folder) => ({ path: folder, folder: true })),
    ...sources.files().map((file) => ({ path: file, folder: false }))
  ]
  const found = fuzzyFilter(paths, partial, (item) => [
    item.path.split("/").filter(Boolean).pop() ?? item.path,
    item.path
  ])
    .slice(0, LIMIT)
    .map((item): Suggestion => ({
      key: `path:${item.path}`,
      label: `@${item.path}`,
      hint: "",
      tag: item.folder ? "Carpeta" : "Archivo",
      // Una carpeta deja seguir escribiendo dentro de ella.
      apply: replace(item.path, !item.folder)
    }))

  return [...agents, ...(partial ? git : []), ...found].slice(0, LIMIT)
}
