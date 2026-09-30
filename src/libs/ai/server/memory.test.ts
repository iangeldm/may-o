import { describe, expect, it } from "vitest"
import { buildMemoryPrompt, isMemoryTurn } from "./memory"

describe("isMemoryTurn", () => {
  it("actualiza tras la primera respuesta y luego cada 4", () => {
    const turns = [1, 2, 3, 4, 5, 6, 9].filter(isMemoryTurn)
    expect(turns).toEqual([1, 5, 9])
    expect(isMemoryTurn(0)).toBe(false)
  })
})

describe("buildMemoryPrompt", () => {
  it("incluye la memoria actual y la conversación", () => {
    const prompt = buildMemoryPrompt(
      "project",
      "- Usa React.",
      [
        { role: "user", text: "Cambiemos a Vue." },
        { role: "assistant", text: "Listo, usaremos Vue." }
      ],
      3000
    )

    expect(prompt).toContain("memoria de un proyecto")
    expect(prompt).toContain("- Usa React.")
    expect(prompt).toContain("Persona: Cambiemos a Vue.")
    expect(prompt).toContain("Asistente: Listo, usaremos Vue.")
  })

  it("la de la persona no guarda datos sensibles", () => {
    const prompt = buildMemoryPrompt("person", "", [], 2000)
    expect(prompt).toContain("memoria de la persona")
    expect(prompt).toContain("Nunca guardes contraseñas")
    expect(prompt).toContain("Máximo 2000 caracteres")
  })

  it("marca la memoria vacía y solo lee los mensajes recientes", () => {
    const transcript = Array.from({ length: 20 }, (_, index) => ({
      role: "user" as const,
      text: `mensaje ${index}`
    }))
    const prompt = buildMemoryPrompt("project", "", transcript, 3000)

    expect(prompt).toContain("(vacía)")
    expect(prompt).not.toContain("mensaje 7")
    expect(prompt).toContain("mensaje 19")
  })
})
