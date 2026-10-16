import { describe, expect, it } from "vitest"
import {
  hashDeviceCode,
  newDeviceCode,
  newUserCode,
  normalizeUserCode
} from "./device-code"

describe("códigos de dispositivo", () => {
  it("el código de la persona se lee sin ambigüedades", () => {
    for (let index = 0; index < 50; index++) {
      expect(newUserCode()).toMatch(/^[A-HJKMNP-Z2-9]{4}-[A-HJKMNP-Z2-9]{4}$/)
    }
  })

  it("acepta el código escrito de cualquier forma", () => {
    expect(normalizeUserCode("abcd efgh")).toBe("ABCD-EFGH")
    expect(normalizeUserCode("ABCD-EFGH")).toBe("ABCD-EFGH")
    expect(normalizeUserCode("abc")).toBeNull()
    // 0 y 1 no están en el alfabeto.
    expect(normalizeUserCode("ABCD-EF01")).toBeNull()
  })

  it("el secreto de la terminal llega solo como hash", () => {
    const code = newDeviceCode()
    expect(code.length).toBeGreaterThanOrEqual(43)
    expect(hashDeviceCode(code)).toMatch(/^[0-9a-f]{64}$/)
    expect(hashDeviceCode(code)).toBe(hashDeviceCode(code))
  })
})
