/*
 * Volumen de cada voz ahora mismo (0 a 1), leído por el orbe en cada cuadro.
 * "ai": la voz de May-O (audio real en la nube; un pulso por palabra en el
 * navegador). "user": tu micrófono en la llamada.
 */

export type VoiceChannel = "ai" | "user"

// Un solo AudioContext para toda la app (el navegador limita cuántos hay).
let context: AudioContext | null = null
const analysers: Record<VoiceChannel, AnalyserNode | null> = {
  ai: null,
  user: null
}
const pulses: Record<VoiceChannel, { value: number; at: number }> = {
  ai: { value: 0, at: 0 },
  user: { value: 0, at: 0 }
}
const samples = new Uint8Array(512)

function getContext(): AudioContext | null {
  try {
    context ??= new AudioContext()
    if (context.state === "suspended") void context.resume()
    return context
  } catch {
    return null
  }
}

function createAnalyser(audioContext: AudioContext): AnalyserNode {
  const analyser = audioContext.createAnalyser()
  analyser.fftSize = 512
  analyser.smoothingTimeConstant = 0.6
  return analyser
}

/** Mide un `<audio>` de este sitio (`blob:`). Devuelve cómo dejar de medir. */
export function trackAudio(audio: HTMLAudioElement): () => void {
  const audioContext = getContext()
  if (!audioContext || audioContext.state !== "running") return () => {}
  if (!audio.src.startsWith("blob:")) return () => {}

  const source = audioContext.createMediaElementSource(audio)
  const analyser = createAnalyser(audioContext)
  source.connect(analyser)
  analyser.connect(audioContext.destination)
  analysers.ai = analyser

  return () => {
    if (analysers.ai === analyser) analysers.ai = null
  }
}

/** Mide la pista de tu micrófono. */
export function trackMicrophone(track: MediaStreamTrack): () => void {
  const audioContext = getContext()
  if (!audioContext) return () => {}

  const source = audioContext.createMediaStreamSource(new MediaStream([track]))
  const analyser = createAnalyser(audioContext)
  source.connect(analyser)
  analysers.user = analyser

  return () => {
    source.disconnect()
    if (analysers.user === analyser) analysers.user = null
  }
}

/** Un golpe de volumen (p. ej. cada palabra de una voz del navegador). */
export function pulse(channel: VoiceChannel, strength = 0.7): void {
  pulses[channel] = { value: strength, at: performance.now() }
}

export function readLevel(channel: VoiceChannel): number {
  let level = 0

  const analyser = analysers[channel]
  if (analyser) {
    analyser.getByteTimeDomainData(samples)
    let sum = 0
    for (const sample of samples) {
      const value = (sample - 128) / 128
      sum += value * value
    }
    level = Math.min(Math.sqrt(sum / samples.length) * 4, 1)
  }

  const { value, at } = pulses[channel]
  const faded = value * Math.max(0, 1 - (performance.now() - at) / 350)

  return Math.max(level, faded)
}
