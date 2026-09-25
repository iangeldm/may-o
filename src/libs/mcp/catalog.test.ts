import { afterEach, describe, expect, it, vi } from "vitest"
import { CONNECTORS, CONNECTOR_GROUPS } from "./catalog"
import { checkUrl } from "./url-guard"

describe("catálogo de conectores", () => {
  it("cada conector tiene una dirección pública por https", () => {
    const problems = CONNECTORS.flatMap((connector) => {
      const problem = checkUrl(connector.url, false)
      return problem ? [`${connector.id}: ${problem}`] : []
    })
    expect(problems).toEqual([])
  })

  it("no repite ids y cada uno está en un grupo conocido", () => {
    const ids = CONNECTORS.map((connector) => connector.id)
    expect(new Set(ids).size).toBe(ids.length)
    for (const connector of CONNECTORS) {
      expect(CONNECTOR_GROUPS).toContain(connector.group)
    }
  })

  it("los de clave dicen dónde conseguirla", () => {
    for (const connector of CONNECTORS.filter(
      (item) => item.auth === "bearer"
    )) {
      expect(connector.keyUrl, connector.id).toBeTruthy()
    }
  })
})

describe("availableConnectors", () => {
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.resetModules()
  })

  it("sin variables no ofrece Google ni Slack", async () => {
    vi.stubEnv("GOOGLE_MCP_CLIENT_ID", "")
    vi.stubEnv("SLACK_MCP_CLIENT_ID", "")
    const { availableConnectors } = await import("./oauth-clients")
    const ids = availableConnectors().map((connector) => connector.id)
    expect(ids).not.toContain("gmail")
    expect(ids).not.toContain("slack")
    expect(ids).toContain("notion")
  })

  it("con las variables de Google, ofrece Gmail y Drive", async () => {
    vi.stubEnv("GOOGLE_MCP_CLIENT_ID", "id")
    vi.stubEnv("GOOGLE_MCP_CLIENT_SECRET", "secreto")
    const { availableConnectors } = await import("./oauth-clients")
    const ids = availableConnectors().map((connector) => connector.id)
    expect(ids).toContain("gmail")
    expect(ids).toContain("google-drive")
  })
})
