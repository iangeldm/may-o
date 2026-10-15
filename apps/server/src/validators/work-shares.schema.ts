import { z } from "zod"
import { SITE } from "@/config/site"
import { clientId } from "./common.schema"

/*
 * La copia de una conversación de Work que sube el escritorio. Solo se
 * aceptan las partes que se pueden mostrar a cualquiera (lo demás, como lo
 * que devolvieron las herramientas, no pasa): `z.object` descarta cualquier
 * campo que no esté aquí.
 */

const { titleLength, messages, partsPerMessage, partChars, labelLength } =
  SITE.limits.workShare

const text = z.string().max(partChars)

/** Un paso del agente, ya contado como frase ("Editó page.tsx"). */
const StepPart = z.object({
  type: z.literal("tool-shared_step"),
  toolCallId: clientId,
  state: z.enum(["output-available", "output-error", "output-denied"]),
  input: z.object({ label: z.string().max(labelLength) }),
  errorText: z.string().max(labelLength).optional()
})

const ArtifactPart = z.object({
  type: z.literal("tool-artifact"),
  toolCallId: clientId,
  state: z.literal("output-available"),
  input: z.object({
    type: z.enum(["html", "markdown"]),
    title: z.string().max(titleLength),
    content: text
  })
})

const Part = z.discriminatedUnion("type", [
  z.object({ type: z.literal("text"), text }),
  z.object({ type: z.literal("reasoning"), text }),
  z.object({ type: z.literal("step-start") }),
  StepPart,
  ArtifactPart
])

const Message = z.object({
  id: clientId,
  role: z.enum(["user", "assistant"]),
  parts: z.array(Part).max(partsPerMessage),
  metadata: z
    .object({
      model: z.string().max(200).optional(),
      createdAt: z.string().max(40).optional()
    })
    .optional()
})

/** `:threadId`: el id local de la conversación (como lo crea el escritorio). */
export const WorkShareParams = z.object({
  threadId: z
    .string()
    .regex(/^[A-Za-z0-9-]{1,64}$/, "La conversación no es válida.")
})

export const WorkShareBody = z.object({
  title: z.string().trim().min(1, "Falta el título.").max(titleLength),
  messages: z
    .array(Message)
    .min(1, "La conversación está vacía.")
    .max(messages, "La conversación es muy larga para compartirla.")
})

export type WorkShareBody = z.infer<typeof WorkShareBody>
