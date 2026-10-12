import { type ToolSet, tool } from "ai"
import { z } from "zod"
import { ToolError } from "../errors"
import { type TodoItem, todoItemSchema } from "../events"
import buildSwitch from "../prompt/text/build-switch.md"
import type { AgentRuntime } from "../runtime"

/*
 * Planificación visible: la lista de tareas (todo), las preguntas con opciones
 * (clarify, la responde la cara: formulario en Work, en voz de a una) y
 * presentar el plan en el modo Plan (plan_exit: la persona elige cómo seguir).
 */

export const clarifyQuestionSchema = z.object({
  question: z.string().min(1).max(300),
  header: z.string().max(24).optional(),
  options: z
    .array(
      z.object({
        label: z.string().min(1).max(60),
        description: z.string().max(200).optional()
      })
    )
    .min(2)
    .max(4),
  multiSelect: z.boolean().default(false)
})

export const clarifyInputSchema = z.object({
  questions: z.array(clarifyQuestionSchema).min(1).max(4)
})

export type ClarifyInput = z.infer<typeof clarifyInputSchema>

export function planTools(runtime: AgentRuntime): ToolSet {
  const { store, threadId, host } = runtime
  return {
    todo: tool({
      description:
        "Escribe tu lista de tareas de este trabajo (la persona la ve como checklist). Mándala ENTERA cada vez: pendiente → en curso → hecha. Solo una en curso a la vez. Úsala para trabajos de 3 pasos o más; no para pedidos de un paso.",
      inputSchema: z.object({
        items: z
          .array(
            todoItemSchema.extend({ id: todoItemSchema.shape.id.optional() })
          )
          .max(30)
      }),
      execute: async ({ items }) => {
        const list: TodoItem[] = items.map((item, index) => ({
          ...item,
          id: item.id ?? String(index + 1)
        }))
        if (list.filter((item) => item.status === "in_progress").length > 1) {
          throw new ToolError("Solo puede haber una tarea en curso a la vez.")
        }
        store.saveTodos(threadId, list)
        host.emit({ type: "todo.updated", items: list })
        const done = list.filter((item) => item.status === "done").length
        return {
          ok: true,
          progreso: `${done} de ${list.length} hechas`,
          siguiente: list.find((item) => item.status !== "done")?.text ?? null
        }
      }
    }),
    // Sin `execute`: la cara pregunta a la persona y devuelve las respuestas.
    ...(host.interactive && {
      clarify: tool({
        description:
          "Pregunta a la persona (hasta 4 preguntas, cada una con 2 a 4 opciones; la recomendada primero). Siempre puede escribir otra respuesta. Úsala solo si la ambigüedad cambia el resultado (qué borrar, dónde guardar, a quién enviar); lo de poco impacto decídelo tú.",
        inputSchema: clarifyInputSchema
      })
    }),
    /*
     * Modo Plan (selector Modo): sin `execute`, la cara muestra el plan y la
     * persona elige cómo seguir: ejecutarlo en Automático, en Manual (con
     * aprobación) o pedir cambios. Al elegir, la conversación sale del modo
     * Plan y el siguiente paso ya tiene todas las herramientas.
     */
    // Siempre definida (el historial la entiende); solo está activa en Plan (registry).
    ...(host.interactive && {
      plan_exit: tool({
        description:
          "Presenta tu plan terminado. La persona elige ejecutarlo en Automático, en Manual (aprobando cada cambio) o te pide cambios. Llámala una sola vez, cuando el plan esté completo.",
        inputSchema: z.object({
          plan: z
            .string()
            .min(20)
            .max(20_000)
            .describe(
              "El plan en Markdown: qué cambiarás, en qué archivos, en qué orden y cómo lo verificarás."
            )
        }),
        toModelOutput: ({ output }) => ({
          type: "text" as const,
          value: planChoiceText(output)
        })
      })
    })
  }
}

/** Lo que eligió la persona sobre el plan, dicho al modelo. */
function planChoiceText(output: unknown): string {
  const { choice, feedback } = (output ?? {}) as {
    choice?: string
    feedback?: string
  }
  if (choice === "auto" || choice === "manual") {
    const how =
      choice === "auto"
        ? "en modo Automático (trabaja sin pedir permiso salvo lo peligroso)"
        : "en modo Manual (la app le pedirá aprobación de los cambios)"
    return `La persona aprobó el plan y eligió ejecutarlo ${how}.${feedback ? ` Además dijo: ${feedback}` : ""}
${buildSwitch.trim()}`
  }
  return `La persona quiere cambios en el plan: ${feedback || "(sin detalle)"}. Sigues en modo Plan: ajústalo y vuelve a presentarlo con plan_exit.`
}
