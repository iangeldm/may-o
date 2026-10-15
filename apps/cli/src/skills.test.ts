import { existsSync, mkdtempSync, rmSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import { skillsCommand } from "./skills"

const roots: string[] = []
afterAll(() => {
  for (const root of roots) rmSync(root, { recursive: true, force: true })
})

const SKILL = `---
name: pdf
description: Lee PDF. Úsala cuando compartan un PDF.
license: MIT
---
Corre scripts/leer.py.`

/** Un repo falso «acme/skills» con una skill que trae un script. */
function setup(sha = "abc1234") {
  const data = mkdtempSync(path.join(os.tmpdir(), "mayo-skills-cli-"))
  roots.push(data)
  const files: Record<string, string> = {
    "skills/pdf/SKILL.md": SKILL,
    "skills/pdf/scripts/leer.py": "print('pdf')"
  }
  const fake = (async (input: string | URL) => {
    const url = String(input)
    if (url.includes("/commits/")) {
      return new Response(JSON.stringify({ sha }))
    }
    if (url.includes("/git/trees/")) {
      return new Response(
        JSON.stringify({
          tree: Object.entries(files).map(([file, text]) => ({
            path: file,
            type: "blob",
            size: text.length
          }))
        })
      )
    }
    const file = url.split(`/${sha}/`)[1]
    return file && files[file] !== undefined
      ? new Response(files[file])
      : new Response("no", { status: 404 })
  }) as typeof fetch
  const lines: string[] = []
  const errors: string[] = []
  const run = (
    args: string[],
    extra: { yes?: boolean; answer?: boolean } = {}
  ) =>
    skillsCommand(args, {
      dataDir: data,
      fetch: fake,
      yes: extra.yes,
      confirm: async () => extra.answer ?? false,
      out: (text) => lines.push(text),
      err: (text) => errors.push(text)
    })
  return { data, run, lines, errors }
}

describe("mayo skills", () => {
  it("browse lista las skills del repo", async () => {
    const { run, lines } = setup()
    expect(await run(["browse", "acme/skills"])).toBe(0)
    expect(lines.join("\n")).toMatch(/pdf\s+acme\/skills\/skills\/pdf/)
  })

  it("install muestra la revisión y no instala si no confirmas", async () => {
    const { data, run, lines, errors } = setup()
    expect(await run(["install", "acme/skills/skills/pdf"])).toBe(1)
    expect(lines.join("\n")).toMatch(/Revisión: precaución/)
    expect(errors.join("\n")).toMatch(/No instalada/)
    expect(existsSync(path.join(data, "skills", "pdf"))).toBe(false)
  })

  it("install con confirmación, luego list, update y remove", async () => {
    const { data, run, lines } = setup()
    expect(
      await run(["install", "acme/skills/skills/pdf"], { answer: true })
    ).toBe(0)
    expect(
      existsSync(path.join(data, "skills", "pdf", "scripts", "leer.py"))
    ).toBe(true)

    lines.length = 0
    expect(await run([])).toBe(0)
    expect(lines.join("\n")).toMatch(
      /pdf\s+precaución\s+acme\/skills\/skills\/pdf@abc1234/
    )

    lines.length = 0
    expect(await run(["update"])).toBe(0)
    expect(lines).toEqual(["pdf: al día."])

    expect(await run(["remove", "pdf"])).toBe(0)
    expect(existsSync(path.join(data, "skills", "pdf"))).toBe(false)
  })

  it("--yes acepta sin preguntar", async () => {
    const { run } = setup()
    expect(
      await run(["install", "acme/skills/skills/pdf"], { yes: true })
    ).toBe(0)
  })

  it("errores claros", async () => {
    const { run, errors } = setup()
    expect(await run(["install"])).toBe(1)
    expect(await run(["remove", "nada"])).toBe(1)
    expect(await run(["install", "solo"])).toBe(1)
    expect(errors.join("\n")).toMatch(/no se instaló desde el hub/)
    expect(errors.join("\n")).toMatch(/No entiendo/)
  })
})
