/*
 * Los atajos de pc_press_keys. Lista cerrada de teclas: nada que el modelo
 * escriba llega tal cual. `parseKeys` valida; `toSendKeys` lo pasa al formato
 * de SendKeys de Windows y desktop/libs/pc-commands.ts al de macOS y Linux.
 */

/** Las teclas con nombre que se aceptan (además de letras, números y f1-f12). */
export const NAMED_KEYS = [
  "enter",
  "tab",
  "esc",
  "backspace",
  "delete",
  "home",
  "end",
  "pageup",
  "pagedown",
  "up",
  "down",
  "left",
  "right",
  "space",
  "insert"
] as const

export type NamedKey = (typeof NAMED_KEYS)[number]
export type Modifier = "ctrl" | "shift" | "alt"

const ALIASES: Record<string, NamedKey> = {
  escape: "esc",
  supr: "delete"
}
const MODIFIERS: Record<string, Modifier> = {
  ctrl: "ctrl",
  control: "ctrl",
  shift: "shift",
  alt: "alt"
}
const SEND_KEYS: Record<NamedKey, string> = {
  enter: "{ENTER}",
  tab: "{TAB}",
  esc: "{ESC}",
  backspace: "{BACKSPACE}",
  delete: "{DELETE}",
  home: "{HOME}",
  end: "{END}",
  pageup: "{PGUP}",
  pagedown: "{PGDN}",
  up: "{UP}",
  down: "{DOWN}",
  left: "{LEFT}",
  right: "{RIGHT}",
  space: " ",
  insert: "{INSERT}"
}
const SEND_MODIFIERS: Record<Modifier, string> = {
  ctrl: "^",
  shift: "+",
  alt: "%"
}

export interface KeyCombo {
  mods: Modifier[]
  /** Una tecla con nombre, "f1"…"f12", o una letra o número. */
  key: NamedKey | `f${number}` | string
}

/** «ctrl+shift+t» → { mods: ["ctrl", "shift"], key: "t" }. Alt+F4 y Ctrl+Alt+Supr no: hay herramientas para eso. */
export function parseKeys(keys: string): KeyCombo {
  const parts = keys
    .toLowerCase()
    .replace(/\s+/g, "")
    .split("+")
    .filter(Boolean)
  const raw = parts.pop() ?? ""
  const mods = parts.map((part) => {
    const mod = MODIFIERS[part]
    if (!mod) throw new Error(`No conozco la tecla «${part}».`)
    return mod
  })
  const key: string = ALIASES[raw] ?? raw
  if (mods.includes("alt") && (key === "f4" || key === "delete")) {
    throw new Error("Para cerrar ventanas usa pc_close_window.")
  }
  const known =
    (NAMED_KEYS as readonly string[]).includes(key) ||
    /^f([1-9]|1[0-2])$/.test(key) ||
    /^[a-z0-9]$/.test(key)
  if (!known) throw new Error(`No conozco la tecla «${raw}».`)
  return { mods: [...new Set(mods)], key }
}

/** «ctrl+shift+t» → "^+t" (SendKeys de Windows). */
export function toSendKeys(keys: string): string {
  const { mods, key } = parseKeys(keys)
  const name =
    SEND_KEYS[key as NamedKey] ??
    (/^f\d+$/.test(key) ? `{${key.toUpperCase()}}` : key)
  return `${mods.map((mod) => SEND_MODIFIERS[mod]).join("")}${name}`
}
