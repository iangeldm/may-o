import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync
} from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import { workTools } from "../work-tools"
import { type Formatter, formatFile } from "./format"
import { ReadTracker } from "./read-tracker"

/*
 * El formateador tras editar. Prettier de verdad (el del monorepo): la
 * carpeta temporal vive dentro del paquete para que Node lo encuentre.
 */

const PACKAGE = path.resolve(import.meta.dirname, "../../..")
const project = mkdtempSync(path.join(PACKAGE, ".format-test-"))
const bare = mkdtempSync(path.join(os.tmpdir(), "mayo-format-"))
const at = (...parts: string[]) => path.join(project, ...parts)
const hasPrettier = existsSync(
  path.join(PACKAGE, "../../node_modules/prettier/package.json")
)

writeFileSync(at(".prettierrc"), JSON.stringify({ semi: false }))

afterAll(() => {
  rmSync(project, {
    recursive: true,
    force: true,
    maxRetries: 10,
    retryDelay: 200
  })
  rmSync(bare, {
    recursive: true,
    force: true,
    maxRetries: 10,
    retryDelay: 200
  })
})

const call = (
  tools: ReturnType<typeof workTools>,
  name: string,
  input: object
) =>
  (
    tools[name]?.execute as (input: object, options: object) => Promise<unknown>
  )(input, { toolCallId: "t1", messages: [] }) as Promise<
    Record<string, unknown>
  >

describe("formatFile", () => {
  const fake = (name: string, uses: boolean): Formatter => ({
    name,
    extensions: [".ts"],
    command: () =>
      uses ? { program: "node", args: ["-e", "process.exit(0)"] } : null
  })

  it("usa el primero que el proyecto tenga, según la extensión", async () => {
    const file = path.join(bare, "a.ts")
    writeFileSync(file, "x")
    expect(
      await formatFile(file, bare, [fake("uno", false), fake("dos", true)])
    ).toEqual({ formatter: "dos" })
    expect(
      await formatFile(path.join(bare, "a.py"), bare, [fake("dos", true)])
    ).toBeNull()
  })

  it("sin señales del proyecto no formatea", async () => {
    const file = path.join(bare, "b.ts")
    writeFileSync(file, "const a  =  1;")
    expect(await formatFile(file, bare)).toBeNull()
    expect(readFileSync(file, "utf8")).toBe("const a  =  1;")
  })

  it("devuelve el error del formateador sin romper", async () => {
    const failing: Formatter = {
      name: "malo",
      extensions: [".ts"],
      command: () => ({
        program: "node",
        args: ["-e", "console.error('sintaxis rota'); process.exit(2)"]
      })
    }
    const result = await formatFile(path.join(bare, "a.ts"), bare, [failing])
    expect(result).toEqual({ formatter: "malo", error: "sintaxis rota" })
  })

  it.runIf(hasPrettier)(
    "Prettier con la configuración del proyecto",
    async () => {
      mkdirSync(at("src"), { recursive: true })
      writeFileSync(at("src", "a.ts"), "const a  =  1;")
      expect(await formatFile(at("src", "a.ts"), project)).toEqual({
        formatter: "prettier"
      })
      expect(readFileSync(at("src", "a.ts"), "utf8")).toBe("const a = 1\n")
    },
    20_000
  )
})

describe.runIf(hasPrettier)("fs_write / fs_edit con formateador", () => {
  const tools = (format: boolean) =>
    workTools({
      workspace: project,
      mode: "auto",
      allowed: new Set(),
      tracker: new ReadTracker(),
      format
    })

  it("formatea, devuelve el diff final y deja seguir editando", async () => {
    const set = tools(true)
    const written = await call(set, "fs_write", {
      path: "b.ts",
      content: "const b  =  [1,2];"
    })
    expect(written.formatter).toBe("prettier")
    expect(written.diff).toContain("+const b = [1, 2]")
    expect(readFileSync(at("b.ts"), "utf8")).toBe("const b = [1, 2]\n")
    // El tracker vio la versión formateada: editar no pide leer otra vez.
    const edited = await call(set, "fs_edit", {
      path: "b.ts",
      oldText: "[1, 2]",
      newText: "{c:3}"
    })
    expect(edited.formatter).toBe("prettier")
    expect(readFileSync(at("b.ts"), "utf8")).toBe("const b = { c: 3 }\n")
  }, 20_000)

  it("apagado, deja el archivo como lo escribió el modelo", async () => {
    const written = await call(tools(false), "fs_write", {
      path: "c.ts",
      content: "const c  =  1;"
    })
    expect(written.formatter).toBeUndefined()
    expect(readFileSync(at("c.ts"), "utf8")).toBe("const c  =  1;")
  })
})
