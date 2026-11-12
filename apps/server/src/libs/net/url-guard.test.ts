import { describe, expect, it } from "vitest"
import { checkUrl, isPrivateHost } from "@/libs/net/url-guard"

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
    expect(checkUrl("https://[::ffff:127.0.0.1]/", false)).toMatch(/públicos/)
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
      "[::ffff:7f00:1]",
      "[::7f00:1]",
      "::127.0.0.1",
      "64:ff9b::7f00:1",
      "64:ff9b::169.254.169.254",
      "2002:a9fe:a9fe::",
      "2001:db8::1",
      "fec0::1",
      "ff02::1",
      "fe80::1%eth0",
      "1::2::3",
      "198.18.0.1",
      "192.0.0.170",
      "203.0.113.5",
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
      "2606:4700::1",
      "::ffff:8.8.8.8",
      "64:ff9b::808:808",
      "2002:808:808::"
    ]) {
      expect(isPrivateHost(host), host).toBe(false)
    }
  })
})
