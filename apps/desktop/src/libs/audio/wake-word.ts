import type { InferenceSession } from "onnxruntime-web"
import { type OrtModule, loadModel, loadOrt } from "./onnx"

/*
 * Palabra de activación con openWakeWord (https://github.com/dscripka/openWakeWord):
 * tres modelos ONNX pequeños que corren en cada trozo de 80 ms sin pasar por
 * whisper.
 *
 *   audio → melspectrogram.onnx → 32 bandas por cada 10 ms
 *         → embedding_model.onnx → 96 números por cada 80 ms (con 760 ms de contexto)
 *         → hey_mayo.onnx        → la probabilidad de que se dijo «Hey Mayo»
 *                                  (mira los últimos 16 embeddings, ~1,3 s)
 *
 * Los dos primeros son los de openWakeWord (iguales para cualquier palabra);
 * el tercero se entrena para «Mayo» (scripts/wake-word/). Es una réplica de
 * `AudioFeatures` de openwakeword/utils.py en modo streaming.
 */

const MEL_URL = "/voice/melspectrogram.onnx"
const EMBEDDING_URL = "/voice/embedding_model.onnx"
export const WAKE_MODEL_URL = "/voice/hey_mayo.onnx"

/** 1280 muestras = 80 ms a 16 kHz: el paso de openWakeWord. */
export const WAKE_CHUNK = 1280
// El melspectrograma necesita 3 ventanas de 10 ms del trozo anterior.
const MEL_CONTEXT = 160 * 3
const MEL_BANDS = 32
// El embedding mira 76 ventanas del melspectrograma (760 ms).
const EMBEDDING_WINDOW = 76
const EMBEDDING_SIZE = 96
// Los modelos de openWakeWord esperan audio en enteros de 16 bits.
const INT16 = 32_767

export interface WakeWord {
  /** Trozos de 16 kHz → la probabilidad (0 a 1) más alta de los pasos completos. */
  process: (chunk: Float32Array) => Promise<number>
  reset: () => void
}

/** `null` si falta el modelo de la palabra (sigue el plan B: whisper). */
export async function createWakeWord(
  modelUrl = WAKE_MODEL_URL
): Promise<WakeWord | null> {
  try {
    const [ort, mel, embedding, classifier] = await Promise.all([
      loadOrt(),
      loadModel(MEL_URL),
      loadModel(EMBEDDING_URL),
      loadModel(modelUrl)
    ])
    return new OpenWakeWord(ort, { mel, embedding, classifier })
  } catch {
    return null
  }
}

interface Sessions {
  mel: InferenceSession
  embedding: InferenceSession
  classifier: InferenceSession
}

export class OpenWakeWord implements WakeWord {
  // Lo que sobró del último trozo (si no llegó en pasos exactos de 80 ms).
  private pending = new Float32Array(0)
  // Las últimas 3 ventanas de audio (para el melspectrograma del paso nuevo).
  private context = new Float32Array(MEL_CONTEXT)
  private mel: Float32Array[] = []
  private features: Float32Array[] = []
  private readonly frames: number

  constructor(
    private ort: OrtModule,
    private sessions: Sessions
  ) {
    const [input] = sessions.classifier.inputNames
    const shape = metadataShape(sessions.classifier, input)
    this.frames = typeof shape?.[1] === "number" ? shape[1] : 16
    this.reset()
  }

  async process(chunk: Float32Array) {
    let samples = new Float32Array(this.pending.length + chunk.length)
    samples.set(this.pending)
    samples.set(chunk, this.pending.length)
    let best = 0
    while (samples.length >= WAKE_CHUNK) {
      best = Math.max(best, await this.step(samples.subarray(0, WAKE_CHUNK)))
      samples = samples.subarray(WAKE_CHUNK)
    }
    this.pending = samples.slice()
    return best
  }

  reset() {
    this.pending = new Float32Array(0)
    this.context = new Float32Array(MEL_CONTEXT)
    // openWakeWord arranca con unos (silencio en la escala de su melspectrograma).
    this.mel = Array.from({ length: EMBEDDING_WINDOW }, () =>
      new Float32Array(MEL_BANDS).fill(1)
    )
    this.features = []
  }

  private async step(chunk: Float32Array) {
    const audio = new Float32Array(MEL_CONTEXT + WAKE_CHUNK)
    audio.set(this.context)
    for (let index = 0; index < chunk.length; index += 1) {
      audio[MEL_CONTEXT + index] = chunk[index] * INT16
    }
    this.context = audio.slice(-MEL_CONTEXT)

    this.mel.push(...(await this.melFrames(audio)))
    this.mel.splice(0, this.mel.length - EMBEDDING_WINDOW)
    this.features.push(await this.embedding())
    this.features.splice(0, this.features.length - this.frames)
    // Hasta juntar ~1,3 s de audio el modelo no tiene con qué decidir.
    if (this.features.length < this.frames) return 0
    return this.classify()
  }

  private async melFrames(audio: Float32Array) {
    const { Tensor } = this.ort
    const { mel } = this.sessions
    const result = await mel.run({
      [mel.inputNames[0]]: new Tensor("float32", audio, [1, audio.length])
    })
    const data = result[mel.outputNames[0]].data as Float32Array
    const frames: Float32Array[] = []
    for (let start = 0; start < data.length; start += MEL_BANDS) {
      // La misma escala que openwakeword/utils.py (`spec / 10 + 2`).
      frames.push(
        data.slice(start, start + MEL_BANDS).map((value) => value / 10 + 2)
      )
    }
    return frames
  }

  private async embedding() {
    const { Tensor } = this.ort
    const { embedding } = this.sessions
    const input = new Float32Array(EMBEDDING_WINDOW * MEL_BANDS)
    this.mel.forEach((frame, index) => input.set(frame, index * MEL_BANDS))
    const result = await embedding.run({
      [embedding.inputNames[0]]: new Tensor("float32", input, [
        1,
        EMBEDDING_WINDOW,
        MEL_BANDS,
        1
      ])
    })
    return (result[embedding.outputNames[0]].data as Float32Array).slice(
      0,
      EMBEDDING_SIZE
    )
  }

  private async classify() {
    const { Tensor } = this.ort
    const { classifier } = this.sessions
    const input = new Float32Array(this.frames * EMBEDDING_SIZE)
    this.features.forEach((frame, index) =>
      input.set(frame, index * EMBEDDING_SIZE)
    )
    const result = await classifier.run({
      [classifier.inputNames[0]]: new Tensor("float32", input, [
        1,
        this.frames,
        EMBEDDING_SIZE
      ])
    })
    return (result[classifier.outputNames[0]].data as Float32Array)[0] ?? 0
  }
}

/** La forma de una entrada, si la versión de onnxruntime la expone. */
function metadataShape(session: InferenceSession, name: string) {
  const metadata = (
    session as unknown as {
      inputMetadata?: { name: string; shape?: (number | string)[] }[]
    }
  ).inputMetadata
  return metadata?.find((item) => item.name === name)?.shape
}
