import type { Tool } from "ai"
import { describe, expect, it } from "vitest"
import { buildSkillsPrompt } from "./skill-prompt"
import { skillTools } from "./skill-tools"

// Ejecuta una herramienta sin el resto del AI SDK.
const run = (item: Tool, input: unknown) =>
  (item.execute as (input: unknown, options: unknown) => Promise<unknown>)(
    input,
    { toolCallId: "1", messages: [] }
  )
const facturas = {
  name: "Facturas",
  description: "Junta facturas. Úsala cuando pidan facturas.",
  instructions: "## Proceso\n1. Lee references/proveedores.md",
  command: "facturas",
  files: [{ path: "references/proveedores.md", content: "Claro: NIT 800" }]
}

describe("skillTools", () => {
  it("load_skill lista los archivos y read_skill_file los lee", async () => {
    const tools = skillTools([facturas])
    const loaded = await run(tools.load_skill, { name: "facturas" })
    expect(loaded).toMatchObject({ archivos: ["references/proveedores.md"] })
    const file = await run(tools.read_skill_file, {
      skill: "Facturas",
      path: "references/proveedores.md"
    })
    expect(file).toEqual({
      path: "references/proveedores.md",
      content: "Claro: NIT 800"
    })
    const missing = await run(tools.read_skill_file, {
      skill: "Facturas",
      path: "references/otra.md"
    })
    expect(missing).toMatchObject({
      error: expect.stringContaining("no tiene")
    })
  })

  it("sin archivos no ofrece read_skill_file; la forzada también se carga", () => {
    const plain = { ...facturas, files: [] }
    expect(Object.keys(skillTools([plain]))).toEqual(["load_skill"])
    expect(Object.keys(skillTools([], facturas))).toEqual([
      "load_skill",
      "read_skill_file"
    ])
  })
})

describe("buildSkillsPrompt", () => {
  it("marca las guías en el índice y en la forzada", () => {
    expect(buildSkillsPrompt([facturas], null, true)).toContain("(+1 guías)")
    expect(buildSkillsPrompt([], facturas, true)).toContain(
      "references/proveedores.md"
    )
  })
})
