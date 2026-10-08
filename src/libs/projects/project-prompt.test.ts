import { describe, expect, it } from "vitest"
import { buildProjectPrompt } from "./project-prompt"

const EMPTY = {
  name: "Tesis",
  description: "",
  instructions: "",
  memory: "",
  fileNames: [],
  chatTitles: [],
  chunks: []
}

describe("buildProjectPrompt", () => {
  it("con un proyecto vacío solo dice a qué proyecto pertenece", () => {
    expect(buildProjectPrompt(EMPTY)).toBe(
      'Esta conversación es parte del proyecto "Tesis".'
    )
  })

  it("incluye instrucciones, memoria, chats y documentos", () => {
    const prompt = buildProjectPrompt({
      ...EMPTY,
      description: "Mi trabajo de grado.",
      instructions: "Usa normas APA.",
      memory: "- El tema es la energía solar.",
      fileNames: ["guia.pdf"],
      chatTitles: ["Capítulo 1"]
    })

    expect(prompt).toContain("Mi trabajo de grado.")
    expect(prompt).toContain("Usa normas APA.")
    expect(prompt).toContain("energía solar")
    expect(prompt).toContain('"Capítulo 1"')
    expect(prompt).toContain("guia.pdf")
  })

  it("cita cada fragmento con su archivo y su parte (desde 1)", () => {
    const prompt = buildProjectPrompt({
      ...EMPTY,
      chunks: [{ fileName: "guia.pdf", position: 2, content: "Texto." }]
    })

    expect(prompt).toContain('cita="[guia.pdf · parte 3]"')
    expect(prompt).toContain("Texto.")
  })
})
