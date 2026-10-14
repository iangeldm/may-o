// Lo que whisper escribe cuando oye silencio o ruido (sobre todo en español).
const HALLUCINATIONS = [
  /subt[ií]tulos? (realizados|hechos|por)/i,
  /amara\.org/i,
  /^¡?gracias por (ver|mirar)/i,
  /^suscr[ií]bete/i,
  /^(m[uú]sica|aplausos|risas|silencio)$/i,
  /^thank you\.?$/i,
  /^\.+$/
]

/** "es-CO" → "es" (whisper solo quiere el idioma, sin el país). */
export function whisperLanguage(language: string): string {
  return language.split("-")[0]?.toLowerCase() || "auto"
}

/** Quita marcas como [música] y las frases que whisper inventa en el silencio. */
export function cleanTranscript(text: string): string {
  const clean = text
    .replace(/\[[^\]]*\]|\([^)]*\)|\*[^*]*\*/g, " ")
    .replace(/\s+/g, " ")
    .trim()
  const bare = clean.replace(/[.!?¡¿,]+$/g, "").trim()
  if (!bare || HALLUCINATIONS.some((pattern) => pattern.test(bare))) return ""
  return clean
}
