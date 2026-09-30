import { describe, expect, it } from "vitest"
import { settingsFromParams, settingsUrl } from "./settings-url"

describe("settingsUrl / settingsFromParams", () => {
  it("ida y vuelta con el aviso de un conector", () => {
    const url = settingsUrl({
      tab: "connectors",
      scope: "mine",
      notice: { connected: "Notion" }
    })
    expect(url).toBe("/chat?settings=connectors&scope=mine&connected=Notion")
    const params = new URL(url, "http://x").searchParams
    expect(settingsFromParams(params)).toEqual({
      tab: "connectors",
      scope: "mine",
      notice: { connected: "Notion", error: undefined }
    })
  })

  it("una sección que no existe deja Configuración cerrada", () => {
    const params = new URLSearchParams("settings=nada&scope=discover")
    expect(settingsFromParams(params)).toEqual({
      tab: null,
      scope: "discover",
      notice: undefined
    })
  })
})
