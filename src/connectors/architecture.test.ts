import { readFileSync, readdirSync, statSync } from "node:fs"
import { dirname, join, relative, resolve } from "node:path"
import { describe, expect, it } from "vitest"

/*
 * Las reglas de docs/arquitectura.md, revisadas en todos los archivos. ESLint
 * ve los imports con "@/"; este test también resuelve los relativos
 * ("../../otra-feature"), que ESLint no puede seguir.
 */

const ROOT = resolve(__dirname, "../..")
const SRC = join(ROOT, "src")
const BASE = ["components", "libs", "hooks", "config", "types"]
const IMPORT = /(?:from|import)\s*\(?\s*"([^"]+)"/g

/** Lo que importa cada archivo, como ruta dentro de `src` ("features/chat/..."). */
function importsOf(file: string): string[] {
  const text = readFileSync(file, "utf8")
  return [...text.matchAll(IMPORT)]
    .map(([, spec]) => {
      if (spec.startsWith("@/")) return spec.slice(2)
      if (spec.startsWith(".")) {
        return relative(SRC, resolve(dirname(file), spec)).replaceAll("\\", "/")
      }
      return null
    })
    .filter((target): target is string => target !== null)
}

function filesIn(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) return filesIn(path)
    return /\.tsx?$/.test(name) ? [path] : []
  })
}

const FEATURES = readdirSync(join(SRC, "features"))

describe("arquitectura", () => {
  it("una feature no importa otra feature ni un conector", () => {
    const problems = FEATURES.flatMap((feature) =>
      filesIn(join(SRC, "features", feature)).flatMap((file) =>
        importsOf(file)
          .filter(
            (target) =>
              target.startsWith("connectors") ||
              (target.startsWith("features/") &&
                target.split("/")[1] !== feature)
          )
          .map((target) => `${relative(SRC, file)} → ${target}`)
      )
    )
    expect(problems).toEqual([])
  })

  it("la base no importa features ni conectores", () => {
    const problems = BASE.flatMap((folder) =>
      filesIn(join(SRC, folder)).flatMap((file) =>
        importsOf(file)
          .filter((target) => /^(features|connectors)(\/|$)/.test(target))
          .map((target) => `${relative(SRC, file)} → ${target}`)
      )
    )
    expect(problems).toEqual([])
  })

  it("la batalla no usa skills, herramientas, proyectos ni extensiones", () => {
    const battleFiles = [
      ...filesIn(join(SRC, "features", "battle-ai")),
      join(ROOT, "app", "api", "battle", "route.ts")
    ]
    const problems = battleFiles.flatMap((file) =>
      importsOf(file)
        .filter(
          (target) =>
            target.startsWith("connectors") ||
            (target.startsWith("features/") &&
              target.split("/")[1] !== "battle-ai")
        )
        .map((target) => `${relative(ROOT, file)} → ${target}`)
    )
    expect(problems).toEqual([])

    // Cada modelo responde solo con el reto: sin herramientas ni contexto.
    const route = readFileSync(battleFiles.at(-1)!, "utf8")
    expect(route).not.toMatch(/\btools\s*:/)
    expect(route).not.toMatch(/buildAssistantContext|buildSystemPrompt/)
  })
})
