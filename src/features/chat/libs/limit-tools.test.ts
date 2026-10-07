// Copiado de may-o/src/features/chat/libs/limit-tools.test.ts (scripts/sync-shared.mjs). No editar aquí.
import { tool } from "ai"
import { describe, expect, it } from "vitest"
import { z } from "zod"
import { limitTools } from "./limit-tools"

const fake = tool({ inputSchema: z.object({}), execute: async () => ({}) })

function toolset(names: string[]) {
  return Object.fromEntries(names.map((name) => [name, fake]))
}

describe("limitTools", () => {
  it("no parte un conector: entra completo o se queda fuera", () => {
    const { tools, left } = limitTools(
      toolset([
        "artifact",
        "read_url",
        "canva__search",
        "canva__generate_design",
        "canva__export",
        "notion__search"
      ]),
      4
    )
    expect(Object.keys(tools)).toEqual([
      "artifact",
      "read_url",
      "notion__search"
    ])
    expect(left).toEqual(["canva"])
  })

  it("si todo cabe no quita nada", () => {
    const all = toolset(["artifact", "canva__a", "canva__b"])
    expect(limitTools(all, 10)).toEqual({ tools: all, left: [] })
  })
})
