import { describe, expect, it } from "vitest"
import { formatAccelerator, toAccelerator } from "./hotkeys"

const press = (code: string, mods: Partial<Record<string, boolean>> = {}) => ({
  code,
  ctrlKey: false,
  altKey: false,
  shiftKey: false,
  metaKey: false,
  ...mods
})

describe("toAccelerator", () => {
  it("convierte la combinación apretada", () => {
    expect(toAccelerator(press("Space", { ctrlKey: true, altKey: true }))).toBe(
      "CommandOrControl+Alt+Space"
    )
    expect(
      toAccelerator(press("KeyJ", { ctrlKey: true, shiftKey: true }))
    ).toBe("CommandOrControl+Shift+J")
    expect(toAccelerator(press("F9"))).toBe("F9")
  })

  it("no acepta teclas que se usan para escribir", () => {
    expect(toAccelerator(press("KeyA"))).toBeNull()
    expect(toAccelerator(press("KeyA", { shiftKey: true }))).toBeNull()
    expect(toAccelerator(press("ControlLeft", { ctrlKey: true }))).toBeNull()
  })
})

describe("formatAccelerator", () => {
  it("lo muestra como en Windows", () => {
    expect(formatAccelerator("CommandOrControl+Alt+Space")).toBe(
      "Ctrl + Alt + Espacio"
    )
    expect(formatAccelerator("")).toBe("Ninguno")
  })
})
