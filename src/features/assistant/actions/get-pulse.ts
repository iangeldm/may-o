"use server"

import { SITE } from "@/config/site"
import { localWorkAvailable, readVoiceTurns } from "@/features/work/server"
import { getSession } from "@/libs/supabase/session"
import { type Pulse, type PulseTurn, buildPulse } from "../libs/pulse"

/** Las métricas del asistente de los últimos días (`null` sin sesión), de este equipo. */
export async function getPulse(): Promise<Pulse | null> {
  const { user } = await getSession()
  if (!user || !localWorkAvailable()) return null

  const since = new Date()
  since.setDate(since.getDate() - SITE.assistant.pulseDays)
  const turns = await readVoiceTurns<PulseTurn>(user.id, since.toISOString())
  return buildPulse(turns)
}
