// Copiado de may-o/src/libs/mcp/url-guard.test.ts (scripts/sync-shared.mjs). No editar aquí.
import { describe, expect, it } from "vitest"
import { checkUrl, isPrivateHost } from "@/libs/mcp/url-guard"

describe("checkUrl", () => {
  it("acepta servidores públicos por HTTPS", () => {
    expect(checkUrl("https://mcp.deepwiki.com/mcp", false)).toBeNull()
  })

  it("rechaza HTTP, locales y direcciones rotas", () => {
    expect(checkUrl("http://example.com", false)).toMatch(/https/)
    expect(checkUrl("https://localhost:3000", false)).toMatch(/públicos/)
    expect(checkUrl("https://169.254.169.254/latest", false)).toMatch(
      /públicos/
    )
    expect(checkUrl("no es url", false)).toMatch(/válida/)
    expect(checkUrl("ftp://example.com", false)).toMatch(/https/)
    expect(checkUrl("https://user:pw@example.com", false)).toMatch(/usuario/)
  })

  it("con modelos locales permite HTTP y la red local", () => {
    expect(checkUrl("http://localhost:8080/mcp", true)).toBeNull()
  })
})

describe("isPrivateHost", () => {
  it("reconoce IPs y nombres internos", () => {
    for (const host of [
      "127.0.0.1",
      "10.0.0.5",
      "172.20.1.1",
      "192.168.1.10",
      "100.64.0.1",
      "0.0.0.0",
      "[::1]",
      "fd00::1",
      "fe80::1",
      "::ffff:127.0.0.1",
      "2130706433",
      "printer.local",
      "db.internal"
    ]) {
      expect(isPrivateHost(host), host).toBe(true)
    }
  })

  it("deja pasar los públicos", () => {
    for (const host of [
      "8.8.8.8",
      "172.32.0.1",
      "example.com",
      "2606:4700::1"
    ]) {
      expect(isPrivateHost(host), host).toBe(false)
    }
  })
})
