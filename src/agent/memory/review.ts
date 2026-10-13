// El bucle de aprendizaje de hermes-agent (MIT, © 2025 Nous Research):
// agent/background_review.py
import type { LanguageModelV4 } from "@ai-sdk/provider"
import { generateText } from "ai"
import { z } from "zod"
import { SITE } from "@/config/site"
import { lintSkill } from "@/libs/skill-lint"
import { redact } from "../permissions/redact"
import reviewPrompt from "../prompt/text/review.md"
import {
  type AgentStore,
  type StoredMessage,
  messageText
} from "../session/store"
import { listLocalSkills, saveSkill } from "../skills/local-skills"
import { type MemoryOp, applyMemoryOps, readEntries } from "./memory-store"

/*
 * Cada `reviewEvery` turnos, en segundo plano y con el modelo barato, una
 * copia del agente relee la conversación y decide si hay algo que guardar:
 * un dato va a UN solo lugar (memoria o skill), la frustración de la persona
 * es señal de primera clase, y no se capturan fallos del entorno ni
 * "la herramienta X está rota". Nunca bloquea la respuesta.
 */

const answerSchema = z.object({
  memory: z
    .array(
      z.object({
        op: z.enum(["add", "replace", "remove"]),
        file: z.enum(["MEMORY", "USER"]),
        text: z.string().max(400).optional(),
        old: z.string().max(400).optional()
      })
    )
    .max(8)
    .default([]),
  skill: z
    .object({
      name: z.string().min(2).max(60),
      description: z.string().max(SITE.ai.agent.skills.descriptionChars),
      body: z.string().min(20).max(8000)
    })
    .nullable()
    .default(null)
})

/** ¿Le toca repasar a esta conversación? (cuenta los turnos de la persona). */
export function shouldReview(store: AgentStore, threadId: string): boolean {
  const turns = store
    .messages(threadId)
    .filter((message) => message.role === "user").length
  const key = `review:${threadId}`
  const last = Number(store.meta(key) ?? "0")
  if (turns - last < SITE.ai.agent.reviewEvery) return false
  store.setMeta(key, String(turns))
  return true
}

/** Repasa y guarda (o no). Devuelve qué cambió, para el registro. */
export async function reviewConversation({
  store,
  threadId,
  dataDir,
  workspace,
  model
}: {
  store: AgentStore
  threadId: string
  dataDir: string
  workspace: string | null
  model: LanguageModelV4
}) {
  const messages = store.messages(threadId).slice(-40)
  const transcript = messages
    .map(
      (message) => `${label(message)}: ${messageText(message).slice(0, 3000)}`
    )
    .join("\n\n")
  const context = [
    `MEMORY actual:\n${
      readEntries(dataDir, "MEMORY")
        .map((e) => `- ${e}`)
        .join("\n") || "(vacía)"
    }`,
    `USER actual:\n${
      readEntries(dataDir, "USER")
        .map((e) => `- ${e}`)
        .join("\n") || "(vacía)"
    }`,
    `Skills existentes: ${
      listLocalSkills(dataDir, workspace)
        .map((s) => s.name)
        .join(", ") || "(ninguna)"
    }`
  ].join("\n\n")

  const { text } = await generateText({
    model,
    system: reviewPrompt,
    prompt: `${context}\n\n<conversacion>\n${redact(transcript)}\n</conversacion>`,
    maxRetries: 1
  })
  const parsed = answerSchema.safeParse(extractJson(text))
  if (!parsed.success) return { memory: 0, skill: null }

  const ops = parsed.data.memory.flatMap((op): MemoryOp[] => {
    if (op.op === "add" && op.text)
      return [{ op: "add", file: op.file, text: op.text }]
    if (op.op === "replace" && op.old && op.text) {
      return [{ op: "replace", file: op.file, old: op.old, text: op.text }]
    }
    if (op.op === "remove" && op.old)
      return [{ op: "remove", file: op.file, old: op.old }]
    return []
  })
  let saved = 0
  if (ops.length > 0) {
    try {
      applyMemoryOps(dataDir, ops)
      saved = ops.length
    } catch {
      // Si no cabe o no pasa el escaneo, no se guarda nada (todo o nada).
    }
  }
  let skill: string | null = null
  // Una skill sin proceso ni reglas no se puede seguir: mejor no guardarla.
  const learned = parsed.data.skill
  const usable =
    learned &&
    !lintSkill(learned).some(
      (warning) =>
        warning.includes("## Proceso") || warning.includes("## Reglas")
    )
  if (learned && usable) {
    try {
      skill = saveSkill(dataDir, { ...learned, byAgent: true }).name
    } catch {
      skill = null
    }
  }
  return { memory: saved, skill }
}

function label(message: StoredMessage) {
  return message.role === "user" ? "Persona" : "Agente"
}

function extractJson(text: string): unknown {
  const start = text.indexOf("{")
  const end = text.lastIndexOf("}")
  if (start < 0 || end <= start) return null
  try {
    return JSON.parse(text.slice(start, end + 1))
  } catch {
    return null
  }
}
