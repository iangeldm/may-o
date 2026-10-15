import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import { ReadTracker } from "../tools/fs/read-tracker"
import { workTools } from "../tools/work-tools"
import { diagnoseFile, formatDiagnostics, stopAllLsp } from "./manager"
import { runLspQuery } from "./queries"
import type { LspServer } from "./servers"

/*
 * Los servidores de lenguaje: uno falso (un script de Node que habla LSP)
 * para el protocolo, y el TypeScript real del monorepo de punta a punta.
 */

const tmp = mkdtempSync(path.join(os.tmpdir(), "mayo-lsp-"))
const PACKAGE = path.resolve(import.meta.dirname, "../..")
const project = mkdtempSync(path.join(PACKAGE, ".lsp-test-"))
afterAll(async () => {
  await stopAllLsp()
  rmSync(tmp, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 })
  rmSync(project, {
    recursive: true,
    force: true,
    maxRetries: 10,
    retryDelay: 200
  })
})

// Un servidor mínimo: un error donde diga ERROR, definición en la línea 1.
const FAKE = String.raw`
let buffer = Buffer.alloc(0)
const send = (message) => {
  const body = Buffer.from(JSON.stringify({ jsonrpc: "2.0", ...message }))
  process.stdout.write("Content-Length: " + body.length + "\r\n\r\n")
  process.stdout.write(body)
}
const docs = new Map()
function publish(uri) {
  const lines = docs.get(uri).split("\n")
  const diagnostics = []
  lines.forEach((text, line) => {
    const at = text.indexOf("ERROR")
    if (at >= 0) diagnostics.push({
      range: { start: { line, character: at }, end: { line, character: at + 5 } },
      severity: 1, source: "falso", code: 7, message: "algo está mal\nmás detalle"
    })
    if (text.includes("AVISO")) diagnostics.push({
      range: { start: { line, character: 0 }, end: { line, character: 1 } },
      severity: 2, message: "solo un aviso"
    })
  })
  // Como tsserver: primero vacío (sintaxis), luego lo de verdad.
  send({ method: "textDocument/publishDiagnostics", params: { uri, diagnostics: [] } })
  setTimeout(() => send({ method: "textDocument/publishDiagnostics", params: { uri, diagnostics } }), 50)
}
function handle(message) {
  const { id, method, params } = message
  if (method === "initialize") {
    // Una pregunta del servidor que el cliente debe contestar.
    send({ id: 999, method: "workspace/configuration", params: { items: [{}] } })
    return send({ id, result: { capabilities: {} } })
  }
  if (method === "textDocument/didOpen") { docs.set(params.textDocument.uri, params.textDocument.text); return publish(params.textDocument.uri) }
  if (method === "textDocument/didChange") { docs.set(params.textDocument.uri, params.contentChanges[0].text); return publish(params.textDocument.uri) }
  if (method === "textDocument/definition") return send({ id, result: [{ targetUri: params.textDocument.uri, targetRange: { start: { line: 0, character: 6 }, end: { line: 0, character: 9 } } }] })
  if (method === "textDocument/hover") return send({ id, result: { contents: { kind: "markdown", value: "const uno: number" } } })
  if (method === "textDocument/documentSymbol") return send({ id, result: [{ name: "Clase", kind: 5, range: { start: { line: 2, character: 0 }, end: { line: 4, character: 1 } }, selectionRange: { start: { line: 2, character: 6 }, end: { line: 2, character: 11 } }, children: [{ name: "metodo", kind: 6, range: { start: { line: 3, character: 2 }, end: { line: 3, character: 10 } } }] }] })
  if (method === "shutdown") return send({ id, result: null })
  if (method === "exit") process.exit(0)
  if (id !== undefined && method) send({ id, result: null })
}
process.stdin.on("data", (chunk) => {
  buffer = Buffer.concat([buffer, chunk])
  for (;;) {
    const end = buffer.indexOf("\r\n\r\n")
    if (end < 0) return
    const length = Number(/Content-Length: (\d+)/i.exec(buffer.subarray(0, end).toString())[1])
    if (buffer.length < end + 4 + length) return
    const body = buffer.subarray(end + 4, end + 4 + length).toString()
    buffer = buffer.subarray(end + 4 + length)
    handle(JSON.parse(body))
  }
})
`
const script = path.join(tmp, "falso.cjs")
writeFileSync(script, FAKE)
const FAKE_SERVERS: LspServer[] = [
  {
    id: "falso",
    extensions: [".fake"],
    rootMarkers: ["marca.txt"],
    languageId: () => "falso",
    command: () => ({ program: process.execPath, args: [script] })
  }
]

describe("cliente LSP (servidor falso)", () => {
  const file = path.join(tmp, "a.fake")

  it("abre, cambia y espera la segunda tanda de diagnósticos", async () => {
    writeFileSync(file, "const uno = 1\nERROR aquí\nAVISO")
    expect(await diagnoseFile(file, tmp, FAKE_SERVERS)).toEqual([
      "2:1 error falso7: algo está mal"
    ])
    writeFileSync(file, "const uno = 1\nbien")
    expect(await diagnoseFile(file, tmp, FAKE_SERVERS)).toEqual([])
  })

  it("definición, hover y símbolos con rutas relativas y líneas desde 1", async () => {
    const definition = await runLspQuery(
      { operation: "definition", file, line: 2 },
      tmp,
      FAKE_SERVERS
    )
    expect(definition).toEqual({
      results: [
        { path: "a.fake", line: 1, character: 7, text: "const uno = 1" }
      ]
    })
    expect(
      await runLspQuery(
        { operation: "hover", file, line: 1 },
        tmp,
        FAKE_SERVERS
      )
    ).toEqual({ hover: "const uno: number" })
    expect(
      await runLspQuery({ operation: "symbols", file }, tmp, FAKE_SERVERS)
    ).toEqual({
      symbols: [
        { symbol: "Clase", kind: "clase", line: 3 },
        { symbol: "  metodo", kind: "método", line: 4 }
      ]
    })
  })

  it("sin servidor para la extensión, lo dice", async () => {
    await expect(
      runLspQuery(
        { operation: "symbols", file: path.join(tmp, "x.zzz") },
        tmp,
        FAKE_SERVERS
      )
    ).rejects.toThrow(/No hay servidor de lenguaje/)
    expect(await diagnoseFile(path.join(tmp, "x.zzz"), tmp, FAKE_SERVERS)).toBe(
      null
    )
  })

  it("solo errores, con tope", () => {
    const at = (line: number) => ({
      start: { line, character: 0 },
      end: { line, character: 1 }
    })
    const many = Array.from({ length: 25 }, (_, line) => ({
      range: at(line),
      severity: 1,
      message: `e${line}`
    }))
    const lines = formatDiagnostics([
      { range: at(0), severity: 2, message: "aviso" },
      ...many
    ])
    expect(lines).toHaveLength(21)
    expect(lines[0]).toBe("1:1 error: e0")
    expect(lines.at(-1)).toBe("… y 5 errores más")
  })
})

const hasTypescript =
  existsSync(path.join(PACKAGE, "../../node_modules/typescript")) &&
  existsSync(
    path.join(PACKAGE, "../../node_modules/typescript-language-server")
  )

describe.runIf(hasTypescript)("TypeScript de verdad", () => {
  writeFileSync(
    path.join(project, "tsconfig.json"),
    JSON.stringify({ compilerOptions: { strict: true, noEmit: true } })
  )
  writeFileSync(
    path.join(project, "util.ts"),
    "export function doble(n: number): number {\n  return n * 2\n}\n"
  )

  it("fs_write trae los errores de tipos y lsp sigue el código", async () => {
    const tools = workTools({
      workspace: project,
      mode: "auto",
      allowed: new Set(),
      tracker: new ReadTracker(),
      lsp: true
    })
    const call = (name: string, input: object) =>
      (
        tools[name]?.execute as (
          input: object,
          options: object
        ) => Promise<Record<string, unknown>>
      )(input, { toolCallId: "t1", messages: [] })

    const written = await call("fs_write", {
      path: "main.ts",
      content: 'import { doble } from "./util"\nconst x: string = doble(2)\n'
    })
    expect(written.diagnostics).toEqual([
      expect.stringMatching(/^2:7 error typescript2322: .*number.*string/)
    ])
    const definition = await call("lsp", {
      operation: "definition",
      path: "main.ts",
      line: 2,
      character: 19
    })
    expect(definition.results).toEqual([
      expect.objectContaining({ path: "util.ts", line: 1 })
    ])
    const fixed = await call("fs_write", {
      path: "main.ts",
      content: 'import { doble } from "./util"\nconst x: number = doble(2)\n'
    })
    expect(fixed.diagnostics).toEqual([])
  }, 60_000)
})
