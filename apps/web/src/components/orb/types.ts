/** Qué está haciendo May-O (el orbe lo muestra). `asleep`: micrófono en pausa o sin escuchar. */
export type OrbState = "idle" | "listening" | "thinking" | "speaking" | "asleep"

/** Aspecto del orbe: `plasma` (predeterminado), `core` (anillos) o `sphere` (sólida). */
export type OrbVariant = "plasma" | "core" | "sphere"

export interface OrbScene {
  setState: (state: OrbState) => void
  dispose: () => void
}
