// Copiado de may-o/src/libs/skill-lint.test.ts (scripts/sync-shared.mjs). No editar aquí.
import { describe, expect, it } from "vitest"
import { lintSkill } from "./skill-lint"

const GOOD = {
  name: "facturas",
  description: "Junta las facturas del mes. Úsala cuando pidan las facturas.",
  body: "## Proceso\n1. Lee references/proveedores.md\n\n## Formato de salida\nUna tabla.\n\n## Reglas\n- Nunca envíes.",
  files: ["references/proveedores.md"]
}

describe("lintSkill", () => {
  it("una skill completa no tiene avisos", () => {
    expect(lintSkill(GOOD)).toEqual([])
  })

  it("pide que la descripción diga cuándo usarla", () => {
    expect(lintSkill({ ...GOOD, description: "Facturas." })).toEqual([
      expect.stringContaining("cuándo usarla")
    ])
    expect(lintSkill({ ...GOOD, description: "" })[0]).toMatch(/Falta/)
  })

  it("avisa de secciones que faltan", () => {
    const warnings = lintSkill({
      ...GOOD,
      body: "Haz las cosas. references/proveedores.md"
    })
    expect(warnings.join(" ")).toMatch(/Proceso.*Formato de salida.*Reglas/)
  })

  it("avisa de archivos sin citar, citados que no existen y rutas malas", () => {
    const warnings = lintSkill({
      ...GOOD,
      body: `${GOOD.body}\nVer templates/informe.md`,
      files: ["references/proveedores.md", "examples/caso.md", "scripts/x.sh"]
    })
    expect(warnings).toEqual([
      expect.stringContaining("«examples/caso.md» no aparece"),
      expect.stringContaining("«scripts/x.sh» no es una ruta válida"),
      expect.stringContaining(
        "«templates/informe.md», pero ese archivo no existe"
      )
    ])
  })
})
