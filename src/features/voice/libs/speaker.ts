import { type AudioPlayer, createAudioPlayer } from "expo-audio"
import { File, Paths } from "expo-file-system"
import * as Speech from "expo-speech"
import {
  levelFromFrames,
  pulse,
  setLevel
} from "@/components/orb/libs/voice-level"
import { SITE } from "@/config/site"
import { apiFetch } from "@/libs/api"
import { toSpeechText } from "./speech-text"

/*
 * La voz de la IA (web: libs/speaker.ts). Ids: "browser:<voz>" (aquí, una voz
 * del sistema con expo-speech), "openai:nova" o "elevenlabs:<id>"; las de la
 * nube piden el audio a /api/speech y lo reproducen con expo-audio.
 */

function isCloudVoice(voiceId: string): boolean {
  return voiceId.startsWith("openai:") || voiceId.startsWith("elevenlabs:")
}

export function systemVoiceId(voiceId: string): string {
  return voiceId.replace(/^browser:/, "")
}

/** `add` pone en cola cada frase completa y `finish` lee lo que falte. */
export interface Speaker {
  add: (text: string) => void
  finish: (text?: string) => void
  /** Calla ya (sin llamar a `onEnd`). */
  stop: () => void
}

interface SpeakerEvents {
  onStart?: () => void
  onEnd?: (error?: string) => void
}

let active: { stop: () => void } | null = null

const MIN_CHUNK = SITE.voice.minChunkChars
const SENTENCE_END = /[.!?…;:](?=\s)|\n/g

export function createSpeaker(
  voiceId: string,
  { onStart, onEnd }: SpeakerEvents = {}
): Speaker {
  stopSpeaking()

  const controller = new AbortController()
  const cloud = isCloudVoice(voiceId)
  let received = ""
  let queued = 0
  let pending = 0
  let finished = false
  let started = false
  let ended = false

  const audios: Promise<string>[] = []
  let playing = false
  let player: AudioPlayer | null = null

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

    if (cloud) {
      audios.push(fetchAudio(text, voiceId, controller.signal))
      playNext()
      return
    }

    const voice = systemVoiceId(voiceId)
    Speech.speak(text, {
      voice: voice || undefined,
      language: voice ? undefined : "es-ES",
      onStart: () => {
        markStarted()
        pulse("ai")
      },
      // Un pulso por palabra (iOS y web; Android no avisa las palabras).
      onBoundary: () => pulse("ai"),
      onDone: partDone,
      onError: () => end("El equipo no pudo leer el texto.")
    })
  }

  async function playNext() {
    if (playing || audios.length === 0) return
    playing = true
    try {
      const uri = await audios.shift()!
      if (controller.signal.aborted) return
      player = createAudioPlayer(uri)
      const sampling = trackLevel(player)
      const subscription = player.addListener(
        "playbackStatusUpdate",
        (status) => {
          if (status.playing) markStarted()
          if (!status.didJustFinish) return
          subscription.remove()
          sampling?.remove()
          player?.remove()
          player = null
          playing = false
          partDone()
          playNext()
        }
      )
      player.play()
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
        const cut = (match.index ?? 0) + match[0].length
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
      if (!cloud) Speech.stop()
      player?.pause()
      player?.remove()
      player = null
      if (active === speaker) active = null
    }
  }

  active = speaker
  return speaker
}

/** Mide el audio de la nube para el orbe (si el equipo da las muestras). */
function trackLevel(player: AudioPlayer): { remove: () => void } | null {
  try {
    if (!player.isAudioSamplingSupported) return null
    player.setAudioSamplingEnabled(true)
    return player.addListener("audioSampleUpdate", ({ channels }) =>
      setLevel("ai", levelFromFrames(channels[0]?.frames ?? []))
    )
  } catch {
    return null
  }
}

/** Lee un texto completo. */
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
  const player = createAudioPlayer(url)
  const entry = {
    stop: () => {
      player.pause()
      player.remove()
    }
  }
  active = entry
  player.addListener("playbackStatusUpdate", (status) => {
    if (!status.didJustFinish) return
    if (active === entry) active = null
    player.remove()
    onEnd()
  })
  player.play()
}

export function stopSpeaking(): void {
  active?.stop()
  active = null
  Speech.stop()
}

/** Pide a /api/speech el audio de un trozo y lo guarda en caché. */
async function fetchAudio(
  text: string,
  voiceId: string,
  signal: AbortSignal
): Promise<string> {
  const response = await apiFetch(SITE.routes.api.speech, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ voice: voiceId, text }),
    signal
  })
  if (!response.ok) throw new Error(await response.text())
  const bytes = new Uint8Array(await response.arrayBuffer())
  const file = new File(Paths.cache, `voz-${crypto.randomUUID()}.mp3`)
  file.create()
  file.write(bytes)
  return file.uri
}
