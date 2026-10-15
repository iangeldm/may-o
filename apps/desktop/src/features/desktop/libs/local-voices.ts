/*
 * Las voces que May-O lee en el propio equipo con Piper (electron/piper.ts):
 * sin internet ni claves, ~0,3 s por frase en CPU. Cada una es un .onnx de
 * rhasspy/piper-voices que se descarga la primera vez que se usa (el md5 es
 * el de su voices.json, para no cargar un archivo dañado o cambiado).
 * Id en los ajustes de voz: "local:<id>".
 */

export interface LocalVoice {
  id: string
  name: string
  /** "es-MX": el idioma y país del acento. */
  lang: string
  /** Ruta dentro de piper-voices (sin la extensión). */
  path: string
  sizeMb: number
  md5: string
}

/** La versión de piper-voices probada con May-O. */
export const PIPER_VOICES_URL =
  "https://huggingface.co/rhasspy/piper-voices/resolve/v1.0.0"

export const LOCAL_VOICES: LocalVoice[] = [
  {
    id: "es_MX-claude-high",
    name: "Claude",
    lang: "es-MX",
    path: "es/es_MX/claude/high/es_MX-claude-high",
    sizeMb: 63,
    md5: "cb1966e0ff20ca3aa010f6c9a0ce296a"
  },
  {
    id: "es_MX-ald-medium",
    name: "Ald",
    lang: "es-MX",
    path: "es/es_MX/ald/medium/es_MX-ald-medium",
    sizeMb: 63,
    md5: "86374058e59b41ac3b7fe4181e1daad6"
  },
  {
    id: "es_AR-daniela-high",
    name: "Daniela",
    lang: "es-AR",
    path: "es/es_AR/daniela/high/es_AR-daniela-high",
    sizeMb: 114,
    md5: "e373fb657c93877dbc438badeadff4cb"
  },
  {
    id: "es_ES-davefx-medium",
    name: "Davefx",
    lang: "es-ES",
    path: "es/es_ES/davefx/medium/es_ES-davefx-medium",
    sizeMb: 63,
    md5: "dc515cd4ecc5f6f72fe14a941188fc9c"
  }
]

const PREFIX = "local:"

export function isLocalVoiceId(voiceId: string): boolean {
  return voiceId.startsWith(PREFIX)
}

/** "local:es_MX-claude-high" → su voz; `undefined` si no es una conocida. */
export function findLocalVoice(voiceId: string): LocalVoice | undefined {
  const id = voiceId.startsWith(PREFIX) ? voiceId.slice(PREFIX.length) : voiceId
  return LOCAL_VOICES.find((voice) => voice.id === id)
}

export function localVoiceId(voice: LocalVoice): string {
  return `${PREFIX}${voice.id}`
}
