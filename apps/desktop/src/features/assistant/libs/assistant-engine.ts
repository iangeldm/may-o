import { SITE } from "@/config/site"
import { startPcmCapture } from "@/libs/audio/pcm-capture"
import { SpeechSegmenter, createVad } from "@/libs/audio/vad"
import { createWakeWord } from "@/libs/audio/wake-word"
import { SAMPLE_RATE } from "@/libs/audio/wav"

/*
 * El oído del asistente, sin React: el detector de voz corta cada frase que
 * oye el micrófono y la entrega según el modo.
 *
 *   "wake":    cada frase corta es una candidata: quien la recibe la
 *              transcribe y mira si empieza con «Mayo» (libs/wake-phrase.ts).
 *              Con el detector ligero (openWakeWord, libs/audio/wake-word.ts)
 *              solo son candidatas las frases donde sonó «Mayo»: whisper ya
 *              no corre con cada frase que se dice cerca (la tele, una
 *              llamada). Sigue así mientras piensa o habla, para poder
 *              interrumpirlo.
 *   "command": ya despertó: la frase es lo que pides. Si no hablas a tiempo,
 *              avisa `onNoSpeech`.
 *   "off":     no hace nada con el audio (el micrófono sigue abierto).
 *
 * Es un solo detector para los dos modos: si despierta mientras sigues
 * hablando («Mayo… abre Spotify»), esa frase en curso ya cuenta como pedido.
 */

export type EarMode = "wake" | "command" | "off"

interface EngineEvents {
  /** En "wake": una frase que quizás empezó llamándolo. */
  onCandidate: (audio: Float32Array, endedAt: number) => void
  onSpeechStart: () => void
  /** En "command": tu frase terminó (y cuándo dejaste de hablar, performance.now). */
  onPhrase: (audio: Float32Array, endedAt: number) => void
  onNoSpeech: () => void
}

export interface AssistantEngine {
  /** `timeoutMs`: en "command", cuánto espera a que hables. */
  setMode: (mode: EarMode, timeoutMs?: number) => void
  /** Desde qué puntaje del detector ligero una frase es candidata. */
  setWakeThreshold: (threshold: number) => void
  /** Si el detector ligero cargó (si no, todas las frases son candidatas). */
  hasWakeModel: boolean
  stop: () => void
}

interface EngineOptions {
  /** Usar el detector ligero de «Mayo» si su modelo está. */
  wakeModel: boolean
  wakeThreshold: number
}

export async function startAssistantEngine(
  track: MediaStreamTrack,
  events: EngineEvents,
  options: EngineOptions
): Promise<AssistantEngine> {
  const [vad, wakeWord] = await Promise.all([
    createVad(),
    options.wakeModel ? createWakeWord() : Promise.resolve(null)
  ])
  const segmenter = new SpeechSegmenter({
    endSilenceMs: SITE.assistant.wakePauseMs,
    maxSpeechMs: SITE.assistant.maxPhraseMs
  })

  let mode: EarMode = "wake"
  let stopped = false
  let queue = Promise.resolve()
  let wakeThreshold = options.wakeThreshold
  // Sonó «Mayo» en la frase en curso (o justo antes de que empezara).
  let heardName = false

  async function onChunk(chunk: Float32Array) {
    if (stopped || mode === "off") return
    const [probability, score] = await Promise.all([
      vad.process(chunk),
      // Corre siempre (también en "command") para no perder el contexto de 1,3 s.
      wakeWord?.process(chunk) ?? 0
    ])
    if (score >= wakeThreshold) heardName = true
    const event = segmenter.push(chunk, probability)
    if (!event) return
    if (event.type === "discard") heardName = false
    if (event.type === "start" && mode === "command") events.onSpeechStart()
    if (event.type === "timeout" && mode === "command") events.onNoSpeech()
    if (event.type !== "end") return

    const endedAt = performance.now()
    const named = heardName
    heardName = false
    if (mode === "command") return events.onPhrase(event.audio, endedAt)
    const ms = (event.audio.length / SAMPLE_RATE) * 1000
    if (ms <= SITE.assistant.wakeMaxPhraseMs && (!wakeWord || named)) {
      events.onCandidate(event.audio, endedAt)
    }
  }

  const capture = await startPcmCapture(track, (chunk) => {
    queue = queue.then(() => onChunk(chunk)).catch(() => {})
  })

  return {
    setMode(next, timeoutMs = 0) {
      mode = next
      segmenter.setEndSilence(
        next === "command"
          ? SITE.assistant.commandPauseMs
          : SITE.assistant.wakePauseMs
      )
      segmenter.setNoSpeechTimeout(next === "command" ? timeoutMs : 0)
    },
    setWakeThreshold(threshold) {
      wakeThreshold = threshold
    },
    hasWakeModel: Boolean(wakeWord),
    stop() {
      stopped = true
      capture.stop()
    }
  }
}
