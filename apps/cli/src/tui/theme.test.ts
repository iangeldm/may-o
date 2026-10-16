import { describe, expect, it } from "vitest"
import { THEMES, pickTheme, themeId } from "./theme"

const KEYS = [
  "bg",
  "fg",
  "muted",
  "faint",
  "surface",
  "selected",
  "accent",
  "alarm",
  "warning",
  "success",
  "info"
] as const

describe("themes", () => {
  it("todos traen todos los colores, en hex", () => {
    for (const { id, theme } of THEMES) {
      for (const key of KEYS)
        expect(theme[key], `${id}.${key}`).toMatch(/^#[0-9a-f]{6}$/i)
    }
  })

  it("los ids no se repiten y el primero es el de May-O", () => {
    const ids = THEMES.map((item) => item.id)
    expect(new Set(ids).size).toBe(ids.length)
    expect(ids[0]).toBe("mayo")
  })

  it("el de May-O: fondo negro y el azul del orbe", () => {
    const mayo = pickTheme("mayo")
    expect(mayo.bg).toBe("#000000")
    expect(mayo.accent).toBe("#5b7ff5")
  })

  it("entiende los nombres de antes y descarta los desconocidos", () => {
    expect(themeId("dark")).toBe("mayo")
    expect(themeId("Tokyo")).toBe("tokyo-night")
    expect(themeId("light")).toBe("light")
    expect(themeId("auto")).toBe("auto")
    expect(themeId("nope")).toBeNull()
    expect(pickTheme("nope")).toBe(pickTheme("mayo"))
  })
})
