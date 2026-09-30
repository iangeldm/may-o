import { describe, expect, it } from "vitest"
import { SHORTCUTS, matchesShortcut, shortcutKeys } from "./shortcuts"

const press = (key: string, extra: Partial<KeyboardEvent> = {}) => ({
  key,
  ctrlKey: false,
  metaKey: false,
  shiftKey: false,
  ...extra
})

describe("matchesShortcut", () => {
  it("acepta Ctrl o ⌘ como modificador", () => {
    expect(
      matchesShortcut(press("k", { ctrlKey: true }), SHORTCUTS.search)
    ).toBe(true)
    expect(
      matchesShortcut(press("K", { metaKey: true }), SHORTCUTS.search)
    ).toBe(true)
  })

  it("exige los modificadores exactos", () => {
    expect(matchesShortcut(press("k"), SHORTCUTS.search)).toBe(false)
    expect(
      matchesShortcut(press("Escape", { shiftKey: true }), SHORTCUTS.stop)
    ).toBe(false)
    expect(
      matchesShortcut(
        press("Escape", { shiftKey: true }),
        SHORTCUTS.focusComposer
      )
    ).toBe(true)
  })
})

describe("shortcutKeys", () => {
  it("muestra las teclas según el sistema", () => {
    expect(shortcutKeys(SHORTCUTS.newChat, false)).toEqual([
      "Ctrl",
      "Shift",
      "O"
    ])
    expect(shortcutKeys(SHORTCUTS.newChat, true)).toEqual(["⌘", "⇧", "O"])
    expect(shortcutKeys(SHORTCUTS.stop, false)).toEqual(["Esc"])
  })
})
