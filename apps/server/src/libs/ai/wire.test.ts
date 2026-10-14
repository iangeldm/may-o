import { describe, expect, it } from "vitest"
import { fromWire, toWire } from "./wire"

describe("wire", () => {
  it("rehace bytes, direcciones, fechas y errores después de pasar por JSON", () => {
    const value = {
      prompt: [
        { type: "file", data: new Uint8Array([1, 2, 3]), mediaType: "x" },
        { type: "file", data: new URL("https://ejemplo.co/a.png") }
      ],
      timestamp: new Date("2026-10-08T00:00:00.000Z"),
      error: new Error("falló"),
      sinValor: undefined
    }
    const back = fromWire(JSON.parse(JSON.stringify(toWire(value)))) as {
      prompt: { data: unknown }[]
      timestamp: Date
      error: Error
    }
    expect(back.prompt[0].data).toEqual(new Uint8Array([1, 2, 3]))
    expect(String(back.prompt[1].data)).toBe("https://ejemplo.co/a.png")
    expect(back.timestamp.toISOString()).toBe("2026-10-08T00:00:00.000Z")
    expect(back.error.message).toBe("falló")
    expect(back).not.toHaveProperty("sinValor")
  })
})
