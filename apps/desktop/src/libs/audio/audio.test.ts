import { describe, expect, it } from "vitest"
import { cleanTranscript, whisperLanguage } from "./transcript"
import { SpeechSegmenter } from "./vad"
import { encodeWav, joinSamples } from "./wav"

// Un trozo de 80 ms (1280 muestras) lleno de un valor.
const chunk = (value = 0.1) => new Float32Array(1280).fill(value)

describe("encodeWav", () => {
  it("escribe la cabecera de un WAV de 16 kHz en mono", () => {
    const wav = encodeWav(new Float32Array([0, 1, -1]))
    const view = new DataView(wav)
    const text = (offset: number) =>
      String.fromCharCode(...new Uint8Array(wav, offset, 4))
    expect(text(0)).toBe("RIFF")
    expect(text(8)).toBe("WAVE")
    expect(view.getUint32(24, true)).toBe(16_000)
    expect(view.getUint32(40, true)).toBe(6)
    expect(view.getInt16(46, true)).toBe(0x7fff)
    expect(view.getInt16(48, true)).toBe(-0x8000)
  })

  it("une trozos en orden", () => {
    expect([
      ...joinSamples([new Float32Array([1]), new Float32Array([2, 3])])
    ]).toEqual([1, 2, 3])
  })
})

describe("transcript", () => {
  it("deja solo el idioma", () => {
    expect(whisperLanguage("es-CO")).toBe("es")
    expect(whisperLanguage("")).toBe("auto")
  })

  it("descarta lo que whisper inventa en el silencio", () => {
    expect(cleanTranscript("[Música]")).toBe("")
    expect(
      cleanTranscript(" Subtítulos realizados por la comunidad de Amara.org")
    ).toBe("")
    expect(cleanTranscript("¡Gracias por ver!")).toBe("")
  })

  it("conserva una frase real sin las marcas", () => {
    expect(cleanTranscript("(risas) ¿Qué hora es?")).toBe("¿Qué hora es?")
  })
})

describe("SpeechSegmenter", () => {
  it("entrega la frase después del silencio, con el audio de antes", () => {
    const segmenter = new SpeechSegmenter({ endSilenceMs: 240, preRollMs: 160 })
    expect(segmenter.push(chunk(), 0.1)).toBeNull()
    expect(segmenter.push(chunk(), 0.9)).toEqual({ type: "start" })
    for (let index = 0; index < 4; index += 1) segmenter.push(chunk(), 0.9)
    segmenter.push(chunk(), 0.1)
    segmenter.push(chunk(), 0.1)
    const event = segmenter.push(chunk(), 0.1)
    expect(event?.type).toBe("end")
    // 1 de antes + 5 de voz + 3 de silencio.
    if (event?.type === "end") expect(event.audio.length).toBe(1280 * 9)
  })

  it("descarta un ruido corto", () => {
    const segmenter = new SpeechSegmenter({
      endSilenceMs: 160,
      minSpeechMs: 400
    })
    segmenter.push(chunk(), 0.9)
    segmenter.push(chunk(), 0.1)
    expect(segmenter.push(chunk(), 0.1)).toEqual({ type: "discard" })
  })

  it("avisa si nadie habla a tiempo", () => {
    const segmenter = new SpeechSegmenter({
      endSilenceMs: 500,
      noSpeechTimeoutMs: 240
    })
    segmenter.push(chunk(), 0)
    segmenter.push(chunk(), 0)
    expect(segmenter.push(chunk(), 0)).toEqual({ type: "timeout" })
  })

  it("corta una frase demasiado larga", () => {
    const segmenter = new SpeechSegmenter({
      endSilenceMs: 500,
      maxSpeechMs: 400
    })
    segmenter.push(chunk(), 0.9)
    const events = Array.from({ length: 5 }, () => segmenter.push(chunk(), 0.9))
    expect(events.some((event) => event?.type === "end")).toBe(true)
  })
})
