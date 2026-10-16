"use server"

import { detectForeignAgents, foreignInstructions } from "@may-o/agent"
import os from "node:os"
import { workUser } from "../libs/work-user"
import type { ForeignAgentsInfo } from "../types"

/** Claude Code, Codex y OpenCode en este equipo (`null`: fuera del escritorio). */
export async function getForeignAgents(): Promise<ForeignAgentsInfo | null> {
  if (!(await workUser())) return null
  const home = os.homedir()
  return {
    agents: detectForeignAgents(home),
    instructions: foreignInstructions(home).map(({ agent, label, file }) => ({
      agent,
      label,
      file
    }))
  }
}
