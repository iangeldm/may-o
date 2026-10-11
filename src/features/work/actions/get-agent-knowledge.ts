"use server"

import { existsSync, readFileSync } from "node:fs"
import path from "node:path"
import { listLocalSkills, memoryUsage, readEntries } from "@/agent"
import { userDataDir, workStore } from "../libs/local-store"
import { workUser } from "../libs/work-user"
import type { AgentKnowledge } from "../types"

/** Lo que el agente sabe en este equipo: MAYO.md global, su memoria y sus skills. */
export async function getAgentKnowledge(): Promise<AgentKnowledge | null> {
  const userId = await workUser()
  if (!userId) return null
  const dataDir = workStore(userId).dataDir
  const global = path.join(userDataDir(), "MAYO.md")
  return {
    instructions: existsSync(global) ? readFileSync(global, "utf8") : "",
    memory: {
      MEMORY: readEntries(dataDir, "MEMORY"),
      USER: readEntries(dataDir, "USER")
    },
    usage: memoryUsage(dataDir).map(({ file, percent }) => ({ file, percent })),
    skills: listLocalSkills(dataDir, null)
      .filter((skill) => skill.source === "personal")
      .map((skill) => ({
        name: skill.name,
        description: skill.description,
        byAgent: Boolean(skill.byAgent)
      }))
  }
}
