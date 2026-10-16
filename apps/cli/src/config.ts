import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { detectPlatform } from "@may-o/agent"

/*
 * Dónde guarda `mayo` lo suyo y qué eligió la persona. Nada secreto aquí:
 * las claves y la sesión van al llavero del sistema (secrets.ts).
 *
 *   <home>/config.json   modelo, modo, direcciones de los locales
 *   <home>/AGENTS.md     instrucciones para todo (opcional)
 *   <home>/data/         SQLite del motor, memoria, deshacer, spill
 */

export type PermissionMode = "manual" | "auto" | "plan"

export interface CliConfig {
  /** "proveedor:modelo" (p. ej. "anthropic:claude-sonnet-5-5", "ollama:qwen3"). */
  model?: string
  /** El barato: compactar, repasar, elegir perfil (sin él, el de arriba). */
  auxModel?: string
  subagentModel?: string
  /** @deprecated: usa `fallbackModels`. */
  fallbackModel?: string
  /** Si el modelo falla (caído, sin cupo), estos en orden, solo por ese turno. */
  fallbackModels?: string[]
  /** El que mira imágenes locales (`vision_analyze`; sin él, el de arriba). */
  visionModel?: string
  /** El que crea imágenes (`image_generate`): "openai:gpt-image-1", "google:imagen-4.0-generate-001". */
  imageModel?: string
  mode?: PermissionMode
  /** Los modelos marcados con ctrl+f en /models. */
  favorites?: string[]
  /** Los últimos modelos elegidos (el primero es el actual). */
  recent?: string[]
  /** Colores de la TUI: el id de un tema (/theme) o `auto` (May-O, o claro si la terminal lo es). */
  theme?: string
  /** El lateral de la conversación (/sidebar): cerrado por defecto. */
  sidebar?: boolean
  maxSteps?: number
  smartReview?: boolean
  /** `false`: no formatear tras editar (Prettier, Ruff, gofmt…). */
  format?: boolean
  /** `false`: sin servidores de lenguaje (errores tras editar y la herramienta `lsp`). */
  lsp?: boolean
  /** `false`: sin las herramientas de GitHub (usan tu `gh`). */
  github?: boolean
  /** May-O Server (para entrar con tu cuenta). */
  apiUrl?: string
  /** La web de May-O (donde se autoriza `mayo login`). */
  webUrl?: string
  /** Los `mayo serve` a los que te conectaste (`mayo connect`); el token va al llavero. */
  servers?: { name: string; url: string }[]
  /** Dirección de cada servidor local que no está en la de siempre. */
  local?: Record<string, { baseUrl: string }>
  /** `mayo serve` (lo decide la dueña del equipo). */
  serve?: {
    host?: string
    port?: number
    /** ¿Las personas invitadas pueden usar los modelos locales de este equipo? */
    shareLocalModels?: boolean
    /** Orígenes web que pueden llamar a la API desde un navegador. */
    corsOrigins?: string[]
    /** Hay un proxy propio delante (HTTPS): la IP de quien pide sale de X-Forwarded-For. */
    trustProxy?: boolean
    /**
     * La terminal de las invitadas (D8): `docker` (por defecto, si Docker
     * responde) u `off`. Ver docs/VPS.md.
     */
    sandbox?: {
      backend?: "docker" | "off"
      /** Imagen (por defecto node:22-bookworm-slim). */
      image?: string
      /** `none` (por defecto), `bridge` o una red propia (nunca `host`). */
      network?: string
      cpus?: number
      /** `512m`, `1g`… */
      memory?: string
      pids?: number
      /** Minutos sin comandos antes de borrar el contenedor (15). */
      idleMinutes?: number
      /** El programa (`docker` o `podman`). */
      program?: string
    }
  }
}

export const DEFAULT_API_URL = "https://may-o-server.vercel.app"
export const DEFAULT_WEB_URL = "https://may-o.vercel.app"

/** Un nombre de perfil válido («trabajo», «casa», «cliente-x»). */
export const PROFILE_NAME = /^[a-z0-9][a-z0-9-]{0,31}$/

/** El perfil activo (`--profile` o `MAYO_PROFILE`), o `null` para el principal. */
export function activeProfile(): string | null {
  const name = process.env.MAYO_PROFILE?.trim().toLowerCase()
  return name && PROFILE_NAME.test(name) ? name : null
}

/**
 * La carpeta de `mayo`. Cada perfil tiene la suya dentro de la principal
 * (`profiles/<nombre>`): su config, conversaciones, memoria, skills y
 * AGENTS.md. Las claves del llavero y la cuenta se comparten.
 */
export function mayoHome(): string {
  const profile = activeProfile()
  return profile ? path.join(baseHome(), "profiles", profile) : baseHome()
}

/** La carpeta principal (o `MAYO_HOME`), sin el perfil. */
export function baseHome(): string {
  if (process.env.MAYO_HOME) return process.env.MAYO_HOME
  const home = os.homedir()
  switch (detectPlatform()) {
    case "windows":
      return path.join(
        process.env.APPDATA ?? path.join(home, "AppData", "Roaming"),
        "mayo"
      )
    case "macos":
      return path.join(home, "Library", "Application Support", "mayo")
    default:
      return path.join(
        process.env.XDG_DATA_HOME || path.join(home, ".local", "share"),
        "mayo"
      )
  }
}

export const dataDir = () => path.join(mayoHome(), "data")
const configFile = () => path.join(mayoHome(), "config.json")
export const globalInstructionsFile = () => path.join(mayoHome(), "AGENTS.md")

export function readConfig(): CliConfig {
  try {
    const file = configFile()
    return existsSync(file)
      ? (JSON.parse(readFileSync(file, "utf8")) as CliConfig)
      : {}
  } catch {
    return {}
  }
}

/** Mezcla `changes` con lo guardado (`undefined` borra la clave). */
export function writeConfig(changes: Partial<CliConfig>): CliConfig {
  const next = { ...readConfig(), ...changes }
  for (const key of Object.keys(next) as (keyof CliConfig)[]) {
    if (next[key] === undefined) delete next[key]
  }
  mkdirSync(mayoHome(), { recursive: true })
  writeFileSync(configFile(), `${JSON.stringify(next, null, 2)}\n`)
  return next
}

export function apiUrl(config: CliConfig = readConfig()): string {
  return (process.env.MAYO_API_URL || config.apiUrl || DEFAULT_API_URL).replace(
    /\/+$/,
    ""
  )
}

export function webUrl(config: CliConfig = readConfig()): string {
  return (process.env.MAYO_WEB_URL || config.webUrl || DEFAULT_WEB_URL).replace(
    /\/+$/,
    ""
  )
}

/** `MAYO_SAFE_MODE=1` (`--safe-mode`): sin lo propio, para cuando algo falla. */
export const safeMode = () => process.env.MAYO_SAFE_MODE === "1"
