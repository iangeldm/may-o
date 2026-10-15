import { type NamedKey, parseKeys } from "./send-keys"

/*
 * Las acciones del computador (pc_*) en macOS y Linux, como comandos fijos:
 * electron/actions.ts los corre con execFile (sin shell). Lo que viene del
 * modelo entra solo como literal escapado (`appleString`) o validado
 * (`parseKeys`). Windows sigue con PowerShell en actions.ts.
 *
 *   macOS   osascript (System Events), pmset, open
 *   Linux   pactl, playerctl, xdotool, wmctrl, loginctl, systemctl,
 *           brightnessctl, gio, gnome-control-center (X11; en Wayland
 *           xdotool y wmctrl solo ven las ventanas de XWayland)
 */

export type UnixPlatform = "darwin" | "linux"

export interface Command {
  file: string
  args: string[]
}

export type MediaAction =
  "play_pause" | "next" | "previous" | "volume_up" | "volume_down" | "mute"

export type PowerAction = "sleep" | "restart" | "shutdown" | "signout"

/** Un texto cualquiera como literal de AppleScript ("…" con \ y " escapados). */
export function appleString(text: string) {
  return `"${text
    .replace(/\\/g, "\\\\")
    .replace(/"/g, '\\"')
    .replace(/[\r\n]+/g, " ")}"`
}

/** Un script de AppleScript como comando. */
export function osascript(script: string): Command {
  return { file: "osascript", args: ["-e", script] }
}

// Códigos de tecla de macOS (kVK_*) para las que no se escriben.
const MAC_KEY_CODES: Record<NamedKey, number> = {
  enter: 36,
  tab: 48,
  esc: 53,
  backspace: 51,
  delete: 117,
  home: 115,
  end: 119,
  pageup: 116,
  pagedown: 121,
  up: 126,
  down: 125,
  left: 123,
  right: 124,
  space: 49,
  insert: 114
}
const MAC_F_KEYS = [122, 120, 99, 118, 96, 97, 98, 100, 101, 109, 103, 111]

/**
 * «ctrl+s» → System Events con ⌘S: en Mac los atajos que se piden como
 * «ctrl» (guardar, copiar, nueva pestaña) son con Comando; alt es Opción.
 */
export function macKeyScript(keys: string, times = 1): string {
  const { mods, key } = parseKeys(keys)
  const using = mods.length
    ? ` using {${mods
        .map(
          (mod) =>
            ({ ctrl: "command down", shift: "shift down", alt: "option down" })[
              mod
            ]
        )
        .join(", ")}}`
    : ""
  const fKey = /^f(\d+)$/.exec(key)
  const press = fKey
    ? `key code ${MAC_F_KEYS[Number(fKey[1]) - 1]}${using}`
    : key in MAC_KEY_CODES
      ? `key code ${MAC_KEY_CODES[key as NamedKey]}${using}`
      : `keystroke ${appleString(key)}${using}`
  return `tell application "System Events"\nrepeat ${Math.max(1, times)} times\n${press}\ndelay 0.06\nend repeat\nend tell`
}

// Nombres de X11 (keysyms) para xdotool.
const X_KEYS: Record<NamedKey, string> = {
  enter: "Return",
  tab: "Tab",
  esc: "Escape",
  backspace: "BackSpace",
  delete: "Delete",
  home: "Home",
  end: "End",
  pageup: "Prior",
  pagedown: "Next",
  up: "Up",
  down: "Down",
  left: "Left",
  right: "Right",
  space: "space",
  insert: "Insert"
}

/** «ctrl+shift+t» → "ctrl+shift+t"; «enter» → "Return" (xdotool key). */
export function xdotoolKeys(keys: string): string {
  const { mods, key } = parseKeys(keys)
  const name =
    X_KEYS[key as NamedKey] ?? (/^f\d+$/.test(key) ? key.toUpperCase() : key)
  return [...mods, name].join("+")
}

/** Pegar lo que hay en el portapapeles en la ventana del frente. */
export function pasteCommand(platform: UnixPlatform): Command {
  return platform === "darwin"
    ? osascript(
        'tell application "System Events" to keystroke "v" using {command down}'
      )
    : { file: "xdotool", args: ["key", "--clearmodifiers", "ctrl+v"] }
}

/** Pulsar un atajo `times` veces. */
export function keysCommand(
  platform: UnixPlatform,
  keys: string,
  times: number
): Command {
  return platform === "darwin"
    ? osascript(macKeyScript(keys, times))
    : {
        file: "xdotool",
        args: [
          "key",
          "--clearmodifiers",
          "--repeat",
          String(times),
          "--delay",
          "60",
          xdotoolKeys(keys)
        ]
      }
}

// En Mac no hay teclas multimedia que simular: se le pide a la app que suena.
const MAC_PLAYER = (verb: string) =>
  `if application "Spotify" is running then\ntell application "Spotify" to ${verb}\nelse if application "Music" is running then\ntell application "Music" to ${verb}\nelse\nerror "No hay música sonando en Spotify ni en Música."\nend if`

/** Música y volumen (cada paso de volumen es un 2 %). */
export function mediaCommand(
  platform: UnixPlatform,
  action: MediaAction,
  times = 1
): Command {
  const step = Math.min(Math.max(times, 1), 50) * 2
  if (platform === "darwin") {
    switch (action) {
      case "play_pause":
        return osascript(MAC_PLAYER("playpause"))
      case "next":
        return osascript(MAC_PLAYER("next track"))
      case "previous":
        return osascript(MAC_PLAYER("previous track"))
      case "mute":
        return osascript(
          "set volume output muted (not (output muted of (get volume settings)))"
        )
      case "volume_up":
        return osascript(
          `set volume output volume ((output volume of (get volume settings)) + ${step})`
        )
      case "volume_down":
        return osascript(
          `set volume output volume ((output volume of (get volume settings)) - ${step})`
        )
    }
  }
  switch (action) {
    case "play_pause":
      return { file: "playerctl", args: ["play-pause"] }
    case "next":
      return { file: "playerctl", args: ["next"] }
    case "previous":
      return { file: "playerctl", args: ["previous"] }
    case "mute":
      return {
        file: "pactl",
        args: ["set-sink-mute", "@DEFAULT_SINK@", "toggle"]
      }
    case "volume_up":
      return {
        file: "pactl",
        args: ["set-sink-volume", "@DEFAULT_SINK@", `+${step}%`]
      }
    case "volume_down":
      return {
        file: "pactl",
        args: ["set-sink-volume", "@DEFAULT_SINK@", `-${step}%`]
      }
  }
}

/** El volumen en un porcentaje exacto. */
export function volumeCommand(platform: UnixPlatform, level: number): Command {
  const value = Math.round(Math.min(Math.max(level, 0), 100))
  return platform === "darwin"
    ? osascript(`set volume output volume ${value}`)
    : {
        file: "pactl",
        args: ["set-sink-volume", "@DEFAULT_SINK@", `${value}%`]
      }
}

/** Bloquear la pantalla. */
export function lockCommand(platform: UnixPlatform): Command {
  return platform === "darwin"
    ? osascript(
        'tell application "System Events" to keystroke "q" using {control down, command down}'
      )
    : { file: "loginctl", args: ["lock-session"] }
}

/** Ver el escritorio: esconde las demás apps (Mac) o todas las ventanas (Linux). */
export function showDesktopCommand(platform: UnixPlatform): Command {
  return platform === "darwin"
    ? osascript(
        'tell application "System Events" to set visible of every process whose visible is true and name is not "Finder" to false'
      )
    : { file: "wmctrl", args: ["-k", "on"] }
}

/** Suspender, reiniciar, apagar o cerrar la sesión. */
export function powerCommand(
  platform: UnixPlatform,
  action: PowerAction
): Command {
  if (platform === "darwin") {
    if (action === "sleep") return { file: "pmset", args: ["sleepnow"] }
    const verb = {
      restart: "restart",
      shutdown: "shut down",
      signout: "log out"
    }[action]
    return osascript(`tell application "System Events" to ${verb}`)
  }
  switch (action) {
    case "sleep":
      return { file: "systemctl", args: ["suspend"] }
    case "restart":
      return { file: "systemctl", args: ["reboot"] }
    case "shutdown":
      return { file: "systemctl", args: ["poweroff"] }
    case "signout":
      return {
        file: "loginctl",
        args: ["terminate-user", process.env.USER ?? ""]
      }
  }
}

/** Vaciar la Papelera. */
export function emptyTrashCommand(platform: UnixPlatform): Command {
  return platform === "darwin"
    ? osascript('tell application "Finder" to empty trash')
    : { file: "gio", args: ["trash", "--empty"] }
}

/** Brillo de la pantalla (Linux con brightnessctl; macOS no trae cómo). */
export function brightnessCommand(
  platform: UnixPlatform,
  level: number
): Command | null {
  if (platform === "darwin") return null
  const value = Math.round(Math.min(Math.max(level, 0), 100))
  return { file: "brightnessctl", args: ["set", `${value}%`] }
}

/** Traer al frente / cerrar una ventana. `id`: el de wmctrl en Linux; la app en Mac. */
export function focusCommand(
  platform: UnixPlatform,
  target: { id: string; app: string }
): Command {
  return platform === "darwin"
    ? osascript(`tell application ${appleString(target.app)} to activate`)
    : { file: "wmctrl", args: ["-i", "-a", target.id] }
}

export function closeCommand(
  platform: UnixPlatform,
  target: { id: string; app: string }
): Command {
  return platform === "darwin"
    ? osascript(
        `tell application ${appleString(target.app)} to close front window`
      )
    : { file: "wmctrl", args: ["-i", "-c", target.id] }
}

/** Las apps con ventana en Mac: «nombre␟título» por línea. */
export const MAC_WINDOWS_SCRIPT = `set out to ""
tell application "System Events"
repeat with p in (every process whose background only is false)
set t to ""
try
set t to name of front window of p
end try
set out to out & (name of p) & (character id 31) & t & linefeed
end repeat
end tell
return out`

export interface UnixWindow {
  /** wmctrl en Linux; el nombre de la app en Mac. */
  id: string
  app: string
  title: string
}

/** La salida de MAC_WINDOWS_SCRIPT → ventanas. */
export function parseMacWindows(out: string): UnixWindow[] {
  return out
    .split(/\r?\n/)
    .map((line) => line.split("\u001f"))
    .filter(([app]) => app?.trim())
    .map(([app, title = ""]) => ({
      id: app.trim(),
      app: app.trim(),
      title: title.trim()
    }))
}

/**
 * `wmctrl -lp` → ventanas. Cada línea: id, escritorio, pid, equipo, título.
 * `apps` da el nombre del programa por pid (de /proc/<pid>/comm).
 */
export function parseWmctrl(
  out: string,
  apps: (pid: number) => string = () => ""
): UnixWindow[] {
  return (
    out
      .split(/\r?\n/)
      .map((line) =>
        /^(0x[0-9a-f]+)\s+(-?\d+)\s+(\d+)\s+\S+\s+(.*)$/i.exec(line)
      )
      .filter((match): match is RegExpExecArray => Boolean(match))
      // Escritorio -1: paneles y fondos, no ventanas de apps.
      .filter((match) => match[2] !== "-1" && match[4].trim())
      .map((match) => ({
        id: match[1],
        app: apps(Number(match[3])) || match[4].trim(),
        title: match[4].trim()
      }))
  )
}

/** `pmset -g batt` → porcentaje (null sin batería). */
export function parsePmsetBattery(out: string): number | null {
  if (!/InternalBattery/i.test(out)) return null
  const match = /(\d{1,3})%/.exec(out)
  return match ? Number(match[1]) : null
}

/**
 * Un .desktop de Linux → la app que se puede abrir. `null` si está escondido
 * o no es una aplicación. El nombre en español si lo trae.
 */
export function parseDesktopEntry(text: string): { name: string } | null {
  const section = /\[Desktop Entry\]([\s\S]*?)(?:\n\[|$)/.exec(text)?.[1]
  if (!section) return null
  const field = (key: string) =>
    new RegExp(`^${key.replace(/[[\]]/g, "\\$&")}=(.*)$`, "m")
      .exec(section)?.[1]
      ?.trim()
  if (field("Type") && field("Type") !== "Application") return null
  if (field("NoDisplay") === "true" || field("Hidden") === "true") return null
  const name = field("Name[es]") ?? field("Name")
  return name ? { name } : null
}

// Configuración → página de cada sistema (las de Windows en desktop-tools.ts).
const MAC_SETTINGS: Record<string, string> = {
  wifi: "com.apple.wifi-settings-extension",
  bluetooth: "com.apple.BluetoothSettings",
  pantalla: "com.apple.Displays-Settings.extension",
  sonido: "com.apple.Sound-Settings.extension",
  notificaciones: "com.apple.Notifications-Settings.extension",
  energia: "com.apple.Battery-Settings.extension",
  actualizaciones: "com.apple.Software-Update-Settings.extension",
  apps: "com.apple.LoginItems-Settings.extension",
  privacidad: "com.apple.settings.PrivacySecurity.extension",
  red: "com.apple.Network-Settings.extension",
  fondo: "com.apple.Wallpaper-Settings.extension",
  idioma: "com.apple.Localization-Settings.extension",
  fecha: "com.apple.Date-Time-Settings.extension",
  impresoras: "com.apple.Print-Scan-Settings.extension",
  almacenamiento: "com.apple.settings.Storage",
  mouse: "com.apple.Mouse-Settings.extension",
  teclado: "com.apple.Keyboard-Settings.extension"
}
const GNOME_PANELS: Record<string, string> = {
  wifi: "wifi",
  bluetooth: "bluetooth",
  pantalla: "display",
  sonido: "sound",
  notificaciones: "notifications",
  energia: "power",
  apps: "applications",
  privacidad: "privacy",
  red: "network",
  fondo: "background",
  idioma: "region",
  fecha: "datetime",
  impresoras: "printers",
  mouse: "mouse",
  teclado: "keyboard"
}

/** Abrir una página de Configuración: una URL (Mac) o un comando (Linux, GNOME). */
export function settingsTarget(
  platform: UnixPlatform,
  page: string
): { url: string } | { command: Command } {
  if (platform === "darwin") {
    const pane = MAC_SETTINGS[page]
    return { url: `x-apple.systempreferences:${pane ?? ""}` }
  }
  if (page === "actualizaciones") {
    return { command: { file: "gnome-software", args: ["--mode=updates"] } }
  }
  const panel = GNOME_PANELS[page]
  return {
    command: { file: "gnome-control-center", args: panel ? [panel] : [] }
  }
}

/** El mensaje cuando falta un programa de Linux (xdotool, wmctrl…). */
export function missingProgram(file: string): string {
  const packages: Record<string, string> = {
    xdotool: "xdotool",
    wmctrl: "wmctrl",
    playerctl: "playerctl",
    pactl: "pulseaudio-utils (o pipewire-pulse)",
    brightnessctl: "brightnessctl",
    "gnome-control-center": "la configuración de GNOME",
    "gnome-software": "GNOME Software"
  }
  return `Necesito «${file}» para eso: instala ${packages[file] ?? file} con el gestor de paquetes de tu distribución.`
}
