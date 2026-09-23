import type { Effort } from "../types"

/** Niveles de esfuerzo de razonamiento, en orden. */
export const EFFORTS: { value: Effort; label: string; hint: string }[] = [
  { value: "low", label: "Bajo", hint: "Responde rápido" },
  { value: "medium", label: "Medio", hint: "Equilibrado" },
  { value: "high", label: "Alto", hint: "Piensa más, tarda más" }
]
