import { describe, expect, it } from "vitest"
import {
  COMMAND_PATTERN,
  commandQuery,
  normalizeCommand,
  parseCommand
} from "@/libs/commands"

describe("parseCommand", () => {
  it("separa el comando del resto", () => {
    expect(parseCommand("/resumir este texto")).toEqual({
      command: "resumir",
      rest: "este texto"
    })
    expect(parseCommand("/traducir\nhola\nmundo")).toEqual({
      command: "traducir",
      rest: "hola\nmundo"
    })
  })

  it("acepta el comando solo", () => {
    expect(parseCommand("/redactar")).toEqual({ command: "redactar", rest: "" })
  })

  it("no ve comandos donde no los hay", () => {
    expect(parseCommand("hola /resumir")).toBeNull()
    expect(parseCommand("/Mayúsculas")).toBeNull()
    expect(parseCommand("/")).toBeNull()
  })
})

describe("commandQuery", () => {
  it("devuelve lo escrito mientras es solo el comando", () => {
    expect(commandQuery("/")).toBe("")
    expect(commandQuery("/res")).toBe("res")
    expect(commandQuery("/res algo")).toBeNull()
    expect(commandQuery("hola")).toBeNull()
  })
})

describe("normalizeCommand", () => {
  it("quita la barra, los espacios y las mayúsculas", () => {
    expect(normalizeCommand("  /Resumir ")).toBe("resumir")
    expect(normalizeCommand("   ")).toBeNull()
  })

  it("el patrón acepta solo comandos válidos", () => {
    expect(COMMAND_PATTERN.test("mi-comando2")).toBe(true)
    expect(COMMAND_PATTERN.test("a")).toBe(false)
    expect(COMMAND_PATTERN.test("con espacio")).toBe(false)
  })
})
