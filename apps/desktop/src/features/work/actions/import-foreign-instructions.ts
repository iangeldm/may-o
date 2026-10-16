"use server"

import { type ForeignAgent, foreignInstructions, scanText } from "@may-o/agent"
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { NO_SESSION } from "@/libs/session"
import { globalInstructionsFile } from "../libs/local-store"
import { workUser } from "../libs/work-user"

/** Agrega el CLAUDE.md / AGENTS.md global de otro agente a las instrucciones para todo. */
export async function importForeignInstructions(
  agent: ForeignAgent
): Promise<{ message?: string; error?: string }> {
  if (!(await workUser())) return { error: NO_SESSION }
  const found = foreignInstructions(os.homedir()).find(
    (item) => item.agent === agent
  )
  if (!found) return { error: "Ya no encuentro esas instrucciones." }
  const scan = scanText(found.text)
  if (!scan.ok) {
    return {
      error: `Parecen tener una instrucción peligrosa (${scan.reasons.join(", ")}): no las traje.`
    }
  }
  const file = globalInstructionsFile()
  const before = existsSync(file) ? readFileSync(file, "utf8") : ""
  if (before.includes(found.text)) return { message: "Ya estaban." }
  const next = `${before.trim() ? `${before.trimEnd()}\n\n` : ""}<!-- De ${found.label} -->\n${found.text}\n`
  if (next.length > 40_000) {
    return {
      error:
        "No caben: las instrucciones para todo pasarían de 40 000 caracteres."
    }
  }
  mkdirSync(path.dirname(file), { recursive: true })
  writeFileSync(file, next, "utf8")
  return {
    message: `Listo: las de ${found.label} están en las instrucciones para todo.`
  }
}
