/** Un atajo de teclado. `mod` es Ctrl (⌘ en Mac). */
export interface Shortcut {
  key: string
  mod?: boolean
  shift?: boolean
  alt?: boolean
  label: string
}

// Los atajos de la app. El cuadro "Atajos de teclado" muestra esta lista.
export const SHORTCUTS = {
  search: { key: "k", mod: true, label: "Buscar conversaciones" },
  newChat: { key: "o", mod: true, shift: true, label: "Nueva conversación" },
  focusComposer: {
    key: "Escape",
    shift: true,
    label: "Escribir en el cuadro de texto"
  },
  stop: { key: "Escape", label: "Detener la respuesta" },
  help: { key: "/", mod: true, label: "Ver los atajos de teclado" },
  compact: { key: "m", mod: true, shift: true, label: "Modo compacto" },
  terminal: {
    key: "j",
    mod: true,
    label: "Mostrar u ocultar la terminal (Work)"
  }
} satisfies Record<string, Shortcut>

// Los del escritorio que funcionan desde cualquier app (los registra Electron).
export const GLOBAL_SHORTCUTS = {
  quick: { key: "Space", alt: true, label: "Preguntar rápido a May-O" }
} satisfies Record<string, Shortcut>

/** La tecla presionada es la del atajo (con sus modificadores exactos). */
export function matchesShortcut(
  event: Pick<KeyboardEvent, "key" | "ctrlKey" | "metaKey" | "shiftKey"> &
    Partial<Pick<KeyboardEvent, "altKey">>,
  shortcut: Shortcut
): boolean {
  return (
    event.key.toLowerCase() === shortcut.key.toLowerCase() &&
    (event.ctrlKey || event.metaKey) === Boolean(shortcut.mod) &&
    event.shiftKey === Boolean(shortcut.shift) &&
    Boolean(event.altKey) === Boolean(shortcut.alt)
  )
}

// Las teclas con nombre propio en pantalla.
const KEY_NAMES: Record<string, string> = { Escape: "Esc", Space: "Espacio" }

/** Las teclas para mostrar: ["Ctrl", "Shift", "O"] o ["⌘", "⇧", "O"] en Mac. */
export function shortcutKeys(shortcut: Shortcut, mac: boolean): string[] {
  const key = KEY_NAMES[shortcut.key] ?? shortcut.key.toUpperCase()
  return [
    ...(shortcut.mod ? [mac ? "⌘" : "Ctrl"] : []),
    ...(shortcut.alt ? [mac ? "⌥" : "Alt"] : []),
    ...(shortcut.shift ? [mac ? "⇧" : "Shift"] : []),
    key
  ]
}
