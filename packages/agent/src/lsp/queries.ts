import { readFile } from "node:fs/promises"
import path from "node:path"
import { fileURLToPath } from "node:url"
import type { Location, Position, Range } from "./client"
import { lspFor } from "./manager"
import type { LspServer } from "./servers"

/*
 * Lo que la herramienta `lsp` le pregunta al servidor de lenguaje: dónde se
 * define algo, dónde se usa, qué tipo tiene y qué símbolos hay. Devuelve
 * rutas relativas a la carpeta de trabajo, líneas desde 1 y la línea de
 * código de cada resultado.
 */

export type LspOperation =
  "definition" | "references" | "hover" | "symbols" | "workspace_symbols"

export interface LspQuery {
  operation: LspOperation
  file: string
  /** Desde 1, como fs_read. */
  line?: number
  character?: number
  query?: string
}

export interface LspHit {
  path: string
  line: number
  character: number
  text: string
}

const MAX_RESULTS = 100
const MAX_HOVER = 4000

// https://microsoft.github.io/language-server-protocol/specifications/lsp/3.17/specification/#symbolKind
const SYMBOL_KINDS = [
  "",
  "archivo",
  "módulo",
  "espacio de nombres",
  "paquete",
  "clase",
  "método",
  "propiedad",
  "campo",
  "constructor",
  "enum",
  "interfaz",
  "función",
  "variable",
  "constante",
  "texto",
  "número",
  "booleano",
  "arreglo",
  "objeto",
  "clave",
  "null",
  "miembro de enum",
  "struct",
  "evento",
  "operador",
  "parámetro de tipo"
]

export class LspUnavailable extends Error {
  override name = "ToolError"
}

export async function runLspQuery(
  query: LspQuery,
  workspace: string,
  servers?: readonly LspServer[]
) {
  const target = await lspFor(query.file, workspace, servers)
  if (!target) {
    throw new LspUnavailable(
      `No hay servidor de lenguaje para «${path.basename(query.file)}» en este equipo (TypeScript necesita \`typescript\` en el proyecto; Python, pyright o pylsp; Go, gopls; Rust, rust-analyzer). Usa fs_grep.`
    )
  }
  const { client, server } = target
  const text = await readFile(query.file, "utf8")
  const uri = client.touch(
    query.file,
    text,
    server.languageId(path.extname(query.file).toLowerCase())
  )
  const textDocument = { uri }
  const position = (): Position => {
    if (!query.line) {
      throw new LspUnavailable(`«${query.operation}» necesita \`line\`.`)
    }
    const lineText = text.split(/\r?\n/)[query.line - 1] ?? ""
    return {
      line: query.line - 1,
      // Sin columna: el primer carácter que no es espacio de la línea.
      character: query.character
        ? query.character - 1
        : Math.max(0, lineText.search(/\S/))
    }
  }
  const lines = new Lines(workspace)

  switch (query.operation) {
    case "definition": {
      const result = await client.request<unknown>("textDocument/definition", {
        textDocument,
        position: position()
      })
      return { results: await lines.hits(locations(result)) }
    }
    case "references": {
      const result = await client.request<Location[] | null>(
        "textDocument/references",
        {
          textDocument,
          position: position(),
          context: { includeDeclaration: true }
        }
      )
      const all = result ?? []
      return {
        total: all.length,
        results: await lines.hits(all.slice(0, MAX_RESULTS))
      }
    }
    case "hover": {
      const result = await client.request<{ contents?: unknown } | null>(
        "textDocument/hover",
        { textDocument, position: position() }
      )
      return { hover: hoverText(result?.contents).slice(0, MAX_HOVER) || null }
    }
    case "symbols": {
      const result = await client.request<unknown[] | null>(
        "textDocument/documentSymbol",
        { textDocument }
      )
      return {
        symbols: documentSymbols(result ?? []).slice(0, MAX_RESULTS * 2)
      }
    }
    case "workspace_symbols": {
      if (!query.query) {
        throw new LspUnavailable("«workspace_symbols» necesita `query`.")
      }
      const result = await client.request<
        { name: string; kind: number; location: Location }[] | null
      >("workspace/symbol", { query: query.query })
      const found = (result ?? []).slice(0, MAX_RESULTS)
      const hits = await lines.hits(found.map((item) => item.location))
      return {
        symbols: found.map((item, index) => ({
          name: item.name,
          kind: SYMBOL_KINDS[item.kind] ?? String(item.kind),
          ...hits[index]
        }))
      }
    }
  }
}

/** Location | Location[] | LocationLink[] → Location[]. */
function locations(result: unknown): Location[] {
  const list = Array.isArray(result) ? result : result ? [result] : []
  return list.flatMap((item: Record<string, unknown>) => {
    if (typeof item.uri === "string") return [item as unknown as Location]
    if (typeof item.targetUri === "string") {
      return [
        {
          uri: item.targetUri,
          range: (item.targetSelectionRange ?? item.targetRange) as Range
        }
      ]
    }
    return []
  })
}

function hoverText(contents: unknown): string {
  if (!contents) return ""
  if (typeof contents === "string") return contents
  if (Array.isArray(contents)) return contents.map(hoverText).join("\n\n")
  const value = (contents as { value?: unknown }).value
  return typeof value === "string" ? value : ""
}

interface DocumentSymbol {
  name: string
  kind: number
  range?: Range
  selectionRange?: Range
  location?: Location
  children?: DocumentSymbol[]
}

/** El árbol de símbolos, plano y con sangría por nivel. */
function documentSymbols(list: unknown[], depth = 0) {
  return (list as DocumentSymbol[]).flatMap(
    (item): { symbol: string; kind: string; line: number }[] => {
      const range = item.selectionRange ?? item.range ?? item.location?.range
      return [
        {
          symbol: `${"  ".repeat(depth)}${item.name}`,
          kind: SYMBOL_KINDS[item.kind] ?? String(item.kind),
          line: (range?.start.line ?? 0) + 1
        },
        ...documentSymbols(item.children ?? [], depth + 1)
      ]
    }
  )
}

/** Lee cada archivo una vez para mostrar la línea de cada resultado. */
class Lines {
  private cache = new Map<string, string[]>()
  constructor(private workspace: string) {}

  async hits(found: Location[]): Promise<LspHit[]> {
    return Promise.all(
      found.map(async ({ uri, range }) => {
        let file: string
        try {
          file = fileURLToPath(uri)
        } catch {
          return { path: uri, line: 0, character: 0, text: "" }
        }
        let lines = this.cache.get(file)
        if (!lines) {
          lines = (await readFile(file, "utf8").catch(() => "")).split(/\r?\n/)
          this.cache.set(file, lines)
        }
        const relative = path.relative(this.workspace, file)
        return {
          path:
            relative.startsWith("..") || path.isAbsolute(relative)
              ? file
              : relative,
          line: range.start.line + 1,
          character: range.start.character + 1,
          text: (lines[range.start.line] ?? "").trim().slice(0, 200)
        }
      })
    )
  }
}
