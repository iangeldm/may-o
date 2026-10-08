import { describe, expect, it } from "vitest"
import { checkUrl } from "@/libs/net/url-guard"
import { CONNECTORS, CONNECTOR_GROUPS } from "./catalog"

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
