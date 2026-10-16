/*
 * El texto del composer y su cursor, sin Ink: cada tecla es una función
 * que devuelve el estado nuevo. Varias líneas, saltos por palabra y
 * borrar hasta el final o el inicio de la línea.
 */

export interface Buffer {
  text: string
  /** Posición del cursor en `text` (0…length). */
  cursor: number
}

export const EMPTY: Buffer = { text: "", cursor: 0 }

export const at = (text: string, cursor = text.length): Buffer => ({
  text,
  cursor: Math.max(0, Math.min(cursor, text.length))
})

export function insert(buffer: Buffer, value: string): Buffer {
  const { text, cursor } = buffer
  return at(
    text.slice(0, cursor) + value + text.slice(cursor),
    cursor + value.length
  )
}

export function backspace({ text, cursor }: Buffer): Buffer {
  if (cursor === 0) return { text, cursor }
  return at(text.slice(0, cursor - 1) + text.slice(cursor), cursor - 1)
}

export function deleteForward({ text, cursor }: Buffer): Buffer {
  return at(text.slice(0, cursor) + text.slice(cursor + 1), cursor)
}

export const left = ({ text, cursor }: Buffer) => at(text, cursor - 1)
export const right = ({ text, cursor }: Buffer) => at(text, cursor + 1)

const WORD = /[\p{L}\p{N}_]/u

export function wordLeft({ text, cursor }: Buffer): Buffer {
  let index = cursor
  while (index > 0 && !WORD.test(text[index - 1] ?? "")) index--
  while (index > 0 && WORD.test(text[index - 1] ?? "")) index--
  return at(text, index)
}

export function wordRight({ text, cursor }: Buffer): Buffer {
  let index = cursor
  while (index < text.length && !WORD.test(text[index] ?? "")) index++
  while (index < text.length && WORD.test(text[index] ?? "")) index++
  return at(text, index)
}

/** ctrl+w: borra la palabra antes del cursor. */
export function deleteWordBack(buffer: Buffer): Buffer {
  const start = wordLeft(buffer).cursor
  return at(
    buffer.text.slice(0, start) + buffer.text.slice(buffer.cursor),
    start
  )
}

/** Dónde empieza y termina la línea del cursor. */
function lineBounds({ text, cursor }: Buffer) {
  const start = text.lastIndexOf("\n", cursor - 1) + 1
  const end = text.indexOf("\n", cursor)
  return { start, end: end === -1 ? text.length : end }
}

export const lineStart = (buffer: Buffer) =>
  at(buffer.text, lineBounds(buffer).start)
export const lineEnd = (buffer: Buffer) =>
  at(buffer.text, lineBounds(buffer).end)

/** ctrl+k: borra hasta el final de la línea. */
export function killToEnd(buffer: Buffer): Buffer {
  const { end } = lineBounds(buffer)
  // Al final de una línea, junta con la siguiente.
  const stop = end === buffer.cursor ? end + 1 : end
  return at(
    buffer.text.slice(0, buffer.cursor) + buffer.text.slice(stop),
    buffer.cursor
  )
}

/** ctrl+u: borra hasta el inicio de la línea. */
export function killToStart(buffer: Buffer): Buffer {
  const { start } = lineBounds(buffer)
  return at(
    buffer.text.slice(0, start) + buffer.text.slice(buffer.cursor),
    start
  )
}

/** ↑/↓ entre líneas, en la misma columna. `null` si ya está en la primera/última. */
export function verticalMove(buffer: Buffer, direction: -1 | 1): Buffer | null {
  const { start, end } = lineBounds(buffer)
  const column = buffer.cursor - start
  if (direction === -1) {
    if (start === 0) return null
    const previousStart = buffer.text.lastIndexOf("\n", start - 2) + 1
    const previousLength = start - 1 - previousStart
    return at(buffer.text, previousStart + Math.min(column, previousLength))
  }
  if (end === buffer.text.length) return null
  const nextStart = end + 1
  const nextEnd = buffer.text.indexOf("\n", nextStart)
  const nextLength = (nextEnd === -1 ? buffer.text.length : nextEnd) - nextStart
  return at(buffer.text, nextStart + Math.min(column, nextLength))
}

/** Las líneas para dibujar y en cuál está el cursor (y su columna). */
export function layout({ text, cursor }: Buffer) {
  const lines = text.split("\n")
  let remaining = cursor
  let row = 0
  for (; row < lines.length; row++) {
    const length = lines[row]?.length ?? 0
    if (remaining <= length) break
    remaining -= length + 1
  }
  return { lines, row: Math.min(row, lines.length - 1), column: remaining }
}
