"use server"

import { importMemoryText } from "@may-o/agent"
import { NO_SESSION } from "@/libs/session"
import { workStore } from "../libs/local-store"
import { workUser } from "../libs/work-user"

/** Memorias copiadas de ChatGPT o Claude (una por línea) → USER.md de este equipo. */
export async function importMemory(
  text: string
): Promise<{ message?: string; error?: string }> {
  const userId = await workUser()
  if (!userId) return { error: NO_SESSION }
  const result = importMemoryText(
    workStore(userId).dataDir,
    text.slice(0, 50_000)
  )
  const skipped = result.skipped.length
    ? ` ${result.skipped.length} no entraron (repetidas, muy cortas o largas, o sospechosas).`
    : ""
  const full = result.full
    ? " La memoria se llenó: borra o resume algunas para que entren las demás."
    : ""
  return {
    message: `${result.added.length} nuevas en la memoria.${skipped}${full}`
  }
}
