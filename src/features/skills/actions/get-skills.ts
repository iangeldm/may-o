"use server"

import { api } from "@/libs/api/server"
import type { Skill } from "../types"

/** Tus skills, sin sus instrucciones (las lee el servidor al responder). */
export async function getSkills(): Promise<Skill[]> {
  return api.get<Skill[]>("/skills").catch(() => [])
}
