import type { InferenceSession } from "onnxruntime-web"
import { type OrtModule, loadModel, loadOrt } from "./onnx"
import { SAMPLE_RATE, joinSamples } from "./wav"

/*
 * Detector de voz: Silero VAD (local, ~2 MB) dice qué tan probable es que cada
 * trozo sea voz, y `SpeechSegmenter` decide cuándo empezó y terminó una frase.
 */

const VAD_URL = "/voice/silero_vad.onnx"
// Silero v4 trabaja con ventanas de 512 muestras (32 ms) a 16 kHz.
const WINDOW = 512

export interface Vad {
  /** La probabilidad de voz (0 a 1) del trozo, el máximo de sus ventanas. */
  process: (chunk: Float32Array) => Promise<number>
  reset: () => void
}

export async function createVad(): Promise<Vad> {
  const [ort, session] = await Promise.all([loadOrt(), loadModel(VAD_URL)])
  return new SileroVad(ort, session)
}

class SileroVad implements Vad {
  private h: Float32Array
  private c: Float32Array
  private rest = new Float32Array(0)
  private last = 0

  constructor(
    private ort: OrtModule,
    private session: InferenceSession
  ) {
    this.h = new Float32Array(2 * 64)
    this.c = new Float32Array(2 * 64)
  }

  async process(chunk: Float32Array) {
    let samples = joinSamples([this.rest, chunk])
    let best = -1
    while (samples.length >= WINDOW) {
      best = Math.max(best, await this.run(samples.subarray(0, WINDOW)))
      samples = samples.subarray(WINDOW)
    }
    this.rest = samples.slice()
    if (best >= 0) this.last = best
    return this.last
  }

  reset() {
    this.h.fill(0)
    this.c.fill(0)
    this.rest = new Float32Array(0)
    this.last = 0
  }

  private async run(window: Float32Array) {
    const { Tensor } = this.ort
    const result = await this.session.run({
      input: new Tensor("float32", window, [1, WINDOW]),
      sr: new Tensor("int64", BigInt64Array.from([BigInt(SAMPLE_RATE)]), []),
      h: new Tensor("float32", this.h, [2, 1, 64]),
      c: new Tensor("float32", this.c, [2, 1, 64])
    })
    this.h = result.hn.data as Float32Array
    this.c = result.cn.data as Float32Array
    return (result.output.data as Float32Array)[0] ?? 0
  }
}

export interface SegmenterOptions {
  /** Probabilidad desde la que un trozo cuenta como voz. */
  threshold?: number
  /** Silencio que da la frase por terminada. */
  endSilenceMs: number
  /** Frases más cortas se descartan (un golpe, una tos). */
  minSpeechMs?: number
  /** Tope de una frase: al llegar, se entrega tal cual. */
  maxSpeechMs?: number
  /** Audio de antes de que empezara la voz (para no cortar la primera sílaba). */
  preRollMs?: number
  /** Si nadie habla en este tiempo, avisa `timeout` (0 = espera siempre). */
  noSpeechTimeoutMs?: number
}

export type SegmenterEvent =
  | { type: "start" }
  | { type: "end"; audio: Float32Array; speechMs: number }
  | { type: "discard" }
  | { type: "timeout" }

/** Corta frases a partir de trozos de audio y su probabilidad de voz. */
export class SpeechSegmenter {
  private options: Required<SegmenterOptions>
  private preRoll: Float32Array[] = []
  private chunks: Float32Array[] = []
  private speaking = false
  private speechMs = 0
  private silenceMs = 0
  private waitedMs = 0

  constructor(options: SegmenterOptions) {
    this.options = {
      threshold: 0.5,
      minSpeechMs: 250,
      maxSpeechMs: 30_000,
      preRollMs: 320,
      noSpeechTimeoutMs: 0,
      ...options
    }
  }

  get isSpeaking() {
    return this.speaking
  }

  /** Cambia la pausa que cierra la frase (también la que está en curso). */
  setEndSilence(ms: number) {
    this.options.endSilenceMs = ms
  }

  /** Cambia cuánto espera a que hables (0 = siempre) y empieza a contar de nuevo. */
  setNoSpeechTimeout(ms: number) {
    this.options.noSpeechTimeoutMs = ms
    this.waitedMs = 0
  }

  push(chunk: Float32Array, probability: number): SegmenterEvent | null {
    const ms = (chunk.length / SAMPLE_RATE) * 1000
    const { threshold } = this.options
    const voice = probability >= threshold
    // Para seguir en una frase basta menos (la voz baja al final de las palabras).
    const stillVoice = probability >= threshold - 0.15

    if (!this.speaking) {
      this.preRoll.push(chunk)
      while (this.preRoll.length * ms > this.options.preRollMs) {
        this.preRoll.shift()
      }
      if (voice) {
        this.speaking = true
        this.chunks = [...this.preRoll]
        this.preRoll = []
        this.speechMs = ms
        this.silenceMs = 0
        return { type: "start" }
      }
      this.waitedMs += ms
      const { noSpeechTimeoutMs } = this.options
      if (noSpeechTimeoutMs && this.waitedMs >= noSpeechTimeoutMs) {
        this.waitedMs = 0
        return { type: "timeout" }
      }
      return null
    }

    this.chunks.push(chunk)
    if (stillVoice) {
      this.speechMs += ms + this.silenceMs
      this.silenceMs = 0
    } else {
      this.silenceMs += ms
    }

    if (this.speechMs >= this.options.maxSpeechMs) return this.finish()
    if (this.silenceMs < this.options.endSilenceMs) return null
    if (this.speechMs < this.options.minSpeechMs) {
      this.reset()
      return { type: "discard" }
    }
    return this.finish()
  }

  /** Vuelve a esperar voz (y reinicia la cuenta del `timeout`). */
  reset() {
    this.speaking = false
    this.chunks = []
    this.preRoll = []
    this.speechMs = 0
    this.silenceMs = 0
    this.waitedMs = 0
  }

  private finish(): SegmenterEvent {
    const audio = joinSamples(this.chunks)
    const speechMs = this.speechMs
    this.reset()
    return { type: "end", audio, speechMs }
  }
}
