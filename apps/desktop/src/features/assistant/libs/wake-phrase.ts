import { SITE } from "@/config/site"
import { normalize } from "./commands"

/*
 * «Mayo» / «Hey Mayo» / «Oye Mayo» (y en inglés «Hey May-O», que whisper
 * también escribe «Mayo») con whisper: cada frase corta que oye el
 * detector de voz se transcribe y aquí se decide si empezó llamándolo. Tiene
 * que ir al principio: «el 5 de mayo» no lo despierta.
 *
 * whisper escribe el nombre de muchas formas («Maio», «Hei mayo», «E y mayo»,
 * «J-Mayo», «e imayo»…): la sensibilidad decide cuántas se aceptan.
 */

// Lo que se dice antes del nombre ("hey", "oye", "hi"… y cómo los escribe whisper).
const GREETING =
  "(?:hey|hei|hay|ey|ei|eh|e|ah|a|j|jey|y|oye|oe|ok|okey|okay|hola|hi|hello|yo)"

// Siempre: el nombre bien escrito.
const STRICT = ["mayo", "maio"]
// Normal: lo que whisper suele escribir al oírlo.
const NORMAL = [
  ...STRICT,
  "imayo",
  "eimayo",
  "heymayo",
  "jmayo",
  "mallo",
  "maiyo",
  "mayu",
  "majo"
]
// Muy sensible: hasta lo que suena parecido (más falsos despertares). «Male» y
// «mail»: así escribe whisper en inglés un «May-O» corto.
const LOOSE = [...NORMAL, "may o", "ma yo", "mayoh", "maya", "male", "mail"]

interface WakeMatch {
  /** Lo que dijo después del nombre ("abre Spotify"), o "" si solo lo llamó. */
  rest: string
}

/** ¿Empezó llamándolo? `null` si no; si sí, lo que siguió. */
export function matchWakePhrase(
  text: string,
  sensitivity = 0.5
): WakeMatch | null {
  const said = normalize(unhyphen(text))
  if (!said) return null
  const names =
    sensitivity < 0.34 ? STRICT : sensitivity < 0.67 ? NORMAL : LOOSE
  const name = `(?:${names.map((item) => item.replace(" ", "\\s")).join("|")})`
  const pattern = new RegExp(`^(?:${GREETING}\\s+){0,2}${name}(?:\\s+|$)`)
  const match = said.match(pattern)

  // «Mayor» es palabra común: solo vale sola (o con saludo), no en sensibilidad baja.
  const alone = new RegExp(`^(?:${GREETING}\\s+){0,2}mayor$`)
  if (!match)
    return sensitivity >= 0.34 && alone.test(said) ? { rest: "" } : null

  return { rest: restOf(text, match[0]) }
}

/** "Hey Mayo, ¿qué hora es?" → "¿qué hora es?" (si no lo llamó, igual). */
export function stripWakeWord(text: string): string {
  const match = matchWakePhrase(text, 0.5)
  return match ? match.rest : text.trim()
}

/**
 * Lo que sigue al nombre en el texto original (con tildes y signos), contando
 * las palabras que se consumieron en la versión normalizada.
 */
function restOf(original: string, consumed: string) {
  const words = consumed.trim().split(/\s+/).length
  const tokens = unhyphen(original).trim().split(/\s+/)
  return tokens
    .slice(words)
    .join(" ")
    .replace(/^[\s,.!¡:;]+/, "")
    .trim()
}

/** «May-O» es el nombre escrito en inglés; los demás guiones separan («J-Mayo»). */
function unhyphen(text: string) {
  return text.replace(/\bmay-o\b/gi, "Mayo").replace(/-/g, " ")
}

/**
 * Desde qué puntaje del detector ligero (openWakeWord) una frase pasa a
 * whisper. La sensibilidad lo mueve: al 0 % pide el doble, al 100 % la mitad.
 */
export function wakeThreshold(sensitivity: number) {
  const base = SITE.assistant.wakeModelThreshold
  return Math.min(0.95, base * 2 ** ((0.5 - sensitivity) * 2))
}
