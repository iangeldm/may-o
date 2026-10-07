import { cleanTranscript, whisperLanguage } from "./transcript"
import { encodeWav } from "./wav"

/*
 * Transcripción local (whisper.cpp en Electron, ver electron/whisper.ts). Solo
 * existe en el escritorio: en la web sigue el reconocimiento del navegador.
 */

// Ayuda a whisper con el nombre de May-O.
const PROMPT = "Mayo."

export function hasLocalStt(): boolean {
  return (
    typeof window !== "undefined" && Boolean(window.mayoDesktop?.transcribe)
  )
}

interface TranscribeOptions {
  /**
   * `false` al buscar el nombre: la pista hace que whisper se lo salte. Un
   * texto reemplaza la pista (nombres que debe escribir bien).
   */
  prompt?: boolean | string
  /** "wake": solo buscar «Mayo» (el modelo rápido). */
  purpose?: "wake" | "command"
}

/** Audio de 16 kHz → texto limpio ("" si no hubo palabras). */
export async function transcribeLocally(
  audio: Float32Array,
  language: string,
  { prompt = true, purpose = "command" }: TranscribeOptions = {}
): Promise<string> {
  const desktop = window.mayoDesktop
  if (!desktop)
    throw new Error("La transcripción local solo está en el escritorio.")
  const text = await desktop.transcribe(
    encodeWav(audio),
    whisperLanguage(language),
    typeof prompt === "string" ? prompt : prompt ? PROMPT : undefined,
    purpose
  )
  return cleanTranscript(text)
}
