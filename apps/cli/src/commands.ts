/*
 * Los /comandos de la TUI. Unos los resuelve la terminal (/new, /model,
 * /undo…); otros van al motor como mensaje (/init, /compact, /code, /study,
 * /assistant: los entiende `runTurn`). Los propios de `.mayo/commands/` (y
 * de <home>/data/commands/) también van al motor: `runTurn` los expande.
 */
import { listCustomCommands } from "@may-o/agent"

export interface CommandInfo {
  name: string
  args?: string
  description: string
  /** Lo resuelve el motor: se manda como mensaje. */
  engine?: boolean
}

export const COMMANDS: CommandInfo[] = [
  { name: "help", description: "Lo que puedes hacer" },
  { name: "new", description: "Conversación nueva en esta carpeta" },
  { name: "sessions", description: "Las conversaciones de esta carpeta" },
  {
    name: "resume",
    args: "<n>",
    description: "Seguir una conversación (de /sessions)"
  },
  {
    name: "model",
    args: "[proveedor:modelo]",
    description: "Ver o cambiar el modelo"
  },
  {
    name: "mode",
    args: "[manual|auto|plan]",
    description: "Ver o cambiar el modo de permisos"
  },
  { name: "undo", description: "Deshacer los cambios del último turno" },
  {
    name: "init",
    description: "Escribir el AGENTS.md del proyecto",
    engine: true
  },
  {
    name: "pr",
    args: "[notas]",
    description: "Subir la rama y abrir un pull request en GitHub",
    engine: true
  },
  {
    name: "compact",
    description: "Resumir la conversación para liberar contexto",
    engine: true
  },
  { name: "code", description: "Perfil de programación", engine: true },
  { name: "assistant", description: "Perfil de asistente", engine: true },
  { name: "study", description: "Perfil de estudio", engine: true },
  {
    name: "insights",
    args: "[días]",
    description:
      "Cómo has usado mayo: conversaciones, modelos, tokens, herramientas"
  },
  { name: "doctor", description: "Revisar la instalación" },
  { name: "exit", description: "Salir" }
]

export function parseCommand(
  text: string
): { name: string; args: string } | null {
  const match = /^\/([a-z]+)(?:\s+([\s\S]*))?$/i.exec(text.trim())
  if (!match) return null
  const name = match[1].toLowerCase()
  const known = COMMANDS.find((command) => command.name === name)
  if (!known && name !== "quit" && name !== "clear") return null
  return {
    name: name === "quit" ? "exit" : name === "clear" ? "new" : name,
    args: (match[2] ?? "").trim()
  }
}

/** ¿Va al motor como mensaje? */
export function isEngineCommand(name: string) {
  return COMMANDS.some((command) => command.name === name && command.engine)
}

/** Los comandos propios de esta carpeta y de la persona (van al motor). */
export function customCommands(dataDir: string, folder: string): CommandInfo[] {
  return listCustomCommands(dataDir, folder).map((command) => ({
    name: command.name,
    args: command.argumentHint,
    description: command.description,
    engine: true
  }))
}

/** Los comandos que empiezan con lo escrito (Tab). */
export function suggestCommands(
  text: string,
  limit = 6,
  custom: CommandInfo[] = []
): CommandInfo[] {
  const match = /^\/([a-z0-9-]*)$/i.exec(text)
  if (!match) return []
  const needle = match[1].toLowerCase()
  return [...COMMANDS, ...custom]
    .filter((command) => command.name.startsWith(needle))
    .slice(0, limit)
}

export function helpText(custom: CommandInfo[] = []): string {
  const all = [...COMMANDS, ...custom]
  const width = Math.max(
    ...all.map((command) => `/${command.name} ${command.args ?? ""}`.length)
  )
  const line = (command: CommandInfo) =>
    `${`/${command.name} ${command.args ?? ""}`.padEnd(width)}  ${command.description}`
  return [
    ...COMMANDS.map(line),
    ...(custom.length
      ? ["", "Tus comandos (.mayo/commands):", ...custom.map(line)]
      : []),
    "",
    "@archivo     adjunta un archivo (Tab completa)",
    "Esc          detiene la respuesta · Ctrl+C dos veces sale",
    "Mientras trabaja, lo que escribas le llega al agente (encaminar).",
    "Termina una línea con \\ para seguir en la siguiente."
  ].join("\n")
}
