"use server"

import { z } from "zod"
import { appendVoiceTurn, localWorkAvailable } from "@/features/work/server"
import { getSession } from "@/libs/supabase/session"

const schema = z.object({
  chatId: z.string().max(64).nullable(),
  routineId: z.uuid().nullable(),
  source: z.enum(["wake", "hotkey", "followup", "briefing", "routine"]),
  outcome: z.enum(["answered", "no_speech", "cancelled", "error"]),
  phrase: z.string().max(120),
  understandMs: z.number().int().min(0).max(600_000).nullable(),
  thinkMs: z.number().int().min(0).max(600_000).nullable(),
  voiceMs: z.number().int().min(0).max(600_000).nullable(),
  reflexMs: z.number().int().min(0).max(600_000).nullable(),
  tools: z.array(z.string().max(80)).max(30),
  actionsOk: z.number().int().min(0).max(1000),
  actionsFailed: z.number().int().min(0).max(1000),
  answerChars: z.number().int().min(0)
})

export type VoiceTurnInput = z.input<typeof schema>

/**
 * Guarda un turno del asistente de voz (para Pulso) en este equipo, como todo
 * lo de la voz (work/libs/local-store.ts). Sin respuesta: si falla, el
 * asistente sigue igual.
 */
export async function recordVoiceTurn(input: VoiceTurnInput): Promise<void> {
  const parsed = schema.safeParse(input)
  if (!parsed.success || !localWorkAvailable()) return
  const { user } = await getSession()
  if (!user) return

  const turn = parsed.data
  await appendVoiceTurn(user.id, {
    created_at: new Date().toISOString(),
    routine_id: turn.routineId,
    source: turn.source,
    outcome: turn.outcome,
    phrase: turn.phrase,
    understand_ms: turn.understandMs,
    think_ms: turn.thinkMs,
    voice_ms: turn.voiceMs,
    reflex_ms: turn.reflexMs,
    tools: turn.tools,
    actions_ok: turn.actionsOk,
    actions_failed: turn.actionsFailed,
    answer_chars: turn.answerChars
  }).catch(() => {})
}
