/*
 * La pista de whisper para lo que pides: whisper la toma como "lo que se dijo
 * antes" y escribe mejor esos nombres («Visual Studio Code», «Descargas»,
 * tus palabras). Va de más a menos importante y se corta en `MAX_CHARS`
 * (whisper solo mira ~224 tokens).
 */

const MAX_CHARS = 700
const FOLDERS = [
  "Escritorio",
  "Documentos",
  "Descargas",
  "Imágenes",
  "Música",
  "Videos"
]

interface VocabularyInput {
  /** Las que escribiste en Configuración → Asistente. */
  words: string[]
  /** Las apps instaladas (nombres cortos). */
  apps: string[]
  /** Lo último que se habló (para «ábrelo», nombres recién dichos). */
  recent?: string
}

export function buildVocabulary({
  words,
  apps,
  recent = ""
}: VocabularyInput): string {
  const names = unique([
    ...words,
    ...FOLDERS,
    ...apps.filter((app) => app.length <= 30)
  ])
  let prompt = "Mayo."
  const last = recent.replace(/\s+/g, " ").trim().slice(-200)
  if (last) prompt += ` ${last}`
  for (const name of names) {
    const next = `${prompt}${prompt.endsWith(".") ? " " : ", "}${name}`
    if (next.length > MAX_CHARS) break
    prompt = next
  }
  return prompt.endsWith(".") ? prompt : `${prompt}.`
}

function unique(items: string[]) {
  const seen = new Set<string>()
  return items
    .map((item) => item.trim())
    .filter((item) => {
      const key = item.toLowerCase()
      if (!item || seen.has(key)) return false
      seen.add(key)
      return true
    })
}
