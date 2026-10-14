import { type UIMessage, isToolUIPart } from "ai"
import { SITE } from "@/config/site"
import { toSpeechText } from "@/features/voice"

const MORE_ON_SCREEN = "El resto está en pantalla."
// Una frase completa: termina en signo y sigue un espacio (o el final, si ya terminó).
const SENTENCE = /^.+?[.!?…](?=\s|$)/

/*
 * Lo que el asistente dice de una respuesta. Como una persona: lo que escribe
 * antes o entre acciones ("Voy a revisar la carpeta…") solo se dice si es una
 * frase corta; la respuesta final se dice entera hasta `spokenMaxChars`. Lo
 * técnico (rutas, comandos, código, errores) lo quita `toSpeechText`.
 *
 * Mientras llega (`done: false`) solo sale la primera frase completa de cada
 * tramo: así lo dicho nunca cambia (el texto hablado solo crece) y la primera
 * palabra suena rápido; el resto se dice cuando termina.
 */
export function spokenText(message: UIMessage, done: boolean): string {
  const segments = textSegments(message)
  return segments
    .map((segment, index) => {
      const last = index === segments.length - 1
      const text = toSpeechText(segment)
      if (last && done) return capped(text)
      return firstSentence(text, done || !last)
    })
    .filter(Boolean)
    .join(" ")
}

/** El texto partido por las acciones: un tramo por paso del modelo. */
function textSegments(message: UIMessage): string[] {
  const segments = [""]
  for (const part of message.parts) {
    if (part.type === "text") segments[segments.length - 1] += part.text
    else if (isToolUIPart(part) && segments.at(-1)) segments.push("")
  }
  return segments
}

function firstSentence(text: string, closed: boolean): string {
  const sentence =
    SENTENCE.exec(text)?.[0] ??
    // Un tramo cerrado sin punto final también es una frase.
    (closed ? text : "")
  if (!closed && sentence.length === text.length) return ""
  return sentence.length <= SITE.assistant.spokenStepChars ? sentence : ""
}

/** Hasta `spokenMaxChars`, cortando en una frase. */
function capped(text: string): string {
  const max = SITE.assistant.spokenMaxChars
  if (text.length <= max) return text
  let cut = ""
  for (const match of text.matchAll(/[^.!?…]+[.!?…]+(\s|$)/g)) {
    if ((cut + match[0]).length > max) break
    cut += match[0]
  }
  return `${(cut || text.slice(0, max)).trim()} ${MORE_ON_SCREEN}`
}
