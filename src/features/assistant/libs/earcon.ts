/*
 * Los sonidos cortos del asistente (sin archivos): despertó, te dejó de
 * escuchar, algo salió mal. Dos tonos suaves, como un respiro, no un pitido.
 */

type Earcon = "wake" | "done" | "error"

const NOTES: Record<Earcon, { frequency: number; at: number }[]> = {
  // Sube: "te escucho".
  wake: [
    { frequency: 660, at: 0 },
    { frequency: 990, at: 0.09 }
  ],
  // Baja: "ya entendí".
  done: [
    { frequency: 880, at: 0 },
    { frequency: 587, at: 0.08 }
  ],
  error: [
    { frequency: 330, at: 0 },
    { frequency: 247, at: 0.12 }
  ]
}

let context: AudioContext | null = null

export function playEarcon(kind: Earcon, volume = 0.08): void {
  try {
    context ??= new AudioContext()
    const now = context.currentTime
    for (const note of NOTES[kind]) {
      const oscillator = context.createOscillator()
      const gain = context.createGain()
      oscillator.type = "sine"
      oscillator.frequency.value = note.frequency
      gain.gain.setValueAtTime(0, now + note.at)
      gain.gain.linearRampToValueAtTime(volume, now + note.at + 0.015)
      gain.gain.exponentialRampToValueAtTime(0.0001, now + note.at + 0.22)
      oscillator.connect(gain).connect(context.destination)
      oscillator.start(now + note.at)
      oscillator.stop(now + note.at + 0.25)
    }
  } catch {}
}
