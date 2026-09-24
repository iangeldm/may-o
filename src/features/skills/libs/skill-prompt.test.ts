import { describe, expect, it } from "vitest"
import { buildSkillsPrompt } from "./skill-prompt"

const RESUMIR = {
  name: "Resumir",
  description: "Resume textos largos",
  instructions: "Haz 3 viñetas.",
  command: "resumir"
}
const TRADUCIR = {
  name: "Traducir",
  description: "",
  instructions: "Traduce al inglés.",
  command: null
}

describe("buildSkillsPrompt", () => {
  it("sin skills no agrega nada", () => {
    expect(buildSkillsPrompt([], null, true)).toBe("")
  })

  it("lista las disponibles si el modelo puede cargarlas", () => {
    const prompt = buildSkillsPrompt([RESUMIR, TRADUCIR], null, true)
    expect(prompt).toContain("load_skill")
    expect(prompt).toContain("- Resumir: Resume textos largos")
    expect(prompt).toContain("- Traducir")
    expect(prompt).not.toContain("Haz 3 viñetas.")
  })

  it("no las lista si el modelo no usa herramientas", () => {
    expect(buildSkillsPrompt([RESUMIR], null, false)).toBe("")
  })

  it("la del comando va completa y no se repite en la lista", () => {
    const prompt = buildSkillsPrompt([RESUMIR, TRADUCIR], RESUMIR, true)
    expect(prompt).toContain("(/resumir)")
    expect(prompt).toContain("Haz 3 viñetas.")
    expect(prompt).not.toContain("- Resumir")
    expect(prompt).toContain("- Traducir")
  })
})
