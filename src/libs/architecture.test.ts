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
// Lo que el motor del agente (src/agent) nunca importa.
const FACES = /^(next|react|react-dom|electron|server-only)(\/|$)/
const FEATURES = readdirSync(join(SRC, "features"))

// Lo que importa cada archivo, como ruta dentro de `src` ("features/chat/...").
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

// Los paquetes (no rutas) que importa un archivo.
function packagesOf(file: string): string[] {
  const text = readFileSync(file, "utf8")
  return [...text.matchAll(IMPORT)]
    .map(([, spec]) => spec)
    .filter((spec) => !spec.startsWith(".") && !spec.startsWith("@/"))
}

function filesIn(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) return filesIn(path)
    return /\.tsx?$/.test(name) ? [path] : []
  })
}

// Otra feature solo se usa por su puerta: index, server o una acción.
function isDoor(target: string) {
  return /^features\/[^/]+(\/server|\/actions\/.+)?$/.test(target)
}

describe("arquitectura", () => {
  it("una feature usa otra solo por su puerta", () => {
    const problems = FEATURES.flatMap((feature) =>
      filesIn(join(SRC, "features", feature)).flatMap((file) =>
        importsOf(file)
          .filter(
            (target) =>
              target.startsWith("features/") &&
              target.split("/")[1] !== feature &&
              !isDoor(target)
          )
          .map((target) => `${relative(SRC, file)} → ${target}`)
      )
    )
    expect(problems).toEqual([])
  })

  it("la base no importa features", () => {
    const problems = BASE.flatMap((folder) =>
      filesIn(join(SRC, folder)).flatMap((file) =>
        importsOf(file)
          .filter((target) => /^features(\/|$)/.test(target))
          .map((target) => `${relative(SRC, file)} → ${target}`)
      )
    )
    expect(problems).toEqual([])
  })

  it("la batalla no usa skills, herramientas, proyectos ni extensiones", () => {
    // Solo toma el marco (AppShell).
    const featureProblems = filesIn(join(SRC, "features", "battle-ai")).flatMap(
      (file) =>
        importsOf(file)
          .filter(
            (target) =>
              target.startsWith("features/") &&
              !target.startsWith("features/battle-ai") &&
              target !== "features/shell"
          )
          .map((target) => `${relative(ROOT, file)} → ${target}`)
    )
    expect(featureProblems).toEqual([])
    // La ruta de la batalla vive en May-O Server (BattleService, aislado igual).
  })

  it("el motor del agente no importa caras ni features", () => {
    const problems = filesIn(join(SRC, "agent")).flatMap((file) => [
      ...importsOf(file)
        .filter((target) => /^(features|components|hooks)(\/|$)/.test(target))
        .map((target) => `${relative(SRC, file)} → ${target}`),
      ...packagesOf(file)
        .filter((spec) => FACES.test(spec))
        .map((spec) => `${relative(SRC, file)} → ${spec}`)
    ])
    expect(problems).toEqual([])
  })
})
