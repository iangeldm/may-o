import { describe, expect, it } from "vitest"
import { canAllowAlways, describeWorkTool } from "./work-labels"

describe("work-labels", () => {
  it("cuenta los pasos como una persona", () => {
    expect(
      describeWorkTool("fs_mkdir", { path: "C:\\x\\Facturas" })?.label
    ).toBe("Creó la carpeta Facturas")
    expect(describeWorkTool("fs_delete", { path: "Facturas" })?.intent).toBe(
      "borrar Facturas"
    )
    expect(describeWorkTool("read_url", {})).toBeNull()
  })

  it("«Sí, siempre» solo para comandos que no son peligrosos", () => {
    expect(canAllowAlways("sh_run", { command: "npm install" })).toBe(true)
    expect(canAllowAlways("sh_run", { command: "rm -rf x" })).toBe(false)
    expect(canAllowAlways("fs_delete", { path: "x" })).toBe(false)
    expect(canAllowAlways("gmail__send", {})).toBe(true)
  })
})
