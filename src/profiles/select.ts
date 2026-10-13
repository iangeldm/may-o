import { type LanguageModel, generateText } from "ai"
import { existsSync } from "node:fs"
import path from "node:path"
import selectPrompt from "../prompt/text/select-profile.md"
import type { MainProfileId } from "./profiles"

/*
 * Elegir el perfil: una regla barata decide casi siempre (¿la carpeta es un
 * repo? ¿el pedido habla de código o de estudiar?) y, si hay duda, un modelo
 * pequeño confirma. La persona puede forzarlo con /code, /study o
 * /assistant, o diciendo «Mayo, modo estudio». Plan no es un perfil que se
 * elija aquí: es un modo de la conversación (selector Modo).
 */

const CODE_WORDS =
  /\b(c[oó]digo|programa(r|ci[oó]n)?|funci[oó]n|bug|error de compilaci[oó]n|test(s)?|pruebas? unitarias?|refactor|commit|git|repo(sitorio)?|typescript|javascript|python|react|next\.?js|npm|pnpm|api|endpoint|script|compila|depura|stack ?trace|lint)\b/i
const STUDY_WORDS =
  /\b(estudi(ar|o)|aprend(er|o)|expl[ií]ca(me)?|res[uú]me(n|me)?|tarjetas|flashcards|quiz|examen|repaso|repasar|ens[eé]ñame|resumen del pdf|mapa conceptual)\b/i
const FORCED = /^\/(code|assistant|study)\b/i
const SPOKEN = /\bmodo (c[oó]digo|asistente|estudio)\b/i

/** El perfil que la persona pidió explícitamente en el mensaje, si lo hizo. */
export function forcedProfile(text: string): MainProfileId | null {
  const match = text.trim().match(FORCED) ?? text.match(SPOKEN)
  if (!match) return null
  return normalize(match[1])
}

/** La regla barata: `null` si no está claro. */
export function guessProfile(
  text: string,
  { workspace, voice }: { workspace: string | null; voice: boolean }
): MainProfileId | null {
  if (STUDY_WORDS.test(text)) return "estudio"
  if (CODE_WORDS.test(text)) return "codigo"
  if (voice) return "asistente"
  if (workspace && isCodeFolder(workspace)) return "codigo"
  if (!workspace) return "asistente"
  return null
}

/** Regla barata y, si no alcanza, el modelo auxiliar. */
export async function selectProfile(
  text: string,
  options: {
    workspace: string | null
    voice: boolean
    model?: LanguageModel
    abortSignal?: AbortSignal
  }
): Promise<MainProfileId> {
  const forced = forcedProfile(text)
  if (forced) return forced
  const guess = guessProfile(text, options)
  if (guess) return guess
  if (!options.model) return "asistente"
  try {
    const { text: answer } = await generateText({
      model: options.model,
      system: selectPrompt,
      prompt: text.slice(0, 2000),
      maxOutputTokens: 10,
      abortSignal: options.abortSignal
    })
    return normalize(answer) ?? "asistente"
  } catch {
    return "asistente"
  }
}

function isCodeFolder(dir: string) {
  return [
    ".git",
    "package.json",
    "pyproject.toml",
    "Cargo.toml",
    "go.mod"
  ].some((name) => existsSync(path.join(dir, name)))
}

function normalize(word: string): MainProfileId | null {
  const value = word.trim().toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "")
  if (value.startsWith("codigo") || value === "code") return "codigo"
  if (value === "assistant") return "asistente"
  if (value === "study") return "estudio"
  if (value.startsWith("estudio")) return "estudio"
  if (value.startsWith("plan")) return "plan"
  if (value.startsWith("asistente")) return "asistente"
  return null
}
