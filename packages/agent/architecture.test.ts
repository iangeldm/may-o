import { readFileSync, readdirSync, statSync } from "node:fs"
import { join, relative } from "node:path"
import { describe, expect, it } from "vitest"

/*
 * Las reglas de AGENTS.md, revisadas en todos los archivos (ESLint ve lo
 * mismo, pero un archivo nuevo sin lint no se escapa de aquí).
 */

const ROOT = import.meta.dirname
const IMPORT = /(?:from|import)\s*\(?\s*"([^"]+)"/g
const FACES = /^(next|react|react-dom|electron|server-only|express)(\/|$)/

function filesIn(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) return filesIn(path)
    return /\.tsx?$/.test(name) ? [path] : []
  })
}

function packagesOf(file: string): string[] {
  const text = readFileSync(file, "utf8")
  return [...text.matchAll(IMPORT)]
    .map(([, spec]) => spec)
    .filter((spec) => !spec.startsWith("."))
}

function problems(dir: string, forbidden: (spec: string) => boolean) {
  return filesIn(join(ROOT, dir)).flatMap((file) =>
    packagesOf(file)
      .filter(forbidden)
      .map((spec) => `${relative(ROOT, file)} → ${spec}`)
  )
}

// Los imports relativos que salen de la carpeta del archivo ("../algo").
function escapes(dir: string) {
  return filesIn(join(ROOT, dir)).flatMap((file) =>
    [...readFileSync(file, "utf8").matchAll(IMPORT)]
      .map(([, spec]) => spec)
      .filter((spec) => spec.startsWith("../"))
      .map((spec) => `${relative(ROOT, file)} → ${spec}`)
  )
}

describe("arquitectura", () => {
  it("el motor no importa caras", () => {
    expect(problems("src", (spec) => FACES.test(spec))).toEqual([])
  })

  it("el protocolo solo usa zod (corre también en el navegador)", () => {
    const found = problems(
      "src/protocol",
      (spec) => spec !== "zod" && spec !== "vitest"
    )
    // wire.ts usa Buffer (solo Node): por eso es una subruta aparte.
    expect(found).toEqual([])
  })

  it("@may-o/agent/commands no usa Node (corre en las páginas)", () => {
    const files = [
      "src/commands.ts",
      "src/permissions/command-policy.ts",
      "src/permissions/command-split.ts"
    ]
    const found = files.flatMap((file) =>
      packagesOf(join(ROOT, file)).map((spec) => `${file} → ${spec}`)
    )
    expect(found).toEqual([])
  })

  it("el protocolo no depende del resto del motor", () => {
    expect(escapes("src/protocol")).toEqual([])
  })

  it("solo src/platform mira el sistema (regla 6)", () => {
    // command-split corre en el navegador y no puede importar platform.
    const allowed =
      /^src[\\/](platform[\\/]|permissions[\\/]command-split\.ts$)/
    const found = filesIn(join(ROOT, "src"))
      .map((file) => relative(ROOT, file))
      .filter((file) => !file.endsWith(".test.ts") && !allowed.test(file))
      .filter((file) =>
        /process\.platform/.test(readFileSync(join(ROOT, file), "utf8"))
      )
    expect(found).toEqual([])
  })
})
