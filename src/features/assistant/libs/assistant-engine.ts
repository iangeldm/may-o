import { SITE } from "@/config/site"
import { startPcmCapture } from "@/libs/audio/pcm-capture"
import { SpeechSegmenter, createVad } from "@/libs/audio/vad"
import { SAMPLE_RATE } from "@/libs/audio/wav"

/*
 * El oído del asistente, sin React: el detector de voz corta cada frase que
 * oye el micrófono y la entrega según el modo.
 *
 *   "wake":    cada frase corta es una candidata: quien la recibe la
 *              transcribe y mira si empieza con «Mayo» (libs/wake-phrase.ts).
 *              Sigue así mientras piensa o habla, para poder interrumpirlo.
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
  stop: () => void
}

export async function startAssistantEngine(
  track: MediaStreamTrack,
  events: EngineEvents
): Promise<AssistantEngine> {
  const vad = await createVad()
  const segmenter = new SpeechSegmenter({
    endSilenceMs: SITE.assistant.wakePauseMs,
    maxSpeechMs: SITE.assistant.maxPhraseMs
  })

  let mode: EarMode = "wake"
  let stopped = false
  let queue = Promise.resolve()

  async function onChunk(chunk: Float32Array) {
    if (stopped || mode === "off") return
    const event = segmenter.push(chunk, await vad.process(chunk))
    if (!event) return
    if (event.type === "start" && mode === "command") events.onSpeechStart()
    if (event.type === "timeout" && mode === "command") events.onNoSpeech()
    if (event.type !== "end") return

    const endedAt = performance.now()
    if (mode === "command") return events.onPhrase(event.audio, endedAt)
    const ms = (event.audio.length / SAMPLE_RATE) * 1000
    if (ms <= SITE.assistant.wakeMaxPhraseMs) {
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
    stop() {
      stopped = true
      capture.stop()
    }
  }
}
