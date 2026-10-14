// Copiado de may-o/src/features/tools/libs/connection-status.test.ts (scripts/sync-shared.mjs). No editar aquí.
import { describe, expect, it } from "vitest"
import { connectionStatus } from "./connection-status"

const base = { enabled: true, needsLogin: false, lastError: null }

describe("connectionStatus", () => {
  it("conectada en verde", () => {
    expect(connectionStatus(base)).toEqual({
      tone: "success",
      label: "Conectada"
    })
  })

  it("falta iniciar sesión en ámbar, antes que un error viejo", () => {
    expect(
      connectionStatus({ ...base, needsLogin: true, lastError: "x" }).tone
    ).toBe("warning")
  })

  it("con error en rojo", () => {
    expect(connectionStatus({ ...base, lastError: "falló" }).tone).toBe(
      "danger"
    )
  })

  it("apagada no destaca", () => {
    expect(connectionStatus({ ...base, enabled: false }).tone).toBe("neutral")
  })
})
