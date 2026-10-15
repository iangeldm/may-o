/*
 * Lo puro del navegador de Mayo (electron/browser/): qué direcciones abre,
 * qué botones piden confirmación, qué guarda de la consola y de los diálogos
 * de cada página (eventos CDP, iguales en Electron y en Chrome) y dónde busca
 * Chrome para conectarse. Sin Electron: se prueba con Vitest.
 */

// Botones que pagan, compran, envían o borran: piden confirmación.
const RISKY =
  /\b(pagar|paga|comprar|compra|checkout|pay|buy|order|pedido|confirmar|confirm|enviar|send|submit|publicar|post|eliminar|borrar|delete|remove|transferir|transfer|suscrib|subscribe)/i
const MAX_CONSOLE = 100
const MAX_LINE = 500

export type ConsoleLevel = "error" | "warning" | "log"

export interface ConsoleEntry {
  level: ConsoleLevel
  text: string
  /** Dónde pasó (archivo:línea), si la página lo dice. */
  source?: string
}

export interface PageDialog {
  type: "alert" | "confirm" | "prompt" | "beforeunload"
  message: string
}

/** ¿El texto del botón o del diálogo suena a pagar, enviar o borrar? */
export function isRisky(label: string): boolean {
  return RISKY.test(label)
}

export function isWebUrl(url: string): boolean {
  return /^https?:\/\//i.test(url) || url === "about:blank"
}

/** "wikipedia.org" → "https://wikipedia.org/"; nada de file:, javascript:… */
export function normalizeUrl(raw: string): string {
  const text = raw.trim()
  if (!text) return ""
  const url = /^[a-z][a-z0-9+.-]*:/i.test(text) ? text : `https://${text}`
  if (!/^https?:\/\//i.test(url)) {
    throw new Error("Solo abro páginas web (http o https).")
  }
  return new URL(url).toString()
}

/** El user agent sin las marcas de Electron y de May-O. */
export function browserUserAgent(agent: string): string {
  return agent
    .replace(/\s(Electron|may-o-desktop|May-O)\/\S+/gi, "")
    .replace(/\s+/g, " ")
}

/**
 * Lo que una página dijo por consola y el diálogo que tiene abierto, a partir
 * de los eventos CDP (`Runtime`, `Log`, `Page`). Los avisos (`alert`) se
 * aceptan solos y quedan en `notices` para contárselos al modelo.
 */
export class PageWatch {
  private entries: ConsoleEntry[] = []
  dialog: PageDialog | null = null
  notices: string[] = []

  /** Devuelve `"accept"` si el diálogo que se abrió hay que aceptarlo ya. */
  onEvent(method: string, params: unknown): "accept" | null {
    const data = (params ?? {}) as Record<string, unknown>
    switch (method) {
      case "Runtime.consoleAPICalled":
        this.push(consoleLevel(String(data.type)), formatArgs(data.args))
        return null
      case "Runtime.exceptionThrown":
        this.push("error", exceptionText(data.exceptionDetails))
        return null
      case "Log.entryAdded": {
        const entry = (data.entry ?? {}) as Record<string, unknown>
        const level = String(entry.level)
        // `verbose` e `info` del navegador son ruido (violaciones, avisos de CSP).
        if (level !== "error" && level !== "warning") return null
        this.push(
          level,
          String(entry.text ?? ""),
          typeof entry.url === "string" ? entry.url : undefined
        )
        return null
      }
      case "Page.javascriptDialogOpening": {
        const dialog: PageDialog = {
          type: dialogType(data.type),
          message: clip(String(data.message ?? ""))
        }
        if (dialog.type === "alert") {
          this.notices.push(`La página mostró un aviso: «${dialog.message}»`)
          return "accept"
        }
        this.dialog = dialog
        return null
      }
      case "Page.javascriptDialogClosed":
        this.dialog = null
        return null
      default:
        return null
    }
  }

  /** Lo último de la consola, de lo más viejo a lo más nuevo. */
  console({
    errorsOnly = false,
    limit = 40
  }: { errorsOnly?: boolean; limit?: number } = {}): ConsoleEntry[] {
    const list = errorsOnly
      ? this.entries.filter((item) => item.level === "error")
      : this.entries
    return list.slice(-limit)
  }

  clearConsole() {
    this.entries = []
  }

  /** Los avisos pendientes, una sola vez. */
  takeNotices(): string[] {
    const notices = this.notices
    this.notices = []
    return notices
  }

  private push(level: ConsoleLevel, text: string, source?: string) {
    if (!text.trim()) return
    this.entries.push({ level, text: clip(text), ...(source && { source }) })
    if (this.entries.length > MAX_CONSOLE) this.entries.shift()
  }
}

/** Un navegador basado en Chromium que puede estar abierto en este equipo. */
export interface ChromiumProfile {
  name: string
  dir: string
}

/**
 * Las carpetas de datos de Chrome, Edge y Brave. Ahí escriben
 * `DevToolsActivePort` cuando la depuración remota está activa
 * (chrome://inspect/#remote-debugging o `--remote-debugging-port`).
 */
export function chromiumProfiles(
  platform: string,
  env: Record<string, string | undefined>,
  home: string
): ChromiumProfile[] {
  if (platform === "win32") {
    const local = env.LOCALAPPDATA ?? `${home}\\AppData\\Local`
    return [
      { name: "Chrome", dir: `${local}\\Google\\Chrome\\User Data` },
      { name: "Edge", dir: `${local}\\Microsoft\\Edge\\User Data` },
      {
        name: "Brave",
        dir: `${local}\\BraveSoftware\\Brave-Browser\\User Data`
      }
    ]
  }
  if (platform === "darwin") {
    const support = `${home}/Library/Application Support`
    return [
      { name: "Chrome", dir: `${support}/Google/Chrome` },
      { name: "Edge", dir: `${support}/Microsoft Edge` },
      { name: "Brave", dir: `${support}/BraveSoftware/Brave-Browser` }
    ]
  }
  const config = env.XDG_CONFIG_HOME ?? `${home}/.config`
  return [
    { name: "Chrome", dir: `${config}/google-chrome` },
    { name: "Chromium", dir: `${config}/chromium` },
    { name: "Edge", dir: `${config}/microsoft-edge` },
    { name: "Brave", dir: `${config}/BraveSoftware/Brave-Browser` }
  ]
}

/** `DevToolsActivePort` = el puerto y la ruta del WebSocket del navegador. */
export function devToolsEndpoint(text: string): string | null {
  const [portLine, pathLine] = text.split(/\r?\n/)
  const port = Number(portLine?.trim())
  const path = pathLine?.trim()
  if (!Number.isInteger(port) || port <= 0 || port > 65_535) return null
  if (!path?.startsWith("/devtools/browser/")) return null
  return `ws://127.0.0.1:${port}${path}`
}

/**
 * Un punto de la captura (en sus píxeles) en la página (píxeles CSS): la
 * captura puede venir achicada o con la escala de la pantalla.
 */
export function toPagePoint(
  point: { x: number; y: number },
  shot: { width: number; height: number },
  viewport: { width: number; height: number }
): { x: number; y: number } {
  if (point.x > shot.width || point.y > shot.height) {
    throw new Error(
      `Ese punto queda fuera de la captura (${shot.width}x${shot.height}).`
    )
  }
  return {
    x: Math.round((point.x * viewport.width) / shot.width),
    y: Math.round((point.y * viewport.height) / shot.height)
  }
}

function consoleLevel(type: string): ConsoleLevel {
  if (type === "error" || type === "assert") return "error"
  if (type === "warning") return "warning"
  return "log"
}

function dialogType(type: unknown): PageDialog["type"] {
  return type === "confirm" || type === "prompt" || type === "beforeunload"
    ? type
    : "alert"
}

/** Los argumentos de `console.log` (RemoteObject de CDP) como texto. */
function formatArgs(args: unknown): string {
  if (!Array.isArray(args)) return ""
  return args
    .map((arg: Record<string, unknown>) => {
      if (arg.value !== undefined) {
        return typeof arg.value === "string"
          ? arg.value
          : JSON.stringify(arg.value)
      }
      return String(arg.unserializableValue ?? arg.description ?? arg.type)
    })
    .join(" ")
}

function exceptionText(details: unknown): string {
  const data = (details ?? {}) as {
    text?: string
    url?: string
    lineNumber?: number
    exception?: { description?: string }
  }
  const first = data.exception?.description?.split("\n")[0] ?? data.text ?? ""
  const where = data.url ? ` (${data.url}:${(data.lineNumber ?? 0) + 1})` : ""
  return `${first}${where}`
}

function clip(text: string) {
  return text.length > MAX_LINE ? `${text.slice(0, MAX_LINE)}…` : text
}
