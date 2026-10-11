import { describe, expect, it } from "vitest"
import { replace } from "./replacers"

describe("replace", () => {
  it("cambia un texto exacto y único", () => {
    expect(replace("hola mundo", "mundo", "May-O")).toBe("hola May-O")
  })

  it("tolera espacios a los lados de cada línea", () => {
    const content = "function a() {\n    return 1\n}\n"
    expect(replace(content, "function a() {\nreturn 1\n}", "x")).toBe("x\n")
  })

  it("tolera otra sangría", () => {
    const content = "if (x) {\n\t\tuno()\n\t\tdos()\n}"
    expect(replace(content, "  uno()\n  dos()", "\t\ttres()")).toBe(
      "if (x) {\n\t\ttres()\n}"
    )
  })

  it("tolera escapes de más", () => {
    expect(replace('const a = "x\ny"', 'const a = "x\ny"', "b")).toBe("b")
  })

  it("encuentra un bloque por sus anclas aunque el medio difiera un poco", () => {
    const content = "start()\nconst valor = 10\nconst otro = 20\nend()"
    const find = "start()\nconst valor = 11\nconst otro = 20\nend()"
    expect(replace(content, find, "nuevo")).toBe("nuevo")
  })

  it("se niega si aparece varias veces (salvo replaceAll)", () => {
    expect(() => replace("a a", "a", "b")).toThrow(/varias veces/)
    expect(replace("a a", "a", "b", true)).toBe("b b")
  })

  it("se niega si no lo encuentra o si no cambia nada", () => {
    expect(() => replace("abc", "xyz", "q")).toThrow(/No encontré/)
    expect(() => replace("abc", "a", "a")).toThrow(/iguales/)
    expect(() => replace("abc", "", "a")).toThrow(/vacío/)
  })
})
