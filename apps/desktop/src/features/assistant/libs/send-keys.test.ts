import { describe, expect, it } from "vitest"
import { toSendKeys } from "./send-keys"

describe("toSendKeys", () => {
  it("traduce atajos comunes", () => {
    expect(toSendKeys("ctrl+s")).toBe("^s")
    expect(toSendKeys("Ctrl + Shift + T")).toBe("^+t")
    expect(toSendKeys("alt+tab")).toBe("%{TAB}")
    expect(toSendKeys("enter")).toBe("{ENTER}")
    expect(toSendKeys("f5")).toBe("{F5}")
  })

  it("rechaza teclas desconocidas y cerrar ventanas", () => {
    expect(() => toSendKeys("win+r")).toThrow()
    expect(() => toSendKeys("ctrl+{")).toThrow()
    expect(() => toSendKeys("alt+f4")).toThrow(/pc_close_window/)
  })
})
