import { SAMPLE_RATE } from "./wav"

/*
 * Toma el audio de una pista del micrófono ya convertido a 16 kHz (Chromium
 * cambia la frecuencia al crear el AudioContext) y lo entrega en trozos de
 * 80 ms, el tamaño que usan la palabra de activación y el detector de voz.
 */

/** 1280 muestras = 80 ms a 16 kHz. */
export const CHUNK_SAMPLES = 1280

// El AudioWorklet manda cada bloque de 128 muestras al hilo principal.
const WORKLET = `
class Capture extends AudioWorkletProcessor {
  process(inputs) {
    const channel = inputs[0] && inputs[0][0]
    if (channel) this.port.postMessage(channel.slice(0))
    return true
  }
}
registerProcessor("mayo-capture", Capture)
`

export interface PcmCapture {
  stop: () => void
}

export async function startPcmCapture(
  track: MediaStreamTrack,
  onChunk: (chunk: Float32Array) => void
): Promise<PcmCapture> {
  const context = new AudioContext({ sampleRate: SAMPLE_RATE })
  const url = URL.createObjectURL(
    new Blob([WORKLET], { type: "application/javascript" })
  )
  try {
    await context.audioWorklet.addModule(url)
  } finally {
    URL.revokeObjectURL(url)
  }

  const source = context.createMediaStreamSource(new MediaStream([track]))
  const node = new AudioWorkletNode(context, "mayo-capture")
  let pending = new Float32Array(CHUNK_SAMPLES)
  let filled = 0

  node.port.onmessage = ({ data }: MessageEvent<Float32Array>) => {
    let offset = 0
    while (offset < data.length) {
      const take = Math.min(CHUNK_SAMPLES - filled, data.length - offset)
      pending.set(data.subarray(offset, offset + take), filled)
      filled += take
      offset += take
      if (filled === CHUNK_SAMPLES) {
        onChunk(pending)
        pending = new Float32Array(CHUNK_SAMPLES)
        filled = 0
      }
    }
  }
  source.connect(node)
  // Sin salida conectada algunos navegadores no llaman a process().
  const mute = context.createGain()
  mute.gain.value = 0
  node.connect(mute).connect(context.destination)
  if (context.state === "suspended") await context.resume()

  return {
    stop() {
      node.port.onmessage = null
      source.disconnect()
      node.disconnect()
      void context.close()
    }
  }
}
