// Copiado de may-o/src/features/tools/libs/tool-names.test.ts (scripts/sync-shared.mjs). No editar aquí.
import { describe, expect, it } from "vitest"
import { requiresApproval, toolKey, toolLabel } from "./tool-names"

describe("toolKey", () => {
  it("une conexión y herramienta con nombres seguros", () => {
    expect(toolKey("Mi Servidor", "search.docs")).toBe(
      "mi_servidor__search_docs"
    )
    expect(toolKey("Café", "leer")).toBe("cafe__leer")
  })

  it("no pasa de 64 caracteres", () => {
    expect(toolKey("x".repeat(80), "y".repeat(80)).length).toBeLessThanOrEqual(
      64
    )
  })
})

describe("toolLabel", () => {
  it("muestra las de May-O con su texto", () => {
    expect(toolLabel("read_url")).toBe("Leyó una página")
  })

  it("muestra las MCP con el nombre de su conexión", () => {
    expect(
      toolLabel("deepwiki__ask_question", [
        { key: "deepwiki", name: "DeepWiki" }
      ])
    ).toBe("DeepWiki · ask_question")
    expect(toolLabel("otra__cosa")).toBe("otra · cosa")
  })
})

describe("requiresApproval", () => {
  it("en modo writes solo pregunta por las que no son de lectura", () => {
    expect(
      requiresApproval({ mode: "writes", readOnly: true, allowed: false })
    ).toBe(false)
    expect(
      requiresApproval({ mode: "writes", readOnly: false, allowed: false })
    ).toBe(true)
  })

  it("en modo always pregunta aunque solo lea", () => {
    expect(
      requiresApproval({ mode: "always", readOnly: true, allowed: false })
    ).toBe(true)
  })

  it("en modo never no pregunta", () => {
    expect(
      requiresApproval({ mode: "never", readOnly: false, allowed: false })
    ).toBe(false)
  })

  it("una herramienta permitida siempre no pregunta", () => {
    expect(
      requiresApproval({ mode: "always", readOnly: false, allowed: true })
    ).toBe(false)
  })
})
