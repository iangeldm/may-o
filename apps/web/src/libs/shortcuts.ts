/** Un atajo de teclado. `mod` es Ctrl (⌘ en Mac). */
export interface Shortcut {
  key: string
  mod?: boolean
  shift?: boolean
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
  help: { key: "/", mod: true, label: "Ver los atajos de teclado" }
} satisfies Record<string, Shortcut>

/** La tecla presionada es la del atajo (con sus modificadores exactos). */
export function matchesShortcut(
  event: Pick<KeyboardEvent, "key" | "ctrlKey" | "metaKey" | "shiftKey">,
  shortcut: Shortcut
): boolean {
  return (
    event.key.toLowerCase() === shortcut.key.toLowerCase() &&
    (event.ctrlKey || event.metaKey) === Boolean(shortcut.mod) &&
    event.shiftKey === Boolean(shortcut.shift)
  )
}

/** Las teclas para mostrar: ["Ctrl", "Shift", "O"] o ["⌘", "⇧", "O"] en Mac. */
export function shortcutKeys(shortcut: Shortcut, mac: boolean): string[] {
  const key = shortcut.key === "Escape" ? "Esc" : shortcut.key.toUpperCase()
  return [
    ...(shortcut.mod ? [mac ? "⌘" : "Ctrl"] : []),
    ...(shortcut.shift ? [mac ? "⇧" : "Shift"] : []),
    key
  ]
}
