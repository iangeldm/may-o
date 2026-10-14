import { describe, expect, it } from "vitest"
import { normalizeRemoteUrl, validateRemoteInstance } from "./remote-instance"

const TOKEN = `mayo_${"a".repeat(43)}`

describe("instancia remota", () => {
  it("deja la dirección sin barra final ni /v1", () => {
    expect(normalizeRemoteUrl("https://mayo.ejemplo.com/v1/")).toBe(
      "https://mayo.ejemplo.com"
    )
    expect(normalizeRemoteUrl(" http://127.0.0.1:4747 ")).toBe(
      "http://127.0.0.1:4747"
    )
    expect(normalizeRemoteUrl("https://ejemplo.com/mayo/")).toBe(
      "https://ejemplo.com/mayo"
    )
  })

  it("rechaza lo que no es http(s) o lleva credenciales", () => {
    expect(normalizeRemoteUrl("ftp://ejemplo.com")).toBeNull()
    expect(normalizeRemoteUrl("https://yo:clave@ejemplo.com")).toBeNull()
    expect(normalizeRemoteUrl("https://ejemplo.com/?token=x")).toBeNull()
    expect(normalizeRemoteUrl("no es una url")).toBeNull()
  })

  it("pide un token mayo_ al agregar, y no al editar", () => {
    expect(validateRemoteInstance({ url: "https://x.com" })).toEqual({
      error: "Pega el token de tu servidor."
    })
    expect(
      validateRemoteInstance({ url: "https://x.com", token: "sk-123" })
    ).toHaveProperty("error")
    expect(
      validateRemoteInstance({ url: "https://x.com", token: TOKEN })
    ).toEqual({ url: "https://x.com", token: TOKEN, name: "x.com" })
    expect(
      validateRemoteInstance({ url: "https://x.com", name: " VPS " }, true)
    ).toEqual({ url: "https://x.com", token: null, name: "VPS" })
  })
})
