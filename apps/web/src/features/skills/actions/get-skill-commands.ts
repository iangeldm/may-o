"use server"

import { api } from "@/libs/api/server"
import type { SkillCommand } from "../types"

/** Los comandos "/" de las skills activas, para el menú del cuadro de texto. */
export async function getSkillCommands(): Promise<SkillCommand[]> {
  return api.get<SkillCommand[]>("/skills/commands").catch(() => [])
}
