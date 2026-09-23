/** Parte de la demo "Escríbele o háblale" (la mueve el scroll). */
export type DemoStage = "intro" | "asking" | "thinking" | "answering" | "done"

export interface ShowcaseProvider {
  id: string
  name: string
  description: string
}
