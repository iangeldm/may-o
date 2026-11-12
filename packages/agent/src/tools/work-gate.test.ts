import type { Tool, ToolExecutionOptions } from "ai"
import {
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync
} from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import type { PermissionRule } from "../permissions/rules"
import { workTools } from "./work-tools"

/*
 * Lo que `decide` niega no corre, aunque `needsApproval` diga «no pregunta»:
 * una regla «no» de la persona, o algo que pediría permiso sin nadie presente.
 */

const root = mkdtempSync(path.join(os.tmpdir(), "mayo-gate-"))
afterAll(() => rmSync(root, { recursive: true, force: true }))
writeFileSync(path.join(root, "nota.md"), "hola")
writeFileSync(path.join(root, ".env"), "CLAVE=secreto-de-prueba")

const options = {
  toolCallId: "c1",
  messages: []
} as unknown as ToolExecutionOptions<never>

function toolsWith(gate: { rules?: PermissionRule[]; interactive?: boolean }) {
  return workTools({
    workspace: root,
    mode: "manual",
    allowed: new Set(),
    gate: {
      rules: gate.rules ?? [],
      interactive: gate.interactive ?? true,
      tainted: () => false
    }
  })
}

async function attempt(tool: Tool | undefined, input: Record<string, unknown>) {
  if (!tool?.execute) throw new Error("falta la herramienta")
  const asks =
    typeof tool.needsApproval === "function"
      ? await tool.needsApproval(input as never, options as never)
      : Boolean(tool.needsApproval)
  try {
    await tool.execute(input as never, options)
    return { asks, ran: true }
  } catch (error) {
    return { asks, ran: false, error: String(error) }
  }
}

const READS: [string, Record<string, unknown>][] = [
  ["fs_read", { path: "nota.md", offset: 1 }],
  ["fs_list", { path: ".", depth: 1 }],
  ["fs_find", { pattern: "*.md", path: "." }],
  ["fs_grep", { pattern: "hola", path: "." }],
  ["fs_info", { path: "nota.md" }]
]

describe("lecturas con una regla «no» de la persona", () => {
  it.each(READS)("%s no corre", async (name, input) => {
    const tools = toolsWith({
      rules: [{ permission: name, pattern: "*", action: "deny" }]
    })
    const result = await attempt(tools[name], input)
    expect(result.asks).toBe(false)
    expect(result.ran).toBe(false)
    expect(result.error).toMatch(/regla de permisos/)
  })
})

/*
 * Todas las herramientas con permiso, con una regla «no» para cada una: nada
 * corre y nada cambia en disco. Una herramienta nueva con `needsApproval` que
 * no esté en esta tabla hace fallar la prueba: hay que añadirla (y su control
 * en `execute`).
 */
const EVERY: Record<string, Record<string, unknown>> = {
  ...Object.fromEntries(READS),
  fs_write: { path: "nuevo.md", content: "x" },
  fs_edit: { path: "nota.md", oldText: "hola", newText: "chao" },
  fs_multi_edit: {
    path: "nota.md",
    edits: [{ oldText: "hola", newText: "chao", replaceAll: false }]
  },
  apply_patch: {
    patch: "*** Begin Patch\n*** Add File: parche.md\n+x\n*** End Patch"
  },
  fs_mkdir: { path: "carpeta" },
  fs_move: { from: "nota.md", to: "movida.md" },
  fs_copy: { from: "nota.md", to: "copia.md" },
  fs_delete: { path: "nota.md" },
  sh_run: { command: "echo hola > desde-sh.txt" },
  sh_start: { command: "echo hola > desde-start.txt" },
  sys_kill: { pid: 999_999 }
}

describe("todas las herramientas con permiso respetan una regla «no»", () => {
  const deny: PermissionRule[] = [
    "fs_read",
    "fs_list",
    "fs_find",
    "fs_grep",
    "fs_info",
    ...Object.keys(EVERY)
  ].map((permission) => ({ permission, pattern: "*", action: "deny" }))
  const tools = toolsWith({ rules: deny })

  it("la tabla cubre todas las herramientas con permiso", () => {
    const gated = Object.entries(tools)
      .filter(([, item]) => item.needsApproval !== undefined)
      .map(([name]) => name)
      .sort()
    expect(gated).toEqual(Object.keys(EVERY).sort())
  })

  it.each(Object.entries(EVERY))("%s no corre", async (name, input) => {
    const result = await attempt(tools[name], input)
    expect(result.ran).toBe(false)
    expect(result.error).toMatch(/regla de permisos|Nunca hago esto/)
  })

  it("nada cambió en disco", () => {
    const names = readdirSync(root).sort()
    expect(names).toEqual([".env", "nota.md"])
    expect(readFileSync(path.join(root, "nota.md"), "utf8")).toBe("hola")
  })
})

describe("sin nadie presente", () => {
  it("leer un archivo sensible se niega en vez de correr", async () => {
    const tools = toolsWith({ interactive: false })
    const result = await attempt(tools.fs_read, { path: ".env", offset: 1 })
    expect(result.ran).toBe(false)
    expect(result.error).toMatch(/nadie presente/)
  })

  it("una lectura normal sigue corriendo", async () => {
    const tools = toolsWith({ interactive: false })
    const result = await attempt(tools.fs_read, { path: "nota.md", offset: 1 })
    expect(result).toMatchObject({ asks: false, ran: true })
  })
})
