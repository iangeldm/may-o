import { afterEach, describe, expect, it, vi } from "vitest"
import { safeAppReturn } from "@/libs/mcp/app-return"

describe("safeAppReturn", () => {
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.resetModules()
  })

  it("acepta la app y, fuera de producción, Expo Go", () => {
    expect(safeAppReturn("mayo://auth/callback")).toBe("mayo://auth/callback")
    expect(safeAppReturn("exp://192.168.1.5:8081/--/auth")).not.toBeNull()
  })

  it("rechaza otros esquemas y orígenes", () => {
    expect(safeAppReturn("https://atacante.example/cb")).toBeNull()
    expect(safeAppReturn("javascript:alert(1)")).toBeNull()
    expect(safeAppReturn("")).toBeNull()
  })

  it("en producción no vuelve a Expo Go (abriría el proyecto de otro host)", async () => {
    vi.stubEnv("NODE_ENV", "production")
    vi.resetModules()
    const fresh = await import("@/libs/mcp/app-return")
    expect(fresh.safeAppReturn("exp://atacante.example/--/x")).toBeNull()
    expect(fresh.safeAppReturn("exps://atacante.example/--/x")).toBeNull()
    expect(fresh.safeAppReturn("mayo://auth/callback")).not.toBeNull()
  })
})
