// Formato de parche de Codex (Apache-2.0, © OpenAI): codex-rs/apply-patch
import { WorkError } from "./fs-ops"

/*
 * `apply_patch`: el formato con el que los modelos GPT editan archivos.
 *
 *   *** Begin Patch
 *   *** Add File: ruta          (cada línea con «+»)
 *   *** Delete File: ruta
 *   *** Update File: ruta
 *   *** Move to: otra/ruta      (opcional, renombra)
 *   @@ una línea para ubicarse  (opcional)
 *    contexto
 *   -lo que sale
 *   +lo que entra
 *   *** End of File             (opcional: el bloque va al final)
 *   *** End Patch
 *
 * Aquí solo se lee el parche y se calcula el texto nuevo; quien lo llama
 * resuelve rutas, permisos y escribe (work-tools.ts).
 */

export type PatchOp =
  | { kind: "add"; path: string; content: string }
  | { kind: "delete"; path: string }
  | { kind: "update"; path: string; moveTo?: string; hunks: Hunk[] }

export interface Hunk {
  /** El texto después de «@@» para ubicarse antes de buscar. */
  anchor?: string
  oldLines: string[]
  newLines: string[]
  /** «*** End of File»: el bloque está al final del archivo. */
  atEnd: boolean
}

const BEGIN = "*** Begin Patch"
const END = "*** End Patch"
const ADD = "*** Add File: "
const DELETE = "*** Delete File: "
const UPDATE = "*** Update File: "
const MOVE = "*** Move to: "
const EOF_MARK = "*** End of File"

export function parsePatch(text: string): PatchOp[] {
  let lines = text.trim().replaceAll("\r\n", "\n").split("\n")
  // A veces llega envuelto como heredoc de bash (<<'EOF' … EOF).
  if (/^<<['"]?\w+['"]?$/.test(lines[0]?.trim() ?? ""))
    lines = lines.slice(1, -1)
  if (lines[0]?.trim() !== BEGIN) {
    throw new WorkError(`El parche debe empezar con «${BEGIN}».`)
  }
  const last = lines.findLastIndex((line) => line.trim() === END)
  if (last < 1) throw new WorkError(`El parche debe terminar con «${END}».`)

  const ops: PatchOp[] = []
  let index = 1
  while (index < last) {
    const line = lines[index] ?? ""
    if (line.startsWith(ADD)) {
      const content: string[] = []
      index += 1
      while (index < last && !isHeader(lines[index] ?? "")) {
        const body = lines[index] ?? ""
        if (!body.startsWith("+")) {
          throw new WorkError(
            `Línea ${index + 1}: en «Add File» cada línea empieza con «+».`
          )
        }
        content.push(body.slice(1))
        index += 1
      }
      ops.push({
        kind: "add",
        path: pathOf(line, ADD),
        content: content.length ? `${content.join("\n")}\n` : ""
      })
    } else if (line.startsWith(DELETE)) {
      ops.push({ kind: "delete", path: pathOf(line, DELETE) })
      index += 1
    } else if (line.startsWith(UPDATE)) {
      const path = pathOf(line, UPDATE)
      index += 1
      let moveTo: string | undefined
      if ((lines[index] ?? "").startsWith(MOVE)) {
        moveTo = pathOf(lines[index] ?? "", MOVE)
        index += 1
      }
      const hunks: Hunk[] = []
      while (index < last && !isHeader(lines[index] ?? "")) {
        const [hunk, next] = parseHunk(lines, index, last, hunks.length === 0)
        hunks.push(hunk)
        index = next
      }
      if (hunks.length === 0 && !moveTo) {
        throw new WorkError(`«Update File: ${path}» no trae cambios.`)
      }
      ops.push({ kind: "update", path, moveTo, hunks })
    } else if (line.trim() === "") {
      index += 1
    } else {
      throw new WorkError(
        `Línea ${index + 1}: esperaba «*** Add File», «*** Update File» o «*** Delete File» y llegó «${line.slice(0, 80)}».`
      )
    }
  }
  if (ops.length === 0) throw new WorkError("El parche está vacío.")
  return ops
}

function parseHunk(
  lines: string[],
  start: number,
  last: number,
  first: boolean
): [Hunk, number] {
  let index = start
  let anchor: string | undefined
  const header = lines[index] ?? ""
  if (header.startsWith("@@")) {
    anchor = header.slice(2).trim() || undefined
    index += 1
  } else if (!first) {
    throw new WorkError(
      `Línea ${index + 1}: cada bloque de cambios empieza con «@@».`
    )
  }
  const hunk: Hunk = { anchor, oldLines: [], newLines: [], atEnd: false }
  while (index < last) {
    const line = lines[index] ?? ""
    if (line.startsWith("@@") || isHeader(line)) break
    if (line.trim() === EOF_MARK) {
      hunk.atEnd = true
      index += 1
      break
    }
    const mark = line[0]
    const body = line.slice(1)
    if (mark === "+") hunk.newLines.push(body)
    else if (mark === "-") hunk.oldLines.push(body)
    else if (mark === " " || line === "") {
      // Una línea vacía sin el espacio de contexto también es contexto.
      hunk.oldLines.push(body)
      hunk.newLines.push(body)
    } else {
      throw new WorkError(
        `Línea ${index + 1}: en un bloque cada línea empieza con « », «-» o «+» (llegó «${line.slice(0, 80)}»).`
      )
    }
    index += 1
  }
  if (hunk.oldLines.length === 0 && hunk.newLines.length === 0) {
    throw new WorkError(`Línea ${start + 1}: un bloque «@@» sin cambios.`)
  }
  return [hunk, index]
}

function isHeader(line: string) {
  return [ADD, DELETE, UPDATE].some((prefix) => line.startsWith(prefix))
}

function pathOf(line: string, prefix: string) {
  const path = line.slice(prefix.length).trim()
  if (!path) throw new WorkError(`«${prefix.trim()}» sin ruta.`)
  return path
}

/**
 * Aplica los bloques de un «Update File» a su texto (con finales LF y sin
 * BOM). Busca cada bloque después del anterior: exacto, luego sin espacios
 * al final, luego sin espacios a los lados, luego con comillas y guiones
 * tipográficos normalizados (como Codex).
 */
export function applyHunks(text: string, hunks: Hunk[], file: string) {
  const trailing = text.endsWith("\n")
  const lines = trailing ? text.slice(0, -1).split("\n") : text.split("\n")
  if (text === "") lines.length = 0
  const edits: { at: number; remove: number; insert: string[] }[] = []
  let cursor = 0
  hunks.forEach((hunk, number) => {
    const where = `«${file}», bloque ${number + 1}`
    if (hunk.anchor) {
      const found = seek(lines, [hunk.anchor], cursor, false)
      if (found < 0) {
        throw new WorkError(
          `${where}: no encontré la línea «${hunk.anchor}» del «@@».`
        )
      }
      cursor = found + 1
    }
    if (hunk.oldLines.length === 0) {
      // Solo agrega: tras el ancla, o al final.
      const at = hunk.anchor ? cursor : lines.length
      edits.push({ at, remove: 0, insert: hunk.newLines })
      cursor = at
      return
    }
    let old = hunk.oldLines
    let replacement = hunk.newLines
    let found = seek(lines, old, cursor, hunk.atEnd)
    // Una línea vacía de sobra al final del bloque (el fin del archivo).
    if (found < 0 && old.at(-1) === "") {
      old = old.slice(0, -1)
      if (replacement.at(-1) === "") replacement = replacement.slice(0, -1)
      found = seek(lines, old, cursor, hunk.atEnd)
    }
    if (found < 0) {
      throw new WorkError(
        `${where}: no encontré estas líneas (léelo con fs_read y manda el contexto exacto):\n${old.slice(0, 8).join("\n")}`
      )
    }
    edits.push({ at: found, remove: old.length, insert: replacement })
    cursor = found + old.length
  })
  // De abajo hacia arriba para que los índices sigan valiendo.
  const result = [...lines]
  for (const edit of edits.sort((a, b) => b.at - a.at)) {
    result.splice(edit.at, edit.remove, ...edit.insert)
  }
  const joined = result.join("\n")
  return trailing || joined === "" ? (joined ? `${joined}\n` : "") : joined
}

const NORMALIZERS: ((line: string) => string)[] = [
  (line) => line,
  (line) => line.trimEnd(),
  (line) => line.trim(),
  (line) =>
    line
      .trim()
      .replace(/[\u2010-\u2015\u2212]/g, "-")
      .replace(/[\u2018\u2019\u201A\u201B]/g, "'")
      .replace(/[\u201C\u201D\u201E\u201F]/g, '"')
      .replace(/[\u00A0\u2002-\u200A\u202F\u205F\u3000]/g, " ")
]

/** Dónde empieza `pattern` en `lines` desde `start` (o -1). */
function seek(
  lines: string[],
  pattern: string[],
  start: number,
  atEnd: boolean
) {
  if (pattern.length > lines.length) return -1
  for (const normalize of NORMALIZERS) {
    const wanted = pattern.map(normalize)
    const matches = (at: number) =>
      wanted.every(
        (line, offset) => normalize(lines[at + offset] ?? "") === line
      )
    if (atEnd) {
      const at = lines.length - pattern.length
      if (at >= start && matches(at)) return at
    }
    for (let at = start; at <= lines.length - pattern.length; at += 1) {
      if (matches(at)) return at
    }
  }
  return -1
}
