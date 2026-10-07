// Copiado de may-o/src/features/plugins/libs/draft.test.ts (scripts/sync-shared.mjs). No editar aquí.
import { describe, expect, it } from "vitest"
import {
  draftToYaml,
  emptyDraft,
  emptyServer,
  slugify,
  yamlToDraft
} from "./draft"
import { parseManifest } from "./manifest"

function filledDraft() {
  const draft = emptyDraft()
  draft.name = "Traductor"
  draft.slug = "traductor"
  draft.description = "Traduce textos cuidando el tono."
  draft.category = "idiomas"
  draft.skills[0] = {
    ...draft.skills[0],
    name: "Traducir",
    command: "traducir",
    instructions: "Traduce el texto al idioma pedido."
  }
  draft.mcp = [
    {
      ...emptyServer(),
      name: "DeepL",
      url: "https://ejemplo.com/mcp",
      auth: "bearer",
      secretLabel: "Clave de DeepL",
      secret: "mi-clave-secreta"
    }
  ]
  return draft
}

describe("draftToYaml", () => {
  it("genera un manifiesto válido sin campos vacíos ni la clave", () => {
    const yaml = draftToYaml(filledDraft())

    expect("manifest" in parseManifest(yaml)).toBe(true)
    expect(yaml).not.toContain("homepage")
    expect(yaml).not.toContain("mi-clave-secreta")
    expect(yaml).toContain("secretLabel: Clave de DeepL")
  })
})

describe("yamlToDraft", () => {
  it("vuelve al mismo borrador y conserva la clave por nombre", () => {
    const draft = filledDraft()
    const result = yamlToDraft(draftToYaml(draft), draft)

    expect("draft" in result).toBe(true)
    if (!("draft" in result)) return
    expect(result.draft.skills[0].command).toBe("traducir")
    expect(result.draft.mcp[0].secret).toBe("mi-clave-secreta")
    expect(draftToYaml(result.draft)).toBe(draftToYaml(draft))
  })

  it("explica los errores de formato", () => {
    const result = yamlToDraft("name: [sin cerrar", emptyDraft())
    expect("error" in result && result.error).toContain("formato")
    expect(yamlToDraft("- solo una lista", emptyDraft())).toEqual({
      error: "El manifiesto debe ser un objeto (clave: valor)."
    })
  })
})

describe("slugify", () => {
  it("propone un slug válido desde el nombre", () => {
    expect(slugify("Tutor de Idiomas: Pro!")).toBe("tutor-de-idiomas-pro")
    expect(slugify("Café")).toBe("cafe")
  })
})
