// Copiado de may-o/src/features/projects/libs/file-types.test.ts (scripts/sync-shared.mjs). No editar aquí.
import { describe, expect, it } from "vitest"
import { documentKind } from "./file-types"

describe("documentKind", () => {
  it("reconoce PDF y texto por la extensión", () => {
    expect(documentKind("Informe.PDF")).toBe("pdf")
    expect(documentKind("notas.md")).toBe("text")
    expect(documentKind("app.tsx")).toBe("text")
  })

  it("rechaza lo que no se puede leer", () => {
    expect(documentKind("foto.png")).toBeNull()
    expect(documentKind("sin-extension")).toBeNull()
  })
})
