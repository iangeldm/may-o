import { describe, expect, it } from "vitest"
import { searchSnippet } from "./search-snippet"

describe("searchSnippet", () => {
  it("parte el texto alrededor de la coincidencia, sin importar mayúsculas", () => {
    expect(searchSnippet("Receta de arepas con queso", "AREPAS")).toEqual({
      before: "Receta de ",
      match: "arepas",
      after: " con queso"
    })
  })

  it("recorta con … lo que queda lejos", () => {
    const text = `${"a".repeat(60)} clave ${"b".repeat(60)}`
    const { before, match, after } = searchSnippet(text, "clave")
    expect(before.startsWith("…")).toBe(true)
    expect(match).toBe("clave")
    expect(after.endsWith("…")).toBe(true)
  })

  it("sin coincidencia devuelve el inicio del texto", () => {
    expect(searchSnippet("Hola\n\nmundo", "zzz")).toEqual({
      before: "Hola mundo",
      match: "",
      after: ""
    })
  })
})
