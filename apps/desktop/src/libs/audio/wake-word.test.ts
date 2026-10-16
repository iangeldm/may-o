import { readFileSync } from "node:fs"
import path from "node:path"
import * as ort from "onnxruntime-web"
import { beforeAll, describe, expect, it } from "vitest"
import { OpenWakeWord, WAKE_CHUNK } from "./wake-word"

/*
 * El detector de «Mayo» con los modelos de verdad (public/voice/) sobre dos
 * audios de Piper (voz es_ES-davefx, CC0): «Oye Mayo.» y una frase cualquiera.
 * Si se vuelve a entrenar hey_mayo.onnx y esto falla, el modelo nuevo empeoró.
 */

const VOICE = path.join(process.cwd(), "public", "voice")
const FIXTURES = path.join(__dirname, "fixtures")

let detector: OpenWakeWord

beforeAll(async () => {
  ort.env.wasm.numThreads = 1
  const load = (name: string) =>
    ort.InferenceSession.create(readFileSync(path.join(VOICE, name)))
  detector = new OpenWakeWord(ort, {
    mel: await load("melspectrogram.onnx"),
    embedding: await load("embedding_model.onnx"),
    classifier: await load("hey_mayo.onnx")
  })
})

/** El puntaje más alto del audio, con 1,5 s de silencio antes y 1 s después. */
async function peak(file: string) {
  const buffer = readFileSync(path.join(FIXTURES, file))
  const pcm = new Int16Array(
    buffer.buffer,
    buffer.byteOffset + 44,
    (buffer.length - 44) >> 1
  )
  const audio = new Float32Array(pcm.length + 40_000)
  pcm.forEach((value, index) => (audio[24_000 + index] = value / 32_768))
  detector.reset()
  let best = 0
  for (let start = 0; start + WAKE_CHUNK <= audio.length; start += WAKE_CHUNK) {
    best = Math.max(
      best,
      await detector.process(audio.subarray(start, start + WAKE_CHUNK))
    )
  }
  return best
}

describe("OpenWakeWord", () => {
  it("oye «Oye Mayo»", async () => {
    expect(await peak("wake-mayo.wav")).toBeGreaterThan(0.5)
  })

  it("no se activa con una frase cualquiera", async () => {
    expect(await peak("wake-otra.wav")).toBeLessThan(0.2)
  })

  it("no decide nada hasta juntar ~1,3 s de audio", async () => {
    detector.reset()
    const silence = new Float32Array(WAKE_CHUNK)
    for (let step = 0; step < 15; step += 1) {
      expect(await detector.process(silence)).toBe(0)
    }
  })

  it("acepta trozos de cualquier tamaño", async () => {
    detector.reset()
    const odd = new Float32Array(500)
    expect(await detector.process(odd)).toBe(0)
    expect(await detector.process(odd)).toBe(0)
  })
})
