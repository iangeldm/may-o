import { pulse, trackAudio } from "@/components/orb"
import { SITE } from "@/config/site"
import { findLocalVoice, getDesktop, isLocalVoiceId } from "@/features/desktop"
import { apiHeaders, apiUrl } from "@/libs/api"
import { canSpeak, getVoices } from "./browser-voices"
import { toSpeechText } from "./speech-text"

/*
 * La voz de la IA (solo navegador). Ids: "browser:<voiceURI>", "openai:nova",
 * "elevenlabs:<id>" o "local:<voz de Piper>". Los de la nube pasan por
 * /api/speech; los locales, por Piper en el escritorio (electron/piper.ts).
 * Las tres que no son del navegador piden el audio de cada trozo en cuanto
 * llega (mientras suena el anterior) y los reproducen en orden.
 */

function isCloudVoice(voiceId: string): boolean {
  return voiceId.startsWith("openai:") || voiceId.startsWith("elevenlabs:")
}

export function browserVoiceURI(voiceId: string): string {
  return voiceId.replace(/^browser:/, "")
}

/** `add` pone en cola cada frase completa y `finish` lee lo que falte. */
export interface Speaker {
  /** Todo el texto recibido hasta ahora. */
  add: (text: string) => void
  finish: (text?: string) => void
  /** Calla ya (sin llamar a `onEnd`). */
  stop: () => void
}

interface SpeakerEvents {
  onStart?: () => void
  /** Terminó todo, con el error si hubo. */
  onEnd?: (error?: string) => void
}

// Solo habla uno a la vez.
let active: { stop: () => void } | null = null

// Tras la primera frase, trozos de al menos este largo (entonación natural).
const MIN_CHUNK = SITE.voice.minChunkChars
// Fin de frase: signo seguido de espacio, o salto de línea ("3.5" no corta).
const SENTENCE_END = /[.!?…;:](?=\s)|\n/g

export function createSpeaker(
  voiceId: string,
  { onStart, onEnd }: SpeakerEvents = {}
): Speaker {
  stopSpeaking()

  const controller = new AbortController()
  const local = isLocalVoiceId(voiceId)
  // Audio de la nube o de Piper, no de speechSynthesis.
  const fromFiles = isCloudVoice(voiceId) || local
  const voice = getVoices().find(
    (item) => item.voiceURI === browserVoiceURI(voiceId)
  )

  let received = "" // todo el texto recibido
  let queued = 0 // cuántos caracteres de `received` ya están en cola
  let pending = 0 // trozos en cola que aún no terminan de sonar
  let finished = false
  let started = false
  let ended = false

  const audios: Promise<string>[] = []
  let playing = false
  let player: HTMLAudioElement | null = null

  function end(error?: string) {
    if (ended || controller.signal.aborted) return
    ended = true
    if (active === speaker) active = null
    onEnd?.(error)
  }

  function markStarted() {
    if (started) return
    started = true
    onStart?.()
  }

  function partDone() {
    pending -= 1
    if (finished && pending === 0) end()
  }

  function enqueue(raw: string) {
    const text = toSpeechText(raw)
    if (!text) return
    pending += 1

    if (fromFiles) {
      audios.push(
        local
          ? synthesizeLocally(text, voiceId)
          : fetchAudio(text, voiceId, controller.signal)
      )
      playNext()
      return
    }

    if (!canSpeak()) return end("Este navegador no puede leer en voz alta.")
    const utterance = new SpeechSynthesisUtterance(text)
    utterance.rate = speechRate()
    if (voice) {
      utterance.voice = voice
      utterance.lang = voice.lang
    } else {
      utterance.lang = "es-ES"
    }
    utterance.onstart = () => {
      markStarted()
      pulse("ai")
    }
    utterance.onboundary = () => pulse("ai", 0.55 + Math.random() * 0.35)
    utterance.onend = partDone
    utterance.onerror = (event) => {
      if (event.error === "interrupted" || event.error === "canceled") return
      end("El navegador no pudo leer el texto.")
    }
    window.speechSynthesis.speak(utterance)
  }

  async function playNext() {
    if (playing || audios.length === 0) return
    playing = true
    try {
      const url = await audios.shift()!
      if (controller.signal.aborted) return URL.revokeObjectURL(url)

      player = new Audio(url)
      // Piper no cambia la velocidad por frase: se acelera al reproducir.
      if (local) player.playbackRate = speechRate()
      const untrack = trackAudio(player)
      player.onplay = markStarted
      player.onended = () => {
        untrack()
        URL.revokeObjectURL(url)
        playing = false
        partDone()
        playNext()
      }
      player.onerror = () => end("No se pudo reproducir el audio.")
      await player.play()
    } catch (error) {
      if (controller.signal.aborted) return
      end(
        error instanceof Error && error.message
          ? error.message
          : "No se pudo generar la voz."
      )
    }
  }

  function queueSentences() {
    let rest = received.slice(queued)
    let found = true
    while (found) {
      found = false
      const min = queued === 0 ? 1 : MIN_CHUNK
      for (const match of rest.matchAll(SENTENCE_END)) {
        const cut = match.index + match[0].length
        if (cut < min) continue
        enqueue(rest.slice(0, cut))
        queued += cut
        rest = rest.slice(cut)
        found = true
        break
      }
    }
  }

  const speaker: Speaker = {
    add(text) {
      if (finished || controller.signal.aborted) return
      received = text
      queueSentences()
    },
    finish(text) {
      if (finished || controller.signal.aborted) return
      if (text !== undefined) received = text
      queueSentences()
      finished = true
      const rest = received.slice(queued)
      queued = received.length
      if (rest.trim()) enqueue(rest)
      if (pending === 0) end()
    },
    stop() {
      if (controller.signal.aborted) return
      controller.abort()
      if (!fromFiles && canSpeak()) window.speechSynthesis.cancel()
      if (player) {
        player.onended = null
        player.onerror = null
        player.pause()
      }
      if (active === speaker) active = null
    }
  }

  active = speaker
  return speaker
}

/** Lee un texto completo. `onEnd` no se llama si se calla con `stopSpeaking`. */
export function speak(
  text: string,
  voiceId: string,
  onEnd: (error?: string) => void
): void {
  createSpeaker(voiceId, { onEnd }).finish(text)
}

/** Reproduce un audio ya listo (muestras de ElevenLabs). */
export function playAudio(url: string, onEnd: (error?: string) => void) {
  stopSpeaking()
  const player = new Audio(url)
  const stop = () => {
    player.onended = null
    player.onerror = null
    player.pause()
    if (active === entry) active = null
  }
  const entry = { stop }
  active = entry
  player.onended = () => {
    if (active === entry) active = null
    onEnd()
  }
  player.onerror = () => onEnd("No se pudo reproducir el audio.")
  player.play().catch(() => {
    if (active === entry) onEnd("El navegador no dejó reproducir el audio.")
  })
}

export function stopSpeaking(): void {
  active?.stop()
  active = null
  if (canSpeak()) window.speechSynthesis.cancel()
}

/** El WAV de un trozo con Piper (en el escritorio) y su URL local. */
async function synthesizeLocally(
  text: string,
  voiceId: string
): Promise<string> {
  const desktop = getDesktop()
  const voice = findLocalVoice(voiceId)
  if (typeof desktop?.synthesize !== "function" || !voice) {
    throw new Error("La voz local solo está en la app de escritorio.")
  }
  const wav = await desktop.synthesize(text, voice.id)
  return URL.createObjectURL(
    new Blob([wav as Uint8Array<ArrayBuffer>], { type: "audio/wav" })
  )
}

/** Pide a /api/speech el audio de un trozo y devuelve su URL local. */
async function fetchAudio(
  text: string,
  voiceId: string,
  signal: AbortSignal
): Promise<string> {
  const response = await fetch(apiUrl(SITE.routes.api.speech), {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(await apiHeaders()) },
    body: JSON.stringify({ voice: voiceId, text }),
    signal
  })
  if (!response.ok) throw new Error(await response.text())
  return URL.createObjectURL(await response.blob())
}

const RATE_KEY = "may-o:voice-rate"

/** La velocidad de la voz del navegador y la local (1 = normal), en este equipo. */
export function speechRate(): number {
  try {
    const rate = Number(localStorage.getItem(RATE_KEY))
    return rate >= 0.6 && rate <= 1.8 ? rate : 1
  } catch {
    return 1
  }
}

/** «Más despacio» / «más rápido»: cambia la velocidad un paso. */
export function changeSpeechRate(step: number): number {
  return setSpeechRate(speechRate() + step)
}

export function setSpeechRate(value: number): number {
  const rate = Math.round(Math.min(1.8, Math.max(0.6, value)) * 100) / 100
  try {
    localStorage.setItem(RATE_KEY, String(rate))
  } catch {}
  return rate
}
