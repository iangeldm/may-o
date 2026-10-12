// Adaptado de opencode (MIT, © 2025 opencode): packages/opencode/src/tool/edit.ts
// (que a su vez toma ideas de cline y gemini-cli).

/*
 * Encontrar `oldText` aunque el modelo lo mande con otros espacios, otra
 * sangría o escapes de más, sin volverse peligroso: se prueban varias formas
 * en orden y solo se acepta una coincidencia única que no sea mucho más
 * grande que lo pedido.
 */

type Replacer = (content: string, find: string) => Generator<string>

const SIMILARITY = 0.65

export class EditMatchError extends Error {
  override name = "ToolError"
}

/** Reemplaza `oldText` por `newText` en `content` con la primera forma que funcione. */
export function replace(
  content: string,
  oldText: string,
  newText: string,
  replaceAll = false
): string {
  if (oldText === newText) {
    throw new EditMatchError(
      "No hay nada que cambiar: oldText y newText son iguales."
    )
  }
  if (oldText === "") {
    throw new EditMatchError(
      "oldText no puede estar vacío en un archivo que existe. Manda el texto exacto o usa fs_write para reescribirlo entero."
    )
  }

  let found = false
  for (const replacer of REPLACERS) {
    for (const search of replacer(content, oldText)) {
      const index = content.indexOf(search)
      if (index === -1) continue
      found = true
      if (isDisproportionate(search, oldText)) {
        throw new EditMatchError(
          "Lo que coincide es mucho más grande que oldText. Vuelve a leer el archivo y manda el texto exacto que quieres cambiar."
        )
      }
      if (replaceAll) return content.split(search).join(newText)
      if (index !== content.lastIndexOf(search)) continue
      return (
        content.slice(0, index) + newText + content.slice(index + search.length)
      )
    }
  }

  if (!found) {
    throw new EditMatchError(
      "No encontré oldText en el archivo. Vuelve a leerlo con fs_read y copia el texto tal cual (espacios y sangría incluidos)."
    )
  }
  throw new EditMatchError(
    "oldText aparece varias veces. Agrega más líneas alrededor para que sea único, o usa replaceAll."
  )
}

/** Cuántas veces lo reemplazaría (para el resultado). */
export function countMatches(content: string, text: string) {
  return text ? content.split(text).length - 1 : 0
}

// --- Las formas de buscar, de la más estricta a la más flexible ---------------

const simple: Replacer = function* (_content, find) {
  yield find
}

const lineTrimmed: Replacer = function* (content, find) {
  const lines = content.split("\n")
  const search = withoutTrailingEmpty(find.split("\n"))
  for (let i = 0; i <= lines.length - search.length; i++) {
    const matches = search.every(
      (line, j) => lines[i + j].trim() === line.trim()
    )
    if (matches) yield block(content, lines, i, i + search.length - 1)
  }
}

const blockAnchor: Replacer = function* (content, find) {
  const lines = content.split("\n")
  const search = withoutTrailingEmpty(find.split("\n"))
  if (search.length < 3) return
  const first = search[0].trim()
  const last = search[search.length - 1].trim()
  const maxDelta = Math.max(1, Math.floor(search.length * 0.25))

  const candidates: { start: number; end: number }[] = []
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].trim() !== first) continue
    for (let j = i + 2; j < lines.length; j++) {
      if (lines[j].trim() !== last) continue
      if (Math.abs(j - i + 1 - search.length) <= maxDelta) {
        candidates.push({ start: i, end: j })
      }
      break
    }
  }
  if (candidates.length === 0) return

  let best: { start: number; end: number } | null = null
  let bestScore = -1
  for (const candidate of candidates) {
    const score = middleSimilarity(
      lines,
      search,
      candidate.start,
      candidate.end
    )
    if (score > bestScore) {
      bestScore = score
      best = candidate
    }
  }
  if (best && bestScore >= SIMILARITY) {
    yield block(content, lines, best.start, best.end)
  }
}

const whitespaceNormalized: Replacer = function* (content, find) {
  const normalize = (text: string) => text.replace(/\s+/g, " ").trim()
  const target = normalize(find)
  const lines = content.split("\n")
  for (const line of lines) {
    if (normalize(line) === target) {
      yield line
      continue
    }
    if (!normalize(line).includes(target)) continue
    const words = find.trim().split(/\s+/)
    const pattern = words.map(escapeRegExp).join("\\s+")
    const match = line.match(new RegExp(pattern))
    if (match) yield match[0]
  }
  const findLines = find.split("\n")
  if (findLines.length < 2) return
  for (let i = 0; i <= lines.length - findLines.length; i++) {
    const text = lines.slice(i, i + findLines.length).join("\n")
    if (normalize(text) === target) yield text
  }
}

const indentationFlexible: Replacer = function* (content, find) {
  const target = dedent(find)
  const lines = content.split("\n")
  const size = find.split("\n").length
  for (let i = 0; i <= lines.length - size; i++) {
    const text = lines.slice(i, i + size).join("\n")
    if (dedent(text) === target) yield text
  }
}

const escapeNormalized: Replacer = function* (content, find) {
  const target = unescape(find)
  if (content.includes(target)) yield target
  const lines = content.split("\n")
  const size = target.split("\n").length
  for (let i = 0; i <= lines.length - size; i++) {
    const text = lines.slice(i, i + size).join("\n")
    if (unescape(text) === target) yield text
  }
}

const trimmedBoundary: Replacer = function* (content, find) {
  const trimmed = find.trim()
  if (trimmed === find) return
  if (content.includes(trimmed)) yield trimmed
  const lines = content.split("\n")
  const size = find.split("\n").length
  for (let i = 0; i <= lines.length - size; i++) {
    const text = lines.slice(i, i + size).join("\n")
    if (text.trim() === trimmed) yield text
  }
}

const contextAware: Replacer = function* (content, find) {
  const search = withoutTrailingEmpty(find.split("\n"))
  if (search.length < 3) return
  const lines = content.split("\n")
  const first = search[0].trim()
  const last = search[search.length - 1].trim()
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].trim() !== first) continue
    for (let j = i + 2; j < lines.length; j++) {
      if (lines[j].trim() !== last) continue
      const candidate = lines.slice(i, j + 1)
      if (candidate.length === search.length) {
        let same = 0
        let total = 0
        for (let k = 1; k < candidate.length - 1; k++) {
          const a = candidate[k].trim()
          const b = search[k].trim()
          if (a || b) {
            total += 1
            if (a === b) same += 1
          }
        }
        if (total === 0 || same / total >= 0.5) {
          yield candidate.join("\n")
          return
        }
      }
      break
    }
  }
}

const multiOccurrence: Replacer = function* (content, find) {
  let from = 0
  while (true) {
    const index = content.indexOf(find, from)
    if (index === -1) return
    yield find
    from = index + find.length
  }
}

const REPLACERS: Replacer[] = [
  simple,
  lineTrimmed,
  blockAnchor,
  whitespaceNormalized,
  indentationFlexible,
  escapeNormalized,
  trimmedBoundary,
  contextAware,
  multiOccurrence
]

// --- Ayudas -----------------------------------------------------------------

function withoutTrailingEmpty(lines: string[]) {
  return lines.at(-1) === "" ? lines.slice(0, -1) : lines
}

/** El texto original de las líneas `start..end` (sin el salto final). */
function block(content: string, lines: string[], start: number, end: number) {
  let from = 0
  for (let k = 0; k < start; k++) from += lines[k].length + 1
  let to = from
  for (let k = start; k <= end; k++) {
    to += lines[k].length + (k < end ? 1 : 0)
  }
  return content.slice(from, to)
}

function middleSimilarity(
  lines: string[],
  search: string[],
  start: number,
  end: number
) {
  const size = end - start + 1
  const toCheck = Math.min(search.length - 2, size - 2)
  if (toCheck <= 0) return 1
  let total = 0
  for (let j = 1; j < search.length - 1 && j < size - 1; j++) {
    const a = lines[start + j].trim()
    const b = search[j].trim()
    const longest = Math.max(a.length, b.length)
    if (longest === 0) continue
    total += 1 - levenshtein(a, b) / longest
  }
  return total / toCheck
}

function levenshtein(a: string, b: string): number {
  if (!a || !b) return Math.max(a.length, b.length)
  let previous = Array.from({ length: b.length + 1 }, (_, j) => j)
  for (let i = 1; i <= a.length; i++) {
    const current = [i]
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1
      current[j] = Math.min(
        previous[j] + 1,
        current[j - 1] + 1,
        previous[j - 1] + cost
      )
    }
    previous = current
  }
  return previous[b.length]
}

function dedent(text: string) {
  const lines = text.split("\n")
  const filled = lines.filter((line) => line.trim())
  if (filled.length === 0) return text
  const min = Math.min(
    ...filled.map((line) => line.match(/^(\s*)/)?.[1].length ?? 0)
  )
  return lines.map((line) => (line.trim() ? line.slice(min) : line)).join("\n")
}

function unescape(text: string) {
  return text.replace(/\\(n|t|r|'|"|`|\\|\n|\$)/g, (match, char: string) => {
    const map: Record<string, string> = {
      n: "\n",
      t: "\t",
      r: "\r",
      "'": "'",
      '"': '"',
      "`": "`",
      "\\": "\\",
      "\n": "\n",
      $: "$"
    }
    return map[char] ?? match
  })
}

function escapeRegExp(text: string) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
}

function isDisproportionate(search: string, oldText: string) {
  const oldLines = oldText.split("\n").length
  const searchLines = search.split("\n").length
  if (searchLines >= Math.max(oldLines + 3, oldLines * 2)) return true
  if (oldLines === 1) return false
  return (
    search.trim().length >
    Math.max(oldText.trim().length + 500, oldText.trim().length * 4)
  )
}
