import {
  Notification,
  app,
  clipboard,
  desktopCapturer,
  powerMonitor,
  screen,
  shell
} from "electron"
import { execFile } from "node:child_process"
import {
  existsSync,
  promises as fs,
  mkdirSync,
  statSync,
  writeFileSync
} from "node:fs"
import os from "node:os"
import path from "node:path"
import {
  DESKTOP_TOOLS,
  type DesktopToolName,
  SETTINGS_PAGES,
  isDesktopToolName
} from "../src/features/assistant/libs/desktop-tools"
import {
  type Command,
  MAC_WINDOWS_SCRIPT,
  type MediaAction,
  type PowerAction,
  type UnixPlatform,
  type UnixWindow,
  brightnessCommand,
  closeCommand,
  emptyTrashCommand,
  focusCommand,
  keysCommand,
  lockCommand,
  mediaCommand,
  missingProgram,
  osascript,
  parseDesktopEntry,
  parseMacWindows,
  parsePmsetBattery,
  parseWmctrl,
  pasteCommand,
  powerCommand,
  settingsTarget,
  showDesktopCommand,
  volumeCommand
} from "../src/features/assistant/libs/pc-commands"
import { toSendKeys } from "../src/features/assistant/libs/send-keys"
import type { DesktopActionResult } from "../src/features/desktop/types"
import { createBrowser } from "./browser"

/*
 * Las acciones del computador que puede pedir el asistente de voz. Lista
 * blanca: solo los nombres de desktop-tools.ts, con su entrada validada otra
 * vez aquí (la página no es de fiar). Nada ejecuta comandos que vengan del
 * modelo: cada acción arma su propio comando fijo. Windows con PowerShell;
 * macOS y Linux con los comandos de libs/pc-commands.ts.
 */

// macOS o Linux (`null` en Windows).
const UNIX: UnixPlatform | null =
  process.platform === "darwin" || process.platform === "linux"
    ? process.platform
    : null

// Lo que abrir un archivo no puede ejecutar (los programas se abren con pc_open_app).
const BLOCKED_EXTENSIONS = new Set([
  ".exe",
  ".bat",
  ".cmd",
  ".com",
  ".ps1",
  ".psm1",
  ".vbs",
  ".vbe",
  ".js",
  ".jse",
  ".wsf",
  ".wsh",
  ".msi",
  ".msp",
  ".scr",
  ".pif",
  ".reg",
  ".hta",
  ".cpl",
  ".jar",
  ".lnk",
  ".url",
  ".appref-ms",
  ".application",
  ".gadget",
  ".inf",
  ".dll",
  ".sys",
  // macOS y Linux
  ".app",
  ".command",
  ".sh",
  ".desktop",
  ".appimage",
  ".run",
  ".pkg",
  ".tool"
])
const MAX_RESULTS = 20
const SEARCH_DEPTH = 5
const SEARCH_BUDGET_MS = 4000
// Teclas multimedia de Windows (VK) para SendKeys: [char]<código>.
const MEDIA_KEYS: Record<string, number> = {
  mute: 173,
  volume_down: 174,
  volume_up: 175,
  next: 176,
  previous: 177,
  play_pause: 179
}

interface Reminder {
  id: string
  at: number
  text: string
  timer: ReturnType<typeof setTimeout>
}

export interface DesktopActions {
  run: (name: unknown, input: unknown) => Promise<DesktopActionResult>
  /** Los nombres de las apps del menú Inicio (vocabulario de whisper). */
  appNames: () => Promise<string[]>
  /** El navegador de Mayo para que la persona inicie sesión a mano. */
  openBrowser: (
    url: unknown
  ) => Promise<{ ok: true; url: string } | { ok: false; error: string }>
}

interface ActionsOptions {
  /** Dice algo en voz alta con el asistente (temporizadores y recordatorios). */
  say: (text: string) => void
}

// La captura que ve el modelo: achicada, y solo las últimas.
const LOOK_MAX_WIDTH = 1600
const LOOK_KEEP = 4

export function createActions({ say }: ActionsOptions): DesktopActions {
  const reminders = new Map<string, Reminder>()
  const browser = createBrowser()
  let appIndex: { name: string; file: string }[] | null = null

  function schedule(at: number, text: string) {
    const id = `${at}-${reminders.size}`
    const timer = setTimeout(
      () => {
        reminders.delete(id)
        new Notification({ title: "May-O", body: text }).show()
        say(text)
      },
      Math.max(0, at - Date.now())
    )
    reminders.set(id, { id, at, text, timer })
    return id
  }

  async function apps() {
    appIndex ??=
      UNIX === "darwin"
        ? await indexMacApps()
        : UNIX === "linux"
          ? await indexLinuxApps()
          : await indexStartMenu()
    return appIndex
  }

  const handlers: {
    [Name in DesktopToolName]: (input: never) => Promise<unknown>
  } = {
    async pc_open_app({ name }: { name: string }) {
      const match = bestMatch(await apps(), name)
      if (!match)
        throw new Error(
          `No encontré «${name}» entre las aplicaciones instaladas.`
        )
      if (UNIX === "linux") {
        // Un .desktop se lanza con gtk-launch (abrirlo con xdg-open lo editaría).
        await runCommand({
          file: "gtk-launch",
          args: [path.basename(match.file, ".desktop")]
        })
        return { opened: match.name }
      }
      const error = await shell.openPath(match.file)
      if (error) throw new Error(error)
      return { opened: match.name }
    },
    async pc_find_apps({ query }: { query: string }) {
      const needle = normalize(query)
      return (await apps())
        .filter((item) => normalize(item.name).includes(needle))
        .slice(0, 30)
        .map((item) => item.name)
    },
    async pc_open_url({ url }: { url: string }) {
      const parsed = new URL(url)
      if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
        throw new Error("Solo abro páginas web (http o https).")
      }
      await shell.openExternal(parsed.toString())
      return { opened: parsed.host }
    },
    async pc_open_path({ path: target }: { path: string }) {
      const file = resolveUserPath(target)
      // Rutas de red (\servidor\…): abrirlas filtra credenciales de Windows.
      if (file.startsWith("\\\\")) throw new Error("No abro rutas de red.")
      if (!existsSync(file))
        throw new Error("No encontré esa carpeta o archivo.")
      if (
        !statSync(file).isDirectory() &&
        BLOCKED_EXTENSIONS.has(path.extname(file).toLowerCase())
      ) {
        throw new Error(
          "Por seguridad no abro programas ni scripts desde aquí."
        )
      }
      const error = await shell.openPath(file)
      if (error) throw new Error(error)
      return { opened: path.basename(file) || file }
    },
    async pc_search_files({
      query,
      extension
    }: {
      query: string
      extension?: string
    }) {
      return searchFiles(query, extension)
    },
    async pc_media({ action, times = 1 }: { action: string; times?: number }) {
      const steps = action.startsWith("volume") ? times : 1
      if (UNIX) {
        await runCommand(mediaCommand(UNIX, action as MediaAction, steps))
      } else {
        await sendKey(MEDIA_KEYS[action], steps)
      }
      return { done: action, times: steps }
    },
    async pc_set_volume({ level }: { level: number }) {
      if (UNIX) {
        await runCommand(volumeCommand(UNIX, level))
        return { level }
      }
      // Sin API nativa: baja a cero y sube en pasos de 2%.
      await sendKey(MEDIA_KEYS.volume_down, 50)
      await sendKey(MEDIA_KEYS.volume_up, Math.round(level / 2))
      return { level }
    },
    async pc_system_info() {
      return systemInfo()
    },
    async pc_clipboard_read() {
      const text = await clipboard.readText()
      return { text: text.slice(0, 4000), truncated: text.length > 4000 }
    },
    async pc_clipboard_write({ text }: { text: string }) {
      await clipboard.writeText(text)
      return { copied: text.length }
    },
    async pc_screenshot() {
      const display = screen.getPrimaryDisplay()
      const { width, height } = display.size
      const [source] = await desktopCapturer.getSources({
        types: ["screen"],
        thumbnailSize: {
          width: Math.round(width * display.scaleFactor),
          height: Math.round(height * display.scaleFactor)
        }
      })
      if (!source) throw new Error("No pude capturar la pantalla.")
      const dir = path.join(app.getPath("pictures"), "May-O")
      mkdirSync(dir, { recursive: true })
      const file = path.join(
        dir,
        `captura-${new Date().toISOString().replace(/[:.]/g, "-")}.png`
      )
      writeFileSync(file, source.thumbnail.toPNG())
      return { saved: path.basename(file), folder: dir }
    },
    async pc_look() {
      const display = screen.getPrimaryDisplay()
      const scale = Math.min(
        1,
        LOOK_MAX_WIDTH / (display.size.width * display.scaleFactor)
      )
      const [source] = await desktopCapturer.getSources({
        types: ["screen"],
        thumbnailSize: {
          width: Math.round(display.size.width * display.scaleFactor * scale),
          height: Math.round(display.size.height * display.scaleFactor * scale)
        }
      })
      if (!source) throw new Error("No pude ver la pantalla.")
      // Para el modelo, no para la persona: <userData>/screens (el servidor la lee).
      const dir = path.join(app.getPath("userData"), "screens")
      mkdirSync(dir, { recursive: true })
      const name = `screen-${Date.now().toString(36)}.jpg`
      writeFileSync(path.join(dir, name), source.thumbnail.toJPEG(80))
      const old = (await fs.readdir(dir))
        .filter((file) => file.startsWith("screen-"))
        .sort()
        .slice(0, -LOOK_KEEP)
      for (const file of old) await fs.rm(path.join(dir, file), { force: true })
      const size = source.thumbnail.getSize()
      return { screenshot: name, size: `${size.width}x${size.height}` }
    },
    async pc_timer({ seconds, label }: { seconds: number; label?: string }) {
      const text = label
        ? `Terminó el temporizador: ${label}.`
        : "Terminó el temporizador."
      schedule(Date.now() + seconds * 1000, text)
      return {
        endsAt: new Date(Date.now() + seconds * 1000).toLocaleTimeString(
          "es-CO"
        )
      }
    },
    async pc_reminder({ at, text }: { at: string; text: string }) {
      const when = new Date(at).getTime()
      if (Number.isNaN(when))
        throw new Error("No entendí la fecha del recordatorio.")
      if (when < Date.now() - 60_000) throw new Error("Esa hora ya pasó.")
      if (when - Date.now() > 7 * 24 * 3600 * 1000) {
        throw new Error("Por ahora recuerdo cosas de los próximos 7 días.")
      }
      schedule(when, `Recordatorio: ${text}`)
      return { at: new Date(when).toLocaleString("es-CO") }
    },
    async pc_list_reminders() {
      return [...reminders.values()]
        .sort((a, b) => a.at - b.at)
        .map((item) => ({
          at: new Date(item.at).toLocaleString("es-CO"),
          text: item.text
        }))
    },
    async pc_lock() {
      if (UNIX) await runCommand(lockCommand(UNIX))
      else await run("rundll32.exe", ["user32.dll,LockWorkStation"])
      return { locked: true }
    },
    async pc_known_folders() {
      return Object.fromEntries(
        (
          [
            ["Escritorio", "desktop"],
            ["Documentos", "documents"],
            ["Descargas", "downloads"],
            ["Imágenes", "pictures"],
            ["Música", "music"],
            ["Videos", "videos"]
          ] as const
        ).map(([name, key]) => [name, app.getPath(key)])
      )
    },
    async pc_windows() {
      return UNIX ? listUnixWindows(UNIX) : listWindows()
    },
    async pc_focus_window({ name }: { name: string }) {
      if (UNIX) {
        const window = await findUnixWindow(UNIX, name)
        await runCommand(focusCommand(UNIX, window))
        return { focused: window.title || window.app }
      }
      const window = await findWindow(name)
      await powershell(
        `$w = New-Object -ComObject WScript.Shell; if (-not $w.AppActivate(${window.id})) { exit 3 }`
      ).catch(() => {
        throw new Error(`No pude traer al frente «${window.title}».`)
      })
      return { focused: window.title || window.app }
    },
    async pc_close_window({ name }: { name: string }) {
      if (UNIX) {
        const window = await findUnixWindow(UNIX, name)
        await runCommand(closeCommand(UNIX, window))
        return { closed: window.title || window.app }
      }
      const window = await findWindow(name)
      await powershell(
        `$p = Get-Process -Id ${window.id} -ErrorAction Stop; if (-not $p.CloseMainWindow()) { exit 3 }`
      ).catch(() => {
        throw new Error(`No pude cerrar «${window.title}».`)
      })
      return { closed: window.title || window.app }
    },
    async pc_show_desktop() {
      if (UNIX) {
        await runCommand(showDesktopCommand(UNIX))
        return { done: true }
      }
      await powershell(
        "(New-Object -ComObject Shell.Application).ToggleDesktop()"
      )
      return { done: true }
    },
    async pc_type_text({ text }: { text: string }) {
      /*
       * Se pega (Ctrl+V) en vez de teclear: con teclados en español ~ ^ ´ son
       * teclas muertas y SendKeys las combina («~ok» → «õk»); pegar respeta
       * acentos y emojis. El portapapeles de la persona vuelve a quedar igual.
       */
      const previous = await clipboard.readText()
      await clipboard.writeText(UNIX ? text : text.replace(/\r?\n/g, "\r\n"))
      try {
        if (UNIX) {
          await runCommand(pasteCommand(UNIX))
          // Que la app alcance a leer el portapapeles antes de devolverlo.
          await new Promise((resolve) => setTimeout(resolve, 250))
        } else {
          await powershell(
            "(New-Object -ComObject WScript.Shell).SendKeys('^v'); Start-Sleep -Milliseconds 250"
          )
        }
      } finally {
        await clipboard.writeText(previous)
      }
      return { typed: text.length }
    },
    async pc_press_keys({ keys, times = 1 }: { keys: string; times?: number }) {
      if (UNIX) {
        await runCommand(keysCommand(UNIX, keys, times))
        return { pressed: keys, times }
      }
      const combo = toSendKeys(keys)
      await powershell(
        `$w = New-Object -ComObject WScript.Shell; for ($i = 0; $i -lt ${times}; $i++) { $w.SendKeys(${psString(combo)}); Start-Sleep -Milliseconds 60 }`
      )
      return { pressed: keys, times }
    },
    async pc_brightness({ level }: { level: number }) {
      if (UNIX) {
        const command = brightnessCommand(UNIX, level)
        if (!command) {
          throw new Error(
            "En macOS no puedo cambiar el brillo: usa las teclas de brillo."
          )
        }
        await runCommand(command)
        return { level }
      }
      await powershell(
        `$m = Get-CimInstance -Namespace root/WMI -ClassName WmiMonitorBrightnessMethods -ErrorAction Stop; Invoke-CimMethod -InputObject $m -MethodName WmiSetBrightness -Arguments @{ Timeout = 1; Brightness = ${level} } | Out-Null`
      ).catch(() => {
        throw new Error(
          "No pude cambiar el brillo: solo funciona en la pantalla de un portátil."
        )
      })
      return { level }
    },
    async pc_open_settings({ page }: { page: keyof typeof SETTINGS_PAGES }) {
      if (UNIX) {
        const target = settingsTarget(UNIX, page)
        if ("url" in target) await shell.openExternal(target.url)
        else await runCommand(target.command)
        return { opened: page }
      }
      await shell.openExternal(`ms-settings:${SETTINGS_PAGES[page]}`)
      return { opened: page }
    },
    async pc_power({ action }: { action: string }) {
      if (UNIX) {
        await runCommand(powerCommand(UNIX, action as PowerAction))
        return { done: action }
      }
      if (action === "sleep") {
        await run("rundll32.exe", ["powrprof.dll,SetSuspendState", "0,1,0"])
      } else {
        const flag = { restart: "/r", shutdown: "/s", signout: "/l" }[action]
        if (!flag) throw new Error("Acción no válida.")
        await run("shutdown.exe", flag === "/l" ? [flag] : [flag, "/t", "10"])
      }
      return { done: action }
    },
    async pc_empty_recycle_bin() {
      if (UNIX) await runCommand(emptyTrashCommand(UNIX))
      else
        await powershell(
          "Clear-RecycleBin -Force -ErrorAction SilentlyContinue"
        )
      return { emptied: true }
    },
    async pc_notify({ title, body }: { title: string; body: string }) {
      new Notification({ title, body }).show()
      return { shown: true }
    },

    async browser_navigate(input: {
      url?: string
      query?: string
      newTab?: boolean
    }) {
      return browser.navigate(input)
    },
    async browser_snapshot() {
      return browser.snapshot()
    },
    async browser_click({ ref, confirm }: { ref: number; confirm?: boolean }) {
      return browser.click(ref, confirm)
    },
    async browser_click_point({
      x,
      y,
      confirm
    }: {
      x: number
      y: number
      confirm?: boolean
    }) {
      return browser.clickPoint(x, y, confirm)
    },
    async browser_type({
      ref,
      text,
      submit
    }: {
      ref: number
      text: string
      submit?: boolean
    }) {
      return browser.type(ref, text, submit)
    },
    async browser_scroll({
      direction
    }: {
      direction: "up" | "down" | "top" | "bottom"
    }) {
      return browser.scroll(direction)
    },
    async browser_back() {
      return browser.back()
    },
    async browser_tabs() {
      return browser.tabs()
    },
    async browser_switch_tab({ index }: { index: number }) {
      return browser.switchTab(index)
    },
    async browser_close_tab({ index }: { index?: number }) {
      return browser.closeTab(index)
    },
    async browser_screenshot({ marks }: { marks?: boolean }) {
      return browser.screenshot(marks)
    },
    async browser_wait({ seconds }: { seconds: number }) {
      return browser.wait(seconds)
    },
    async browser_console(input: { errorsOnly?: boolean; clear?: boolean }) {
      return browser.console(input)
    },
    async browser_dialog(input: {
      accept: boolean
      text?: string
      confirm?: boolean
    }) {
      return browser.dialog(input)
    },
    async browser_connect({ browser: target }: { browser: "mayo" | "chrome" }) {
      return browser.connect(target)
    }
  }

  return {
    async appNames() {
      return (await apps()).map((item) => item.name)
    },
    async openBrowser(url) {
      try {
        const opened = await browser.openForUser(
          typeof url === "string" ? url.slice(0, 2000) : undefined
        )
        return { ok: true, ...opened }
      } catch (error) {
        return {
          ok: false,
          error:
            error instanceof Error ? error.message : "No pude abrir la página."
        }
      }
    },
    async run(name, input) {
      if (typeof name !== "string" || !isDesktopToolName(name)) {
        return { ok: false, error: "Acción desconocida." }
      }
      const parsed = DESKTOP_TOOLS[name].input.safeParse(input ?? {})
      if (!parsed.success)
        return { ok: false, error: "Datos no válidos para la acción." }
      try {
        const handler = handlers[name] as (input: unknown) => Promise<unknown>
        return { ok: true, output: await handler(parsed.data) }
      } catch (error) {
        return {
          ok: false,
          error: error instanceof Error ? error.message : "La acción falló."
        }
      }
    }
  }
}

function run(file: string, args: string[]) {
  return new Promise<string>((resolve, reject) => {
    execFile(
      file,
      args,
      { windowsHide: true, timeout: 15_000 },
      (error, stdout) => (error ? reject(error) : resolve(stdout))
    )
  })
}

/**
 * Un comando de libs/pc-commands.ts (macOS / Linux). Si falta el programa
 * (xdotool, wmctrl…), dice cuál instalar.
 */
function runCommand({ file, args }: Command) {
  return run(file, args).catch((error: NodeJS.ErrnoException) => {
    if (error.code === "ENOENT") throw new Error(missingProgram(file))
    throw error
  })
}

/** Las ventanas con título en macOS (System Events) o Linux (wmctrl). */
async function listUnixWindows(platform: UnixPlatform): Promise<UnixWindow[]> {
  if (platform === "darwin") {
    const script = osascript(MAC_WINDOWS_SCRIPT)
    return parseMacWindows(await runCommand(script)).filter(
      (item) => item.app !== "May-O" && item.app !== "Electron"
    )
  }
  const out = await runCommand({ file: "wmctrl", args: ["-lp"] })
  const names = new Map<number, string>()
  for (const match of out.matchAll(/^\S+\s+-?\d+\s+(\d+)/gm)) {
    const pid = Number(match[1])
    try {
      names.set(pid, (await fs.readFile(`/proc/${pid}/comm`, "utf8")).trim())
    } catch {}
  }
  return parseWmctrl(out, (pid) => names.get(pid) ?? "").filter(
    (item) => !/^(May-O|Navegador de Mayo)$/.test(item.title)
  )
}

/** La ventana que más se parece a lo que pidió (app o parte del título). */
async function findUnixWindow(platform: UnixPlatform, name: string) {
  const windows = await listUnixWindows(platform)
  const needle = normalize(name)
  const match =
    windows.find((item) => normalize(item.app) === needle) ??
    windows.find((item) => normalize(item.app).includes(needle)) ??
    windows.find((item) => normalize(item.title).includes(needle))
  if (!match) {
    throw new Error(
      `No encontré una ventana abierta de «${name}». Abiertas: ${windows
        .map((item) => item.app)
        .slice(0, 12)
        .join(", ")}.`
    )
  }
  return match
}

/** Las apps de macOS: los .app de Aplicaciones (el sistema, todas y las tuyas). */
async function indexMacApps() {
  const roots = [
    "/Applications",
    "/System/Applications",
    "/System/Applications/Utilities",
    path.join(os.homedir(), "Applications")
  ]
  const found = new Map<string, { name: string; file: string }>()
  for (const root of roots) {
    let entries: import("node:fs").Dirent[]
    try {
      entries = await fs.readdir(root, { withFileTypes: true })
    } catch {
      continue
    }
    for (const entry of entries) {
      if (!entry.name.endsWith(".app")) continue
      const name = entry.name.replace(/\.app$/, "")
      if (!found.has(name.toLowerCase()))
        found.set(name.toLowerCase(), {
          name,
          file: path.join(root, entry.name)
        })
    }
  }
  return [...found.values()]
}

/** Las apps de Linux: los .desktop visibles (sistema, Flatpak, Snap y los tuyos). */
async function indexLinuxApps() {
  const data =
    process.env.XDG_DATA_HOME ?? path.join(os.homedir(), ".local/share")
  const roots = [
    path.join(data, "applications"),
    "/usr/local/share/applications",
    "/usr/share/applications",
    "/var/lib/flatpak/exports/share/applications",
    path.join(data, "flatpak/exports/share/applications"),
    "/var/lib/snapd/desktop/applications"
  ]
  const found = new Map<string, { name: string; file: string }>()
  for (const root of roots) {
    let names: string[]
    try {
      names = await fs.readdir(root)
    } catch {
      continue
    }
    for (const file of names) {
      if (!file.endsWith(".desktop")) continue
      const full = path.join(root, file)
      const entry = parseDesktopEntry(
        await fs.readFile(full, "utf8").catch(() => "")
      )
      if (entry && !found.has(entry.name.toLowerCase()))
        found.set(entry.name.toLowerCase(), { name: entry.name, file: full })
    }
  }
  return [...found.values()]
}

/** Pulsa una tecla multimedia `times` veces (PowerShell + WScript.Shell). */
function sendKey(code: number | undefined, times: number) {
  if (process.platform !== "win32")
    throw new Error("Por ahora solo en Windows.")
  if (!code || times < 1) return Promise.resolve("")
  const script = `$w = New-Object -ComObject WScript.Shell; for ($i = 0; $i -lt ${Math.min(times, 60)}; $i++) { $w.SendKeys([char]${code}) }`
  return run("powershell.exe", [
    "-NoProfile",
    "-NonInteractive",
    "-Command",
    script
  ])
}

/** Corre un script fijo de PowerShell (los textos del modelo van con `psString`). */
function powershell(script: string) {
  if (process.platform !== "win32")
    throw new Error("Por ahora solo en Windows.")
  return run("powershell.exe", [
    "-NoProfile",
    "-NonInteractive",
    "-Command",
    script
  ])
}

/** Un texto cualquiera como literal seguro de PowerShell (base64, sin comillas que escapar). */
function psString(text: string) {
  const base64 = Buffer.from(text, "utf8").toString("base64")
  return `([Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('${base64}')))`
}

interface OpenWindow {
  id: number
  app: string
  title: string
}

/** Las ventanas con título (lo que se ve en la barra de tareas). */
async function listWindows(): Promise<OpenWindow[]> {
  const out = await powershell(
    "[Console]::OutputEncoding = [Text.Encoding]::UTF8; Get-Process | Where-Object { $_.MainWindowTitle } | Select-Object Id, ProcessName, MainWindowTitle | ConvertTo-Json -Compress"
  )
  if (!out.trim()) return []
  const parsed = JSON.parse(out) as
    | { Id: number; ProcessName: string; MainWindowTitle: string }
    | { Id: number; ProcessName: string; MainWindowTitle: string }[]
  return (Array.isArray(parsed) ? parsed : [parsed])
    .filter((item) => !/^(May-O|Navegador de Mayo)$/.test(item.MainWindowTitle))
    .map((item) => ({
      id: item.Id,
      app: item.ProcessName,
      title: item.MainWindowTitle
    }))
}

// Nombres comunes en español → el proceso de Windows.
const APP_ALIASES: Record<string, string> = {
  "bloc de notas": "notepad",
  notas: "notepad",
  explorador: "explorer",
  "explorador de archivos": "explorer",
  calculadora: "calculatorapp",
  word: "winword",
  excel: "excel",
  powerpoint: "powerpnt",
  edge: "msedge",
  "visual studio code": "code",
  "vs code": "code",
  terminal: "windowsterminal"
}

/** La ventana que más se parece a lo que pidió (app o parte del título). */
async function findWindow(name: string): Promise<OpenWindow> {
  const windows = await listWindows()
  const needle = normalize(name)
  const alias = APP_ALIASES[needle]
  const match =
    windows.find((item) => normalize(item.app) === (alias ?? needle)) ??
    windows.find((item) => normalize(item.app).includes(alias ?? needle)) ??
    windows.find((item) => normalize(item.title).includes(needle))
  if (!match) {
    throw new Error(
      `No encontré una ventana abierta de «${name}». Abiertas: ${windows
        .map((item) => item.app)
        .slice(0, 12)
        .join(", ")}.`
    )
  }
  return match
}

function normalize(text: string) {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{Mn}/gu, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
}

/** El acceso directo cuyo nombre más se parece a lo que pidió. */
function bestMatch(items: { name: string; file: string }[], query: string) {
  const needle = normalize(query)
  let best: { name: string; file: string } | undefined
  let bestScore = 0
  for (const item of items) {
    const name = normalize(item.name)
    const score =
      name === needle
        ? 100
        : name.startsWith(needle)
          ? 80 - name.length / 10
          : name.includes(needle)
            ? 60 - name.length / 10
            : needle.split(" ").every((word) => name.includes(word))
              ? 40
              : 0
    if (score > bestScore) {
      bestScore = score
      best = item
    }
  }
  return best
}

/** Los accesos directos del menú Inicio (los del usuario y los de todos). */
async function indexStartMenu() {
  const roots = [
    path.join(
      process.env.APPDATA ?? "",
      "Microsoft",
      "Windows",
      "Start Menu",
      "Programs"
    ),
    path.join(
      process.env.ProgramData ?? "C:\\ProgramData",
      "Microsoft",
      "Windows",
      "Start Menu",
      "Programs"
    )
  ]
  const found = new Map<string, { name: string; file: string }>()
  async function walk(dir: string, depth: number) {
    if (depth > 4) return
    let entries: import("node:fs").Dirent[]
    try {
      entries = await fs.readdir(dir, { withFileTypes: true })
    } catch {
      return
    }
    for (const entry of entries) {
      const full = path.join(dir, entry.name)
      if (entry.isDirectory()) await walk(full, depth + 1)
      else if (/\.(lnk|url|appref-ms)$/i.test(entry.name)) {
        const name = entry.name.replace(/\.(lnk|url|appref-ms)$/i, "")
        // Desinstaladores y ayudas no son lo que se quiere abrir.
        if (/uninstall|desinstalar|readme|help|ayuda/i.test(name)) continue
        if (!found.has(name.toLowerCase()))
          found.set(name.toLowerCase(), { name, file: full })
      }
    }
  }
  for (const root of roots) await walk(root, 0)
  return [...found.values()]
}

const USER_FOLDERS: Record<string, Parameters<typeof app.getPath>[0]> = {
  escritorio: "desktop",
  desktop: "desktop",
  documentos: "documents",
  documents: "documents",
  descargas: "downloads",
  downloads: "downloads",
  imagenes: "pictures",
  pictures: "pictures",
  fotos: "pictures",
  musica: "music",
  music: "music",
  videos: "videos"
}

/** "Descargas" → C:\Users\…\Downloads; "~/x" y rutas completas tal cual. */
function resolveUserPath(target: string) {
  const key = normalize(target)
  if (USER_FOLDERS[key]) return app.getPath(USER_FOLDERS[key])
  if (target.startsWith("~")) return path.join(os.homedir(), target.slice(1))
  return path.resolve(target)
}

async function searchFiles(query: string, extension?: string) {
  const needle = normalize(query)
  const ext = extension ? `.${extension.replace(/^\./, "").toLowerCase()}` : ""
  const roots = [
    "desktop",
    "documents",
    "downloads",
    "pictures",
    "music",
    "videos"
  ] as const
  const results: { name: string; folder: string; modified: string }[] = []
  const deadline = Date.now() + SEARCH_BUDGET_MS

  async function walk(dir: string, depth: number) {
    if (
      depth > SEARCH_DEPTH ||
      results.length >= MAX_RESULTS ||
      Date.now() > deadline
    )
      return
    let entries: import("node:fs").Dirent[]
    try {
      entries = await fs.readdir(dir, { withFileTypes: true })
    } catch {
      return
    }
    for (const entry of entries) {
      if (results.length >= MAX_RESULTS) return
      if (entry.name.startsWith(".") || entry.name === "node_modules") continue
      const full = path.join(dir, entry.name)
      if (entry.isDirectory()) {
        await walk(full, depth + 1)
        continue
      }
      if (ext && path.extname(entry.name).toLowerCase() !== ext) continue
      if (!normalize(entry.name).includes(needle)) continue
      try {
        const stats = await fs.stat(full)
        results.push({
          name: entry.name,
          folder: dir,
          modified: stats.mtime.toLocaleDateString("es-CO")
        })
      } catch {}
    }
  }
  for (const root of roots) await walk(app.getPath(root), 0)
  return results
}

async function systemInfo() {
  const total = os.totalmem()
  const free = os.freemem()
  const cpuLoad = await sampleCpu()
  let disk: { freeGb: number; totalGb: number } | null = null
  try {
    const stats = await fs.statfs(os.homedir())
    disk = {
      freeGb: Math.round((stats.bavail * stats.bsize) / 1e9),
      totalGb: Math.round((stats.blocks * stats.bsize) / 1e9)
    }
  } catch {}
  return {
    now: new Date().toLocaleString("es-CO", {
      dateStyle: "full",
      timeStyle: "short"
    }),
    battery: await battery(),
    onBattery: powerMonitor.isOnBatteryPower(),
    memory: {
      usedPercent: Math.round(((total - free) / total) * 100),
      freeGb: Number((free / 1e9).toFixed(1)),
      totalGb: Number((total / 1e9).toFixed(1))
    },
    cpu: {
      model: os.cpus()[0]?.model.trim(),
      cores: os.cpus().length,
      loadPercent: cpuLoad
    },
    disk,
    uptimeHours: Number((os.uptime() / 3600).toFixed(1)),
    online: Object.values(os.networkInterfaces())
      .flat()
      .some((item) => item && !item.internal && item.family === "IPv4"),
    idleSeconds: powerMonitor.getSystemIdleTime()
  }
}

/** Uso del procesador en ~300 ms (Windows no tiene loadavg). */
async function sampleCpu() {
  const read = () =>
    os.cpus().reduce(
      (sum, cpu) => {
        const times = Object.values(cpu.times).reduce((a, b) => a + b, 0)
        return { idle: sum.idle + cpu.times.idle, total: sum.total + times }
      },
      { idle: 0, total: 0 }
    )
  const start = read()
  await new Promise((resolve) => setTimeout(resolve, 300))
  const end = read()
  const total = end.total - start.total
  return total ? Math.round((1 - (end.idle - start.idle) / total) * 100) : null
}

/** Porcentaje de batería (null en un equipo de escritorio). */
export { battery as readBattery }
async function battery() {
  if (UNIX === "darwin") {
    return run("pmset", ["-g", "batt"])
      .then(parsePmsetBattery)
      .catch(() => null)
  }
  if (UNIX === "linux") {
    const supplies = await fs.readdir("/sys/class/power_supply").catch(() => [])
    const name = supplies.find((item) => item.startsWith("BAT"))
    if (!name) return null
    const value = Number(
      await fs
        .readFile(`/sys/class/power_supply/${name}/capacity`, "utf8")
        .catch(() => "")
    )
    return Number.isFinite(value) && value > 0 ? value : null
  }
  try {
    const out = await run("powershell.exe", [
      "-NoProfile",
      "-NonInteractive",
      "-Command",
      "(Get-CimInstance Win32_Battery | Select-Object -First 1).EstimatedChargeRemaining"
    ])
    const value = Number(out.trim())
    return Number.isFinite(value) && out.trim() ? value : null
  } catch {
    return null
  }
}
