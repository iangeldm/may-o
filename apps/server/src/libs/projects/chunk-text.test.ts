import { describe, expect, it } from "vitest"
import { chunkText } from "./chunk-text"

describe("chunkText", () => {
  it("deja un texto corto en un solo trozo", () => {
    expect(chunkText("Hola.\n\n\n\nMundo.")).toEqual(["Hola.\n\nMundo."])
  })

  it("devuelve nada para un texto vacío", () => {
    expect(chunkText("  \n\n ")).toEqual([])
  })

  it("parte textos largos en trozos de hasta ~1200 caracteres", () => {
    const paragraph = "Palabra ".repeat(100).trim()
    const chunks = chunkText(Array(10).fill(paragraph).join("\n\n"))

    expect(chunks.length).toBeGreaterThan(1)
    for (const chunk of chunks) expect(chunk.length).toBeLessThanOrEqual(1400)
  })

  it("repite el final de un trozo al inicio del siguiente", () => {
    const paragraphs = Array.from(
      { length: 6 },
      (_, index) => `Párrafo ${index} ` + "texto ".repeat(60)
    )
    const [first, second] = chunkText(paragraphs.join("\n\n"))
    const overlap = second.split("\n\n")[0]

    expect(overlap.length).toBeGreaterThan(100)
    expect(first.endsWith(overlap)).toBe(true)
  })

  it("parte un párrafo enorme sin espacios", () => {
    const chunks = chunkText("x".repeat(3000))
    expect(chunks.join("").replaceAll("\n", "")).toContain("x".repeat(1200))
    expect(chunks.every((chunk) => chunk.length <= 2500)).toBe(true)
  })
})
