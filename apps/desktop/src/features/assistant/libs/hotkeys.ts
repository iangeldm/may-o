/*
 * Los atajos globales como los escribe Electron ("CommandOrControl+Alt+Space")
 * y como los lee la persona ("Ctrl + Alt + Espacio"). Grabar uno es apretar
 * la combinación: aquí se convierte la tecla en el nombre de Electron.
 */

const ARROWS: Record<string, string> = {
  ArrowUp: "Up",
  ArrowDown: "Down",
  ArrowLeft: "Left",
  ArrowRight: "Right"
}
const KEYS = new Set([
  "Space",
  "Home",
  "End",
  "PageUp",
  "PageDown",
  "Insert",
  "Delete"
])

interface KeyPress {
  code: string
  ctrlKey: boolean
  altKey: boolean
  shiftKey: boolean
  metaKey: boolean
}

/** La combinación apretada → acelerador de Electron; `null` si aún no sirve. */
export function toAccelerator(press: KeyPress): string | null {
  const key = keyName(press.code)
  if (!key) return null
  const modifiers = [
    press.ctrlKey && "CommandOrControl",
    press.altKey && "Alt",
    press.shiftKey && "Shift",
    press.metaKey && "Super"
  ].filter((item): item is string => Boolean(item))
  // Una letra sola dejaría de escribirse en todas las apps: solo F1–F24.
  if (modifiers.length === 0 && !/^F\d+$/.test(key)) return null
  if (modifiers.length === 1 && modifiers[0] === "Shift" && !/^F\d+$/.test(key))
    return null
  return [...modifiers, key].join("+")
}

/** "CommandOrControl+Alt+Space" → "Ctrl + Alt + Espacio". */
export function formatAccelerator(accelerator: string): string {
  if (!accelerator) return "Ninguno"
  return accelerator
    .split("+")
    .map((part) =>
      part === "CommandOrControl" || part === "Control"
        ? "Ctrl"
        : part === "Super"
          ? "Win"
          : part === "Space"
            ? "Espacio"
            : part
    )
    .join(" + ")
}

function keyName(code: string): string | null {
  if (/^Key[A-Z]$/.test(code)) return code.slice(3)
  if (/^Digit[0-9]$/.test(code)) return code.slice(5)
  if (/^F([1-9]|1[0-9]|2[0-4])$/.test(code)) return code
  if (ARROWS[code]) return ARROWS[code]
  return KEYS.has(code) ? code : null
}
