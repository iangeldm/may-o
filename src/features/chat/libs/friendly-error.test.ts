import { describe, expect, it } from "vitest"
import { toFriendlyError } from "./friendly-error"

// Un error como los de las APIs de los proveedores (código en `statusCode`).
function apiError(statusCode: number, message = "error") {
  return Object.assign(new Error(message), { statusCode })
}

describe("toFriendlyError", () => {
  it("reconoce una clave inválida", () => {
    expect(toFriendlyError(apiError(401))).toMatch(/clave/)
  })

  it("reconoce la falta de saldo", () => {
    expect(toFriendlyError(apiError(402))).toMatch(/saldo/)
  })

  it("reconoce el límite de uso", () => {
    expect(toFriendlyError(apiError(429))).toMatch(/límite/)
  })

  it("reconoce un servidor local apagado", () => {
    expect(toFriendlyError(new Error("fetch failed"))).toMatch(/servidor local/)
  })

  it("tiene un mensaje por defecto", () => {
    expect(toFriendlyError("algo raro")).toMatch(/no pudo responder/)
  })
})
