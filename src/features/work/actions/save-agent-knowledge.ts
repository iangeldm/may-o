"use server"

import { mkdirSync, writeFileSync } from "node:fs"
import path from "node:path"
import { type MemoryOp, applyMemoryOps, archiveSkill } from "@/agent"
import { scanText } from "@/agent/prompt/scan"
import { NO_SESSION } from "@/libs/session"
import { globalInstructionsFile, workStore } from "../libs/local-store"
import { workUser } from "../libs/work-user"

type Change =
  | { kind: "instructions"; text: string }
  | { kind: "forget"; file: "MEMORY" | "USER"; text: string }
  | { kind: "archiveSkill"; name: string }

/**
 * Cambia lo que el agente sabe: las instrucciones para todo (AGENTS.md global),
 * borrar algo de su memoria o archivar una skill personal.
 */
export async function saveAgentKnowledge(
  change: Change
): Promise<{ error?: string; message?: string }> {
  const userId = await workUser()
  if (!userId) return { error: NO_SESSION }
  const dataDir = workStore(userId).dataDir
  try {
    if (change.kind === "instructions") {
      const text = change.text.slice(0, 40_000)
      const scan = scanText(text)
      if (!scan.ok) {
        return {
          error: `Eso parece una instrucción peligrosa (${scan.reasons.join(", ")}): no lo guardé.`
        }
      }
      const file = globalInstructionsFile()
      mkdirSync(path.dirname(file), { recursive: true })
      writeFileSync(file, text, "utf8")
      return { message: "Guardado. Vale desde la próxima conversación." }
    }
    if (change.kind === "forget") {
      const op: MemoryOp = { op: "remove", file: change.file, old: change.text }
      applyMemoryOps(dataDir, [op])
      return {}
    }
    archiveSkill(dataDir, change.name)
    return {}
  } catch (error) {
    return { error: error instanceof Error ? error.message : String(error) }
  }
}
