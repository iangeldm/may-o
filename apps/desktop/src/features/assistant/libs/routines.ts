import { z } from "zod"
import { normalize } from "./commands"
import { DESKTOP_TOOLS } from "./desktop-tools"

/*
 * Rutinas: una frase ("modo trabajo") que hace varias cosas seguidas sin
 * pasar por el modelo, salvo las preguntas ("ask"), que van juntas al final.
 */

const toolName = z.enum(
  Object.keys(DESKTOP_TOOLS) as [
    keyof typeof DESKTOP_TOOLS,
    ...(keyof typeof DESKTOP_TOOLS)[]
  ]
)

export const routineStepSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("say"), text: z.string().min(1).max(300) }),
  z.object({
    kind: z.literal("action"),
    tool: toolName,
    input: z.record(z.string(), z.unknown()).default({})
  }),
  z.object({ kind: z.literal("ask"), prompt: z.string().min(1).max(600) })
])

export const routineSchema = z.object({
  name: z.string().trim().min(1).max(60),
  phrases: z.array(z.string().trim().min(2).max(80)).min(1).max(10),
  steps: z.array(routineStepSchema).min(1).max(12),
  enabled: z.boolean().default(true)
})

export type RoutineStep = z.infer<typeof routineStepSchema>
export type RoutineInput = z.infer<typeof routineSchema>

export interface Routine extends RoutineInput {
  id: string
}

// Parecido mínimo (palabras en común) para aceptar una frase dicha distinto.
const SIMILARITY = 0.8

/** La rutina cuya frase dijiste (exacta, contenida o casi igual). */
export function matchRoutine(
  text: string,
  routines: Routine[]
): Routine | null {
  const said = normalize(text)
  if (!said) return null
  let best: { routine: Routine; score: number } | null = null
  for (const routine of routines) {
    if (!routine.enabled) continue
    for (const phrase of routine.phrases) {
      const target = normalize(phrase)
      if (!target) continue
      const score =
        said === target
          ? 1
          : said.includes(target)
            ? 0.95
            : overlap(said, target)
      if (score >= SIMILARITY && (!best || score > best.score)) {
        best = { routine, score }
      }
    }
  }
  return best?.routine ?? null
}

/** Qué tanto se parecen dos frases por sus palabras (0 a 1). */
function overlap(a: string, b: string) {
  const left = new Set(a.split(" "))
  const right = new Set(b.split(" "))
  const shared = [...left].filter((word) => right.has(word)).length
  return shared / Math.max(left.size, right.size)
}

/** Las rutinas de ejemplo de la pestaña Asistente. */
export const ROUTINE_TEMPLATES: RoutineInput[] = [
  {
    name: "Modo trabajo",
    phrases: ["modo trabajo", "a trabajar"],
    enabled: true,
    steps: [
      {
        kind: "action",
        tool: "pc_open_app",
        input: { name: "Visual Studio Code" }
      },
      { kind: "action", tool: "pc_media", input: { action: "play_pause" } },
      { kind: "say", text: "Listo, a trabajar." },
      {
        kind: "ask",
        prompt:
          "Si tengo calendario conectado, dime mis próximas dos reuniones de hoy."
      }
    ]
  },
  {
    name: "Buenos días",
    phrases: ["buenos dias", "como empieza mi dia"],
    enabled: true,
    steps: [
      {
        kind: "ask",
        prompt:
          "Dame mi resumen del día: fecha, estado del equipo y, si tengo conectores, mis eventos y correos importantes. Máximo seis frases."
      }
    ]
  },
  {
    name: "Cerrar el día",
    phrases: ["cerrar el dia", "hasta manana"],
    enabled: true,
    steps: [
      { kind: "action", tool: "pc_media", input: { action: "play_pause" } },
      { kind: "say", text: "Buen trabajo hoy. Descansa." },
      { kind: "action", tool: "pc_lock", input: {} }
    ]
  }
]
