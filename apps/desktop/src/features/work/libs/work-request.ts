import { z } from "zod"
import type { ChatMessage, PermissionMode, TurnTrigger } from "@/features/chat"
import type { Effort } from "@/libs/ai/efforts"

/*
 * El cuerpo de POST /api/work. Lo manda nuestra ventana, pero se valida igual:
 * un JSON roto o un campo raro responde 400 en vez de reventar a mitad del
 * turno (antes `request.json()` sin try devolvía 500).
 */

const ID = /^[a-z0-9-]{1,64}$/i

const messageSchema = z.looseObject({
  id: z.string().min(1).max(200),
  role: z.enum(["user", "assistant"]),
  parts: z.array(z.looseObject({ type: z.string().max(100) })).max(5000),
  metadata: z.unknown().optional()
})

const workRequestSchema = z.object({
  id: z.string().regex(ID),
  message: messageSchema,
  trigger: z.enum(["submit-message", "regenerate-message"]),
  model: z.string().min(1).max(300),
  effort: z.enum(["low", "medium", "high"]).optional(),
  voice: z.boolean().optional(),
  desktop: z.boolean().optional(),
  projectId: z.string().regex(ID).nullish(),
  workspace: z.string().max(1000).nullish(),
  skillId: z.string().max(200).nullish(),
  tools: z.boolean().optional(),
  permissionMode: z.enum(["manual", "auto", "plan"]).optional(),
  edit: z.boolean().optional(),
  worktree: z.boolean().optional()
})

export interface WorkRequest {
  id: string
  message: ChatMessage
  trigger: TurnTrigger
  model: string
  effort?: Effort
  /** Viene del asistente de voz: respuesta corta y en texto plano. */
  voice?: boolean
  /** Viene del escritorio (asistente o «Mayo · voz»): instrucciones de voz del PC. */
  desktop?: boolean
  /** Solo al crear la conversación: su proyecto (obligatorio fuera de la voz). */
  projectId?: string | null
  /** La carpeta del asistente de voz (en Work manda la del proyecto). */
  workspace?: string | null
  skillId?: string | null
  tools?: boolean
  permissionMode?: PermissionMode
  edit?: boolean
  /** Solo al crear la conversación: trabajar en un git worktree propio. */
  worktree?: boolean
}

/** El cuerpo ya leído y validado, o el motivo para un 400. */
export async function readWorkRequest(
  request: Request
): Promise<{ body: WorkRequest } | { error: string }> {
  let raw: unknown
  try {
    raw = await request.json()
  } catch {
    return { error: "La petición no es un JSON válido." }
  }
  const parsed = workRequestSchema.safeParse(raw)
  if (!parsed.success) {
    const field = parsed.error.issues[0]?.path.join(".") || "cuerpo"
    return { error: `Petición no válida (${field}).` }
  }
  return { body: parsed.data as unknown as WorkRequest }
}
