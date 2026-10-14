/*
 * Volumen de cada voz ahora mismo (0 a 1), leído por el orbe en cada cuadro
 * (web: components/orb/libs/voice-level.ts, que mide con AudioContext).
 * "ai": la voz de May-O (las muestras del audio de la nube, o un pulso por
 * palabra con las voces del sistema). "user": el micrófono, con el volumen
 * que da el reconocimiento de voz.
 */

export type VoiceChannel = "ai" | "user"

const levels: Record<VoiceChannel, { value: number; at: number }> = {
  ai: { value: 0, at: 0 },
  user: { value: 0, at: 0 }
}
const pulses: Record<VoiceChannel, { value: number; at: number }> = {
  ai: { value: 0, at: 0 },
  user: { value: 0, at: 0 }
}

// Un volumen medido vale hasta que llega el siguiente (o se queda viejo).
const LEVEL_TTL = 250

/** Volumen medido (0 a 1). */
export function setLevel(channel: VoiceChannel, value: number): void {
  levels[channel] = {
    value: Math.min(Math.max(value, 0), 1),
    at: performance.now()
  }
}

/** Volumen de unas muestras PCM (-1 a 1), como el RMS de la web. */
export function levelFromFrames(frames: number[]): number {
  if (frames.length === 0) return 0
  let sum = 0
  for (const value of frames) sum += value * value
  return Math.min(Math.sqrt(sum / frames.length) * 4, 1)
}

/** Un golpe de volumen (p. ej. cada palabra de una voz del sistema). */
export function pulse(channel: VoiceChannel, strength = 0.7): void {
  pulses[channel] = { value: strength, at: performance.now() }
}

export function readLevel(channel: VoiceChannel): number {
  const now = performance.now()
  const level = levels[channel]
  const measured = now - level.at < LEVEL_TTL ? level.value : 0
  const { value, at } = pulses[channel]
  const faded = value * Math.max(0, 1 - (now - at) / 350)
  return Math.max(measured, faded)
}
