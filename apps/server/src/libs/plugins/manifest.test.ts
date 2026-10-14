import { describe, expect, it } from "vitest"
import { MANIFEST_TEMPLATE, parseManifest } from "./manifest"

const VALID_YAML = `
name: Traducción
slug: traduccion
version: 1.0.0
description: Traduce textos cuidando el tono.
category: idiomas
icon: languages
skills:
  - name: Traducir
    command: traducir
    instructions: Traduce el texto al idioma pedido.
`

describe("parseManifest", () => {
  it("acepta YAML válido y completa los valores por defecto", () => {
    const result = parseManifest(VALID_YAML)
    expect("manifest" in result).toBe(true)
    if (!("manifest" in result)) return
    expect(result.manifest.skills[0].description).toBe("")
    expect(result.manifest.mcp).toEqual([])
  })

  it("acepta JSON", () => {
    const result = parseManifest(
      JSON.stringify({
        name: "DeepWiki",
        slug: "deepwiki",
        version: "1.0.0",
        description: "Pregunta por repositorios de GitHub.",
        category: "programacion",
        mcp: [{ name: "DeepWiki", url: "https://mcp.deepwiki.com/mcp" }]
      })
    )
    expect("manifest" in result).toBe(true)
  })

  it("la plantilla del editor es válida", () => {
    expect("manifest" in parseManifest(MANIFEST_TEMPLATE)).toBe(true)
  })

  it("explica cada error con su ruta", () => {
    const result = parseManifest(`
name: X
slug: Mal Slug
version: 1
description: corta
category: magia
skills:
  - name: Skill
    command: Con Espacio
    instructions: corta
`)
    expect("errors" in result).toBe(true)
    if (!("errors" in result)) return
    const text = result.errors.join("\n")
    expect(text).toContain("slug:")
    expect(text).toContain("version: usa el formato 1.0.0")
    expect(text).toContain("category:")
    expect(text).toContain("skills[0].command")
  })

  it("rechaza plugins vacíos, http y comandos repetidos", () => {
    const base = {
      name: "Plugin",
      slug: "plugin",
      version: "1.0.0",
      description: "Un plugin de prueba.",
      category: "datos"
    }
    const empty = parseManifest(JSON.stringify(base))
    expect("errors" in empty && empty.errors.join()).toContain(
      "al menos una skill"
    )

    const http = parseManifest(
      JSON.stringify({ ...base, mcp: [{ name: "X1", url: "http://x.com" }] })
    )
    expect("errors" in http && http.errors.join()).toContain("https")

    const skill = {
      name: "Uno",
      command: "uno",
      instructions: "Instrucciones."
    }
    const repeated = parseManifest(
      JSON.stringify({ ...base, skills: [skill, { ...skill, name: "Dos" }] })
    )
    expect("errors" in repeated && repeated.errors.join()).toContain(
      "mismo comando"
    )
  })

  it("acepta archivos de apoyo y rechaza rutas malas o repetidas", () => {
    const base = {
      name: "Plugin",
      slug: "plugin",
      version: "1.0.0",
      description: "Un plugin de prueba.",
      category: "datos"
    }
    const skill = (files: { path: string; content: string }[]) =>
      JSON.stringify({
        ...base,
        skills: [{ name: "Uno", instructions: "Instrucciones.", files }]
      })
    const ok = parseManifest(
      skill([{ path: "references/guia.md", content: "Criterios." }])
    )
    expect("manifest" in ok && ok.manifest.skills[0].files).toEqual([
      { path: "references/guia.md", content: "Criterios." }
    ])
    const outside = parseManifest(skill([{ path: "../x.md", content: "x" }]))
    expect("errors" in outside && outside.errors.join()).toContain(
      "skills[0].files[0].path"
    )
    const script = parseManifest(
      skill([{ path: "scripts/run.sh", content: "x" }])
    )
    expect("errors" in script).toBe(true)
    const twice = parseManifest(
      skill([
        { path: "templates/a.md", content: "a" },
        { path: "templates/a.md", content: "b" }
      ])
    )
    expect("errors" in twice && twice.errors.join()).toContain("misma ruta")
  })

  it("avisa si el formato no se puede leer", () => {
    const result = parseManifest("{ roto")
    expect("errors" in result && result.errors[0]).toContain("formato")
  })
})
