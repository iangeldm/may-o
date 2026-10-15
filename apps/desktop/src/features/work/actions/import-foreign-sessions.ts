"use server"

import { revalidatePath } from "next/cache"
import {
  FOREIGN_AGENT_LABELS,
  type ForeignAgent,
  importForeignSessions,
  readForeignSessions
} from "@may-o/agent"
import os from "node:os"
import { SITE } from "@/config/site"
import { NO_SESSION } from "@/libs/session"
import { workStore } from "../libs/local-store"
import { workUser } from "../libs/work-user"

/**
 * Trae las conversaciones de otro agente (solo el texto) como conversaciones
 * de Work, en el proyecto de su carpeta. `days`: solo las de esos últimos
 * días (0 = todas, hasta 200).
 */
export async function importForeignSessionsAction(
  agent: ForeignAgent,
  days: number
): Promise<{ message?: string; error?: string }> {
  const userId = await workUser()
  if (!userId) return { error: NO_SESSION }
  if (!(agent in FOREIGN_AGENT_LABELS)) return { error: "Agente no válido." }
  try {
    const sessions = readForeignSessions(agent, {
      home: os.homedir(),
      since: days > 0 ? new Date(Date.now() - days * 86_400_000) : undefined
    })
    const result = importForeignSessions(workStore(userId), sessions)
    revalidatePath(SITE.routes.work, "layout")
    const label = FOREIGN_AGENT_LABELS[agent]
    if (sessions.length === 0)
      return { message: `No hay sesiones de ${label} en ese tiempo.` }
    return {
      message: `${label}: ${result.imported} conversaciones nuevas${result.skipped ? ` (${result.skipped} ya estaban)` : ""}. Están en Work, en el proyecto de su carpeta.`
    }
  } catch (error) {
    return {
      error: error instanceof Error ? error.message : "No pude traerlas."
    }
  }
}
