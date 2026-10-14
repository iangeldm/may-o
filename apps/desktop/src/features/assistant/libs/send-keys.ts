/*
 * Los atajos de pc_press_keys en el formato de SendKeys de Windows (lo usa
 * electron/actions.ts). Lista cerrada de teclas: nada que el modelo escriba
 * llega tal cual.
 */

const KEY_NAMES: Record<string, string> = {
  enter: "{ENTER}",
  tab: "{TAB}",
  esc: "{ESC}",
  escape: "{ESC}",
  backspace: "{BACKSPACE}",
  delete: "{DELETE}",
  supr: "{DELETE}",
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
const MODIFIERS: Record<string, string> = {
  ctrl: "^",
  control: "^",
  shift: "+",
  alt: "%"
}

/** «ctrl+shift+t» → "^+t" (SendKeys). Alt+F4 y Ctrl+Alt+Supr no: hay herramientas para eso. */
export function toSendKeys(keys: string): string {
  const parts = keys
    .toLowerCase()
    .replace(/\s+/g, "")
    .split("+")
    .filter(Boolean)
  const key = parts.pop() ?? ""
  const mods = parts.map((part) => {
    const mod = MODIFIERS[part]
    if (!mod) throw new Error(`No conozco la tecla «${part}».`)
    return mod
  })
  if (mods.includes("%") && (key === "f4" || key === "delete")) {
    throw new Error("Para cerrar ventanas usa pc_close_window.")
  }
  const name =
    KEY_NAMES[key] ??
    (/^f([1-9]|1[0-2])$/.test(key) ? `{${key.toUpperCase()}}` : null) ??
    (/^[a-z0-9]$/.test(key) ? key : null)
  if (!name) throw new Error(`No conozco la tecla «${key}».`)
  return `${[...new Set(mods)].join("")}${name}`
}
