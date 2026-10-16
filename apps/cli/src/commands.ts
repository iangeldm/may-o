/*
 * Los /comandos de la TUI, en un solo registro: de aquí salen el
 * autocompletado de «/», la paleta (ctrl+p) y /help.
 *
 *   - Los de la terminal (/new, /models, /providers…) los resuelve la TUI.
 *   - Los del motor (/init, /compact, /code…) van como mensaje: `runTurn` los
 *     entiende. También los propios (`.mayo/commands/`) y las skills.
 *
 * `busy` dice qué pasa si escribes el comando mientras el agente trabaja:
 * `run` lo hace igual (cambiar el modelo, abrir un diálogo) y `block` espera
 * a que termine (lo que cambia la conversación). Nunca se manda al agente.
 */
import {
  listCustomAgents,
  listCustomCommands,
  listLocalSkills
} from "@may-o/agent"
import { safeMode } from "./config"
import { fuzzyFilter } from "./fuzzy"

export type CommandCategory =
  | "Conversación"
  | "Modelo"
  | "Conexiones"
  | "Agente"
  | "Servidor"
  | "Ayuda"
  | "Tus comandos"
  | "Skills"

export interface CommandInfo {
  name: string
  aliases?: string[]
  args?: string
  description: string
  category: CommandCategory
  busy: "run" | "block"
  /** Lo resuelve el motor: se manda como mensaje. */
  engine?: boolean
  /** El atajo que lo abre, para mostrarlo. */
  keys?: string
}

export const COMMANDS: CommandInfo[] = [
  {
    name: "clear",
    description:
      "Limpiar el contexto: la pantalla y lo que recuerda empiezan de cero",
    category: "Conversación",
    busy: "block",
    keys: "ctrl+l"
  },
  {
    name: "new",
    description:
      "Conversación nueva en esta carpeta (la anterior queda en /sessions)",
    category: "Conversación",
    busy: "block",
    keys: "ctrl+n"
  },
  {
    name: "sessions",
    aliases: ["resume"],
    description: "Buscar y abrir otra conversación",
    category: "Conversación",
    busy: "block",
    keys: "ctrl+s"
  },
  {
    name: "undo",
    description: "Deshacer los cambios del último turno",
    category: "Conversación",
    busy: "block"
  },
  {
    name: "compact",
    description: "Resumir la conversación para liberar contexto",
    category: "Conversación",
    busy: "block",
    engine: true
  },
  {
    name: "models",
    aliases: ["model"],
    args: "[proveedor:modelo]",
    description: "Elegir el modelo de una lista",
    category: "Modelo",
    busy: "run",
    keys: "ctrl+t"
  },
  {
    name: "fallback",
    description: "Modelos de respaldo si el tuyo falla",
    category: "Modelo",
    busy: "run"
  },
  {
    name: "mode",
    args: "[manual|auto|plan]",
    description: "Cuánto pregunta antes de cambiar algo",
    category: "Modelo",
    busy: "run",
    keys: "shift+tab"
  },
  {
    name: "code",
    description: "Perfil de programación",
    category: "Modelo",
    busy: "block",
    engine: true
  },
  {
    name: "assistant",
    description: "Perfil de asistente",
    category: "Modelo",
    busy: "block",
    engine: true
  },
  {
    name: "study",
    description: "Perfil de estudio",
    category: "Modelo",
    busy: "block",
    engine: true
  },
  {
    name: "providers",
    aliases: ["connect", "setup"],
    description: "Conectar proveedores, modelos locales y tu cuenta",
    category: "Conexiones",
    busy: "run"
  },
  {
    name: "login",
    description: "Entrar con tu cuenta de May-O en el navegador",
    category: "Conexiones",
    busy: "run"
  },
  {
    name: "logout",
    description: "Salir de tu cuenta de May-O",
    category: "Conexiones",
    busy: "run"
  },
  {
    name: "agents",
    description: "Los agentes a los que puedes encargar algo con @",
    category: "Agente",
    busy: "run"
  },
  {
    name: "skills",
    description: "Las skills que sabe usar (y cómo llamarlas con /)",
    category: "Agente",
    busy: "run"
  },
  {
    name: "init",
    description: "Escribir el AGENTS.md del proyecto",
    category: "Agente",
    busy: "block",
    engine: true
  },
  {
    name: "pr",
    args: "[notas]",
    description: "Subir la rama y abrir un pull request en GitHub",
    category: "Agente",
    busy: "block",
    engine: true
  },
  {
    name: "server",
    description: "Tu servidor mayo serve: estado, personas, canales, registros",
    category: "Servidor",
    busy: "run"
  },
  {
    name: "doctor",
    description: "Revisar la instalación",
    category: "Servidor",
    busy: "run"
  },
  {
    name: "insights",
    args: "[días]",
    description: "Cómo has usado mayo: conversaciones, modelos, tokens",
    category: "Servidor",
    busy: "run"
  },
  {
    name: "theme",
    args: "[nombre]",
    description: "Cambiar los colores (May-O, Tokyo Night, One Dark…)",
    category: "Ayuda",
    busy: "run"
  },
  {
    name: "sidebar",
    args: "[on|off]",
    description: "Mostrar u ocultar el lateral (modelo, tokens, costo, tareas)",
    category: "Ayuda",
    busy: "run",
    keys: "ctrl+b"
  },
  {
    name: "help",
    description: "Todo lo que puedes hacer",
    category: "Ayuda",
    busy: "run",
    keys: "ctrl+p"
  },
  {
    name: "exit",
    aliases: ["quit"],
    description: "Salir",
    category: "Ayuda",
    busy: "run"
  }
]

export interface ParsedCommand {
  command: CommandInfo
  args: string
}

/** `/nombre args` → el comando (por nombre o alias), o `null` si no es uno. */
export function parseCommand(
  text: string,
  extra: CommandInfo[] = []
): ParsedCommand | null {
  const match = /^\/([a-z0-9][a-z0-9-]*)(?:\s+([\s\S]*))?$/i.exec(text.trim())
  if (!match) return null
  const name = (match[1] ?? "").toLowerCase()
  const command = [...COMMANDS, ...extra].find(
    (item) => item.name === name || item.aliases?.includes(name)
  )
  return command ? { command, args: (match[2] ?? "").trim() } : null
}

/**
 * ¿Parece un comando que no existe? (`/foo`, no `/usr/bin` ni una ruta).
 * Devuelve el más parecido para sugerirlo.
 */
export function unknownCommand(
  text: string,
  extra: CommandInfo[] = []
): { name: string; suggestion: string | null } | null {
  const match = /^\/([a-z0-9][a-z0-9-]*)(\s|$)/i.exec(text.trim())
  if (!match || parseCommand(text, extra)) return null
  const name = (match[1] ?? "").toLowerCase()
  // Un error de dedo («/modle»): el nombre a menos de 3 cambios.
  let best: { name: string; distance: number } | null = null
  for (const command of [...COMMANDS, ...extra]) {
    for (const candidate of [command.name, ...(command.aliases ?? [])]) {
      const distance = editDistance(name, candidate)
      if (distance <= 2 && (!best || distance < best.distance))
        best = { name: command.name, distance }
    }
  }
  return { name, suggestion: best?.name ?? null }
}

/** Cuántas letras hay que cambiar, poner o quitar para pasar de `a` a `b`. */
function editDistance(a: string, b: string): number {
  let previous = Array.from({ length: b.length + 1 }, (_, index) => index)
  for (let i = 1; i <= a.length; i++) {
    const current = [i]
    for (let j = 1; j <= b.length; j++) {
      current[j] = Math.min(
        (previous[j] ?? 0) + 1,
        (current[j - 1] ?? 0) + 1,
        (previous[j - 1] ?? 0) + (a[i - 1] === b[j - 1] ? 0 : 1)
      )
    }
    previous = current
  }
  return previous[b.length] ?? 0
}

/** Los comandos propios y las skills de esta carpeta (van al motor). */
export function extraCommands(dataDir: string, folder: string): CommandInfo[] {
  // --safe-mode: sin comandos propios ni skills de la carpeta.
  if (safeMode()) return []
  const custom = listCustomCommands(dataDir, folder).map(
    (command): CommandInfo => ({
      name: command.name,
      args: command.argumentHint,
      description: command.description,
      category: "Tus comandos",
      busy: "block",
      engine: true
    })
  )
  const taken = new Set([
    ...COMMANDS.flatMap((command) => [
      command.name,
      ...(command.aliases ?? [])
    ]),
    ...custom.map((command) => command.name)
  ])
  const skills = listLocalSkills(dataDir, folder)
    .map((skill) => ({
      ...skill,
      slug: skill.name
        .toLowerCase()
        .normalize("NFD")
        .replace(/[̀-ͯ]/g, "")
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "")
    }))
    .filter((skill) => skill.slug && !taken.has(skill.slug))
    .map((skill): CommandInfo => ({
      name: skill.slug,
      args: "[qué necesitas]",
      description: skill.description,
      category: "Skills",
      busy: "block",
      engine: true
    }))
  return [...custom, ...skills]
}

export interface AgentInfo {
  name: string
  description: string
  builtIn: boolean
}

const BUILT_IN_AGENTS: AgentInfo[] = [
  {
    name: "explorar",
    description:
      "Recorre archivos y carpetas y te dice dónde está cada cosa (solo lee)",
    builtIn: true
  },
  {
    name: "investigar",
    description:
      "Busca en la web y en los archivos, y cita las fuentes (solo lee)",
    builtIn: true
  },
  {
    name: "organizar",
    description:
      "Ordena archivos y carpetas: crea, mueve y renombra (no borra)",
    builtIn: true
  }
]

/** Los subagentes que se llaman con `@nombre encargo`. */
export function listAgents(dataDir: string, folder: string): AgentInfo[] {
  return [
    ...BUILT_IN_AGENTS,
    ...listCustomAgents(dataDir, folder).map((agent) => ({
      name: agent.name,
      description: agent.description,
      builtIn: false
    }))
  ]
}

/** Los comandos que calzan con lo escrito tras «/» (el mejor primero). */
export function suggestCommands(
  needle: string,
  extra: CommandInfo[] = [],
  limit = 8
): CommandInfo[] {
  const all = [...COMMANDS, ...extra]
  if (!needle) return all.slice(0, limit)
  return fuzzyFilter(all, needle, (command) => [
    command.name,
    ...(command.aliases ?? []),
    command.description
  ]).slice(0, limit)
}

export function helpText(extra: CommandInfo[] = []): string {
  const all = [...COMMANDS, ...extra]
  const width = Math.max(
    ...all.map((command) => `/${command.name} ${command.args ?? ""}`.length)
  )
  const line = (command: CommandInfo) =>
    `${`/${command.name} ${command.args ?? ""}`.padEnd(width)}  ${command.description}`
  return [
    ...COMMANDS.map(line),
    ...(extra.length ? ["", ...extra.map(line)] : []),
    "",
    "@archivo o @carpeta/  adjunta su contenido · @agente encarga algo a un subagente",
    "!comando              corre un comando en esta carpeta (sin gastar tokens)",
    "Enter envía · alt+Enter o \\ al final: otra línea · ↑/↓ historial",
    "Esc detiene · ctrl+c dos veces sale"
  ].join("\n")
}
