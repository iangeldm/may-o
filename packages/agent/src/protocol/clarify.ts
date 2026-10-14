import { z } from "zod"

/*
 * Las preguntas con opciones de la herramienta `clarify`. Las responde la
 * cara: un formulario en Work, de a una en voz, botones en Telegram.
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
