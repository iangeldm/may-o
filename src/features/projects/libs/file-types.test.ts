// Copiado de may-o/src/features/projects/libs/file-types.test.ts (scripts/sync-shared.mjs). No editar aquí.
import { describe, expect, it } from "vitest"
import { documentKind, storageType } from "./file-types"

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

describe("storageType", () => {
  it("usa el tipo del bucket o texto plano", () => {
    expect(storageType("a.pdf")).toBe("application/pdf")
    expect(storageType("a.csv")).toBe("text/csv")
    expect(storageType("a.py")).toBe("text/plain")
  })
})
