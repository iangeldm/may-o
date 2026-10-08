import { describe, expect, it } from "vitest"
import { isServerRoute } from "./api"

describe("isServerRoute", () => {
  it("manda a May-O Server lo que ya sirve", () => {
    expect(isServerRoute("/api/chat")).toBe(true)
    expect(isServerRoute("/api/models")).toBe(true)
    expect(isServerRoute("/api/projects/abc/files")).toBe(true)
  })

  it("deja en la web extensiones y conectores", () => {
    expect(isServerRoute("/api/app/getPlugins")).toBe(false)
    expect(isServerRoute("/api/mcp/oauth/finish")).toBe(false)
  })
})
