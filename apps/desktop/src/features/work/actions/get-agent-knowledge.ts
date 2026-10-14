"use server"

import { listLocalSkills, memoryUsage, readEntries } from "@may-o/agent"
import { existsSync, readFileSync } from "node:fs"
import { globalInstructionsFile, workStore } from "../libs/local-store"
import { workUser } from "../libs/work-user"
import type { AgentKnowledge } from "../types"

/** Lo que el agente sabe en este equipo: AGENTS.md global, su memoria y sus skills. */
export async function getAgentKnowledge(): Promise<AgentKnowledge | null> {
  const userId = await workUser()
  if (!userId) return null
  const dataDir = workStore(userId).dataDir
  const global = globalInstructionsFile()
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
