import { describe, expect, it } from "vitest"
import { appReturnOfState, appState, safeAppReturn } from "./app-return"

describe("vuelta a la app", () => {
  it("acepta solo los esquemas de la app", () => {
    expect(safeAppReturn("mayo://mcp-oauth")).toBe("mayo://mcp-oauth")
    expect(safeAppReturn("exp://192.168.1.2:8081/--/mcp-oauth")).not.toBeNull()
    expect(safeAppReturn("https://otro.com/robar")).toBeNull()
    expect(safeAppReturn("javascript:alert(1)")).toBeNull()
    expect(safeAppReturn(null)).toBeNull()
  })

  it("el state de la app lleva adónde volver", () => {
    const state = appState("mayo://mcp-oauth")
    expect(state.startsWith("app.")).toBe(true)
    expect(appReturnOfState(state)).toBe("mayo://mcp-oauth")
  })

  it("un state de la web no vuelve a ninguna app", () => {
    expect(appReturnOfState(crypto.randomUUID())).toBeNull()
  })

  it("no se puede colar otra dirección en el state", () => {
    const evil = Buffer.from("https://otro.com").toString("base64url")
    expect(appReturnOfState(`app.${crypto.randomUUID()}.${evil}`)).toBeNull()
  })
})
