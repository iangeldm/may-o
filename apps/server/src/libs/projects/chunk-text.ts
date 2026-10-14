/*
 * Divide un documento en trozos para buscarlos después. Se corta en párrafos
 * (o frases, si un párrafo es muy largo) y cada trozo repite el final del
 * anterior, así una idea que cae en el borde no se pierde.
 */

const CHUNK_CHARS = 1200
const OVERLAP_CHARS = 200

/** Trozos de ~1200 caracteres, con ~200 compartidos con el anterior. */
export function chunkText(text: string): string[] {
  const pieces = splitPieces(normalize(text))
  const chunks: string[] = []
  let current = ""

  for (const piece of pieces) {
    if (current && current.length + piece.length + 2 > CHUNK_CHARS) {
      chunks.push(current)
      current = tail(current)
    }
    current = current ? `${current}\n\n${piece}` : piece
  }
  if (current.trim()) chunks.push(current)

  return chunks
}

function normalize(text: string): string {
  return text
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
}

/** Párrafos; los que no caben en un trozo se parten en frases o a la fuerza. */
function splitPieces(text: string): string[] {
  return text
    .split(/\n\n/)
    .flatMap((paragraph) =>
      paragraph.length <= CHUNK_CHARS
        ? [paragraph]
        : splitLong(paragraph, /(?<=[.!?])\s+/)
    )
    .filter((piece) => piece.trim())
}

function splitLong(paragraph: string, separator: RegExp): string[] {
  const parts: string[] = []
  let current = ""

  for (const sentence of paragraph.split(separator)) {
    if (sentence.length > CHUNK_CHARS) {
      if (current) parts.push(current)
      current = ""
      for (let start = 0; start < sentence.length; start += CHUNK_CHARS) {
        parts.push(sentence.slice(start, start + CHUNK_CHARS))
      }
      continue
    }
    if (current && current.length + sentence.length + 1 > CHUNK_CHARS) {
      parts.push(current)
      current = ""
    }
    current = current ? `${current} ${sentence}` : sentence
  }
  if (current) parts.push(current)

  return parts
}

/** El final de un trozo que se repite al inicio del siguiente. */
function tail(chunk: string): string {
  if (chunk.length <= OVERLAP_CHARS) return chunk
  const start = chunk.indexOf(" ", chunk.length - OVERLAP_CHARS)
  return start === -1 ? "" : chunk.slice(start + 1)
}
