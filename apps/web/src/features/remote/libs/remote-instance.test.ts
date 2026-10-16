import { describe, expect, it } from "vitest"
import { blockedByBrowser, normalizeRemoteUrl } from "./remote-instance"

describe("normalizeRemoteUrl", () => {
  it("quita la barra y /v1", () => {
    expect(normalizeRemoteUrl("https://mayo.example.com/")).toBe(
      "https://mayo.example.com"
    )
    expect(normalizeRemoteUrl(" https://x.com/v1/ ")).toBe("https://x.com")
    expect(normalizeRemoteUrl("http://127.0.0.1:4747")).toBe(
      "http://127.0.0.1:4747"
    )
  })

  it("rechaza lo que no es una dirección http(s) limpia", () => {
    expect(normalizeRemoteUrl("")).toBeNull()
    expect(normalizeRemoteUrl("ftp://x.com")).toBeNull()
    expect(normalizeRemoteUrl("https://u:p@x.com")).toBeNull()
    expect(normalizeRemoteUrl("https://x.com/?a=1")).toBeNull()
    expect(normalizeRemoteUrl("no es una url")).toBeNull()
  })
})

describe("blockedByBrowser", () => {
  it("desde https, un http de otra máquina lo bloquea el navegador", () => {
    expect(blockedByBrowser("http://192.168.1.5:4747", "https:")).toBe(true)
    expect(blockedByBrowser("http://mi-pc.local", "https:")).toBe(true)
  })

  it("este equipo y https pasan", () => {
    expect(blockedByBrowser("http://127.0.0.1:4747", "https:")).toBe(false)
    expect(blockedByBrowser("http://localhost:4747", "https:")).toBe(false)
    expect(blockedByBrowser("https://mayo.example.com", "https:")).toBe(false)
    expect(blockedByBrowser("http://192.168.1.5:4747", "http:")).toBe(false)
  })
})
