import { describe, expect, it } from "vitest"
import { CHUNK_SIZE, type Keyring, chunked } from "./secrets"

/** Un llavero que, como el de Windows, rechaza entradas de más de 1280 caracteres. */
function strictRing() {
  const store = new Map<string, string>()
  const ring: Keyring = {
    get: (name) => store.get(name) ?? null,
    set: (name, value) => {
      if (value.length > 1280) throw new Error("longer than the platform limit")
      store.set(name, value)
    },
    delete: (name) => void store.delete(name)
  }
  return { ring, store }
}

describe("llavero con valores largos", () => {
  it("guarda y lee un valor corto tal cual", () => {
    const { ring, store } = strictRing()
    const keyring = chunked(ring)
    keyring.set("a", "corto")
    expect(keyring.get("a")).toBe("corto")
    expect(store.size).toBe(1)
  })

  it("parte y une una sesión más larga que el límite", () => {
    const { ring } = strictRing()
    const keyring = chunked(ring)
    const value = "x".repeat(6000) + "fin"
    keyring.set("session", value)
    expect(keyring.get("session")).toBe(value)
  })

  it("al sobrescribir o borrar no deja pedazos sueltos", () => {
    const { ring, store } = strictRing()
    const keyring = chunked(ring)
    keyring.set("s", "y".repeat(CHUNK_SIZE * 3))
    keyring.set("s", "corto")
    expect(store.size).toBe(1)
    keyring.set("s", "z".repeat(CHUNK_SIZE * 2))
    keyring.delete("s")
    expect(store.size).toBe(0)
    expect(keyring.get("s")).toBeNull()
  })

  it("si falta un pedazo devuelve null en vez de un valor roto", () => {
    const { ring, store } = strictRing()
    const keyring = chunked(ring)
    keyring.set("s", "w".repeat(CHUNK_SIZE * 2))
    store.delete("s#1")
    expect(keyring.get("s")).toBeNull()
  })
})
