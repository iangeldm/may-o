import {
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync
} from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import { usesApplyPatch } from "../registry"
import { workTools } from "../work-tools"
import { applyHunks, parsePatch } from "./patch"
import { ReadTracker } from "./read-tracker"

/* apply_patch: el formato de Codex, de verdad, en una carpeta temporal. */

const root = mkdtempSync(path.join(os.tmpdir(), "mayo-patch-"))
const at = (...parts: string[]) => path.join(root, ...parts)
afterAll(() => rmSync(root, { recursive: true, force: true }))

const patch = (...lines: string[]) =>
  ["*** Begin Patch", ...lines, "*** End Patch"].join("\n")

describe("parsePatch", () => {
  it("lee crear, cambiar con renombre y borrar", () => {
    const ops = parsePatch(
      patch(
        "*** Add File: nuevo.txt",
        "+hola",
        "+mundo",
        "*** Update File: a.ts",
        "*** Move to: b.ts",
        "@@ function uno() {",
        " const x = 1",
        "-return x",
        "+return x + 1",
        "*** Delete File: viejo.txt"
      )
    )
    expect(ops).toEqual([
      { kind: "add", path: "nuevo.txt", content: "hola\nmundo\n" },
      {
        kind: "update",
        path: "a.ts",
        moveTo: "b.ts",
        hunks: [
          {
            anchor: "function uno() {",
            oldLines: ["const x = 1", "return x"],
            newLines: ["const x = 1", "return x + 1"],
            atEnd: false
          }
        ]
      },
      { kind: "delete", path: "viejo.txt" }
    ])
  })

  it("acepta el heredoc de bash y CRLF", () => {
    const text = `<<'EOF'\r\n${patch("*** Delete File: x")}\r\nEOF`
    expect(parsePatch(text)).toEqual([{ kind: "delete", path: "x" }])
  })

  it("explica lo que está mal", () => {
    expect(() => parsePatch("hola")).toThrow(/Begin Patch/)
    expect(() => parsePatch("*** Begin Patch\n*** Add File: a")).toThrow(
      /End Patch/
    )
    expect(() => parsePatch(patch("*** Add File: a", "sin más"))).toThrow(
      /«\+»/
    )
    expect(() => parsePatch(patch("*** Update File: a"))).toThrow(
      /no trae cambios/
    )
    expect(() => parsePatch(patch("cualquier cosa"))).toThrow(/esperaba/)
  })
})

describe("applyHunks", () => {
  const text = "uno\ndos\ntres\ndos\ncuatro\n"
  const hunk = (old: string[], next: string[], extra = {}) => ({
    oldLines: old,
    newLines: next,
    atEnd: false,
    ...extra
  })

  it("cambia en orden, tras el ancla y conserva el salto final", () => {
    expect(applyHunks(text, [hunk(["dos"], ["2"])], "f")).toBe(
      "uno\n2\ntres\ndos\ncuatro\n"
    )
    expect(
      applyHunks(text, [hunk(["dos"], ["2"], { anchor: "tres" })], "f")
    ).toBe("uno\ndos\ntres\n2\ncuatro\n")
    expect(
      applyHunks(text, [hunk(["dos"], ["A"]), hunk(["dos"], ["B"])], "f")
    ).toBe("uno\nA\ntres\nB\ncuatro\n")
    expect(applyHunks("a\nb", [hunk(["b"], ["c"])], "f")).toBe("a\nc")
  })

  it("tolera espacios y comillas tipográficas, y agrega al final", () => {
    expect(
      applyHunks("  x = “hola”  \n", [hunk(['x = "hola"'], ["x = 1"])], "f")
    ).toBe("x = 1\n")
    expect(applyHunks("a\n", [hunk([], ["b"])], "f")).toBe("a\nb\n")
    expect(
      applyHunks("a\nb\na\n", [hunk(["a"], ["z"], { atEnd: true })], "f")
    ).toBe("a\nb\nz\n")
  })

  it("dice qué no encontró", () => {
    expect(() => applyHunks(text, [hunk(["cinco"], ["5"])], "f.ts")).toThrow(
      /«f\.ts», bloque 1: no encontré/
    )
  })
})

describe("apply_patch", () => {
  const tools = () => {
    const tracker = new ReadTracker()
    const set = workTools({
      workspace: root,
      mode: "auto",
      allowed: new Set(),
      tracker
    })
    return { set, tracker }
  }
  const call = (set: ReturnType<typeof workTools>, input: object) =>
    (
      set.apply_patch?.execute as (
        input: object,
        options: object
      ) => Promise<Record<string, unknown>>
    )(input, { toolCallId: "t1", messages: [] })
  const asks = (set: ReturnType<typeof workTools>, input: object) =>
    (set.apply_patch?.needsApproval as (input: object) => boolean)(input)

  it("crea, cambia (con CRLF) y renombra en un solo parche", async () => {
    writeFileSync(at("a.ts"), "const a = 1\r\nexport { a }\r\n")
    writeFileSync(at("viejo.ts"), "uno\ndos\n")
    const { set, tracker } = tools()
    await tracker.remember(at("a.ts"))
    await tracker.remember(at("viejo.ts"))
    const result = await call(set, {
      patch: patch(
        "*** Add File: src/nuevo.ts",
        "+export const n = 0",
        "*** Update File: a.ts",
        "@@",
        "-const a = 1",
        "+const a = 2",
        "*** Update File: viejo.ts",
        "*** Move to: nuevo-nombre.ts",
        "@@",
        " uno",
        "-dos",
        "+2"
      )
    })
    expect(readFileSync(at("src", "nuevo.ts"), "utf8")).toBe(
      "export const n = 0\n"
    )
    expect(readFileSync(at("a.ts"), "utf8")).toBe(
      "const a = 2\r\nexport { a }\r\n"
    )
    expect(existsSync(at("viejo.ts"))).toBe(false)
    expect(readFileSync(at("nuevo-nombre.ts"), "utf8")).toBe("uno\n2\n")
    expect(result.additions).toBe(3)
    expect(result.deletions).toBe(2)
    expect(result.diff).toContain("+const a = 2")
    expect(result.files).toEqual([
      expect.objectContaining({ action: "add", path: at("src", "nuevo.ts") }),
      expect.objectContaining({ action: "update", path: at("a.ts") }),
      expect.objectContaining({
        action: "update",
        path: at("nuevo-nombre.ts"),
        movedFrom: at("viejo.ts")
      })
    ])
  })

  it("si un bloque no encaja no escribe nada", async () => {
    writeFileSync(at("b.ts"), "b\n")
    const { set, tracker } = tools()
    await tracker.remember(at("b.ts"))
    await expect(
      call(set, {
        patch: patch(
          "*** Add File: no-debe-existir.ts",
          "+x",
          "*** Update File: b.ts",
          "@@",
          "-no está",
          "+y"
        )
      })
    ).rejects.toThrow(/no encontré/)
    expect(existsSync(at("no-debe-existir.ts"))).toBe(false)
    expect(readFileSync(at("b.ts"), "utf8")).toBe("b\n")
  })

  it("pide leer antes de cambiar y no pisa archivos", async () => {
    writeFileSync(at("c.ts"), "c\n")
    const { set } = tools()
    await expect(
      call(set, {
        patch: patch("*** Update File: c.ts", "@@", "-c", "+d")
      })
    ).rejects.toThrow(/fs_read/)
    await expect(
      call(set, { patch: patch("*** Add File: c.ts", "+otra") })
    ).rejects.toThrow(/ya existe/)
  })

  it("borrar siempre pide permiso; crear dentro de la carpeta no", () => {
    const { set } = tools()
    expect(asks(set, { patch: patch("*** Add File: d.ts", "+d") })).toBe(false)
    expect(asks(set, { patch: patch("*** Delete File: c.ts") })).toBe(true)
  })
})

describe("usesApplyPatch", () => {
  it("GPT-5 y Codex sí; GPT-4, gpt-oss y el resto no", () => {
    expect(usesApplyPatch("openai:gpt-5.1")).toBe(true)
    expect(usesApplyPatch("openrouter:openai/gpt-5-codex")).toBe(true)
    expect(usesApplyPatch("openai:gpt-4.1")).toBe(false)
    expect(usesApplyPatch("openrouter:openai/gpt-oss-120b")).toBe(false)
    expect(usesApplyPatch("anthropic:claude-sonnet-5-5")).toBe(false)
  })
})
