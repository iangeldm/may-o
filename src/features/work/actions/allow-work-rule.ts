"use server"

import { commandPrefix } from "@/agent"
import { classifyCommand } from "@/agent/permissions/command-policy"
import { NO_SESSION } from "@/libs/session"
import type { ActionResult } from "@/types/action-result"
import { addLocalRule } from "../libs/agent-host"
import { workUser } from "../libs/work-user"

/**
 * "Sí, siempre" en Work: guarda una regla local por tipo de comando
 * (`git commit *`, `npm run dev*`), no la herramienta entera. Lo peligroso
 * sigue preguntando (gate.ts no deja que una regla lo salte).
 */
export async function allowWorkRule(
  tool: string,
  input: Record<string, unknown>
): Promise<ActionResult> {
  const userId = await workUser()
  if (!userId) return { error: NO_SESSION }
  if (tool !== "sh_run" && tool !== "sh_start") {
    return { error: "Solo los comandos se pueden permitir siempre." }
  }
  const command = String(input.command ?? "")
  if (!command.trim() || classifyCommand(command) === "dangerous") {
    return { error: "Ese comando siempre pide permiso." }
  }
  const prefix = commandPrefix(command)
  addLocalRule(userId, {
    permission: tool,
    pattern: `${prefix}*`,
    action: "allow"
  })
  return { message: `Desde ahora «${prefix}…» corre sin preguntar.` }
}
