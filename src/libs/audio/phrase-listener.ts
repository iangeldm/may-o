import { startPcmCapture } from "./pcm-capture"
import { type SegmenterOptions, SpeechSegmenter, createVad } from "./vad"

/*
 * Escucha un micrófono y entrega cada frase completa (audio de 16 kHz) cuando
 * la persona hace una pausa. Lo usan el dictado y la llamada en el escritorio.
 */

interface PhraseListenerOptions extends SegmenterOptions {
  track: MediaStreamTrack
  /** Empezó a hablar. */
  onStart?: () => void
  onPhrase: (audio: Float32Array) => void
  /** Habló algo demasiado corto para ser una frase. */
  onDiscard?: () => void
}

export interface PhraseListener {
  stop: () => void
}

export async function startPhraseListener({
  track,
  onStart,
  onPhrase,
  onDiscard,
  ...segmenterOptions
}: PhraseListenerOptions): Promise<PhraseListener> {
  const vad = await createVad()
  const segmenter = new SpeechSegmenter(segmenterOptions)
  // Las inferencias van en orden: un trozo espera a que termine el anterior.
  let queue = Promise.resolve()
  let stopped = false

  const capture = await startPcmCapture(track, (chunk) => {
    queue = queue.then(async () => {
      if (stopped) return
      const event = segmenter.push(chunk, await vad.process(chunk))
      if (event?.type === "start") onStart?.()
      if (event?.type === "discard") onDiscard?.()
      if (event?.type === "end") onPhrase(event.audio)
    })
  })

  return {
    stop() {
      stopped = true
      capture.stop()
    }
  }
}
