// Copiado de may-o/src/libs/ai/efforts.ts (scripts/sync-shared.mjs). No editar aquí.
/** Cuánto razona el modelo antes de responder. */
export type Effort = "low" | "medium" | "high"

export const EFFORTS: { value: Effort; label: string; hint: string }[] = [
  { value: "low", label: "Bajo", hint: "Responde rápido" },
  { value: "medium", label: "Medio", hint: "Equilibrado" },
  { value: "high", label: "Alto", hint: "Piensa más, tarda más" }
]
