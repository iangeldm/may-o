import { describe, expect, it } from "vitest"
import { fitHistory } from "./fit-history"

const turn = (role: "user" | "assistant", chars: number) => ({
  role,
  content: "x".repeat(chars)
})

describe("fitHistory", () => {
  it("deja todo si cabe", () => {
    const result = fitHistory("hola", [turn("user", 10)], 4096)
    expect(result).toHaveLength(2)
    expect(result[0]).toEqual({ role: "system", content: "hola" })
  })

  it("quita primero los mensajes más viejos", () => {
    // 2048 - 1024 = 1024 tokens ≈ 4096 caracteres.
    const history = [
      turn("user", 3000),
      turn("assistant", 2000),
      turn("user", 1000)
    ]
    const result = fitHistory("", history, 2048)
    expect(result.slice(1).map((item) => item.content.length)).toEqual([
      2000, 1000
    ])
  })

  it("el último mensaje siempre va, recortado si hace falta", () => {
    const result = fitHistory("", [turn("user", 10_000)], 2048)
    expect(result.at(-1)?.content.length).toBe(4096)
  })

  it("recorta las instrucciones a la mitad del espacio", () => {
    const result = fitHistory("s".repeat(10_000), [], 2048)
    expect(result[0].content.length).toBe(2048)
  })
})
