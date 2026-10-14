import { z } from "zod"
import { clientId, modelId, uuid } from "./common.schema"

/*
 * Lo que manda `useChat` (AI SDK) en cada envío. Las partes del mensaje se
 * revisan por encima (que tengan `type`): su forma exacta la conoce el AI SDK
 * y `convertToModelMessages` rechaza lo que no entiende.
 */

/** Un mensaje del chat (las partes las revisa el AI SDK). */
export const message = z.object({
  id: clientId,
  role: z.enum(["user", "assistant", "system"]),
  parts: z
    .array(z.looseObject({ type: z.string() }))
    .max(200, "El mensaje tiene demasiadas partes."),
  metadata: z.unknown().optional()
})

export const ChatBody = z.object({
  id: clientId,
  message,
  trigger: z
    .enum(["submit-message", "regenerate-message"])
    .default("submit-message"),
  model: modelId,
  effort: z.enum(["low", "medium", "high"]).optional(),
  voice: z.boolean().optional(),
  projectId: uuid.nullish().transform((value) => value ?? undefined),
  skillId: uuid.nullish().transform((value) => value ?? undefined),
  tools: z.boolean().optional(),
  permissionMode: z.enum(["manual", "auto"]).optional(),
  edit: z.boolean().optional()
})

export type ChatBody = z.infer<typeof ChatBody>
