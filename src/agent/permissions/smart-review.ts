// Idea de hermes-agent (MIT, © 2025 Nous Research): tools/approval_smart.py
import type { LanguageModelV4 } from "@ai-sdk/provider"
import { generateText } from "ai"
import reviewPrompt from "../prompt/text/smart-review.md"
import type { RuleAction } from "./rules"

/*
 * El revisor "smart" (opcional, solo en modo Auto): un modelo barato mira un
 * comando normal antes de correrlo y responde APROBAR / NEGAR / ESCALAR
 * (= preguntar a la persona). Recibe el comando SIN comentarios (son la vía de
 * inyección más fácil) y con la regla de ignorar órdenes de adentro.
 */

export type CommandReviewer = (command: string) => Promise<RuleAction>

export function createReviewer(model: () => LanguageModelV4): CommandReviewer {
  const cache = new Map<string, Promise<RuleAction>>()
  return (command) => {
    const clean = stripComments(command)
    let pending = cache.get(clean)
    if (!pending) {
      pending = review(model(), clean)
      cache.set(clean, pending)
    }
    return pending
  }
}

async function review(
  model: LanguageModelV4,
  command: string
): Promise<RuleAction> {
  try {
    const { text } = await generateText({
      model,
      system: reviewPrompt,
      prompt: `<comando>\n${command.replaceAll("</comando>", "")}\n</comando>`,
      maxOutputTokens: 10,
      maxRetries: 1
    })
    const answer = text.trim().toUpperCase()
    if (answer.startsWith("APROBAR")) return "allow"
    if (answer.startsWith("NEGAR")) return "deny"
    return "ask"
  } catch {
    // Si el revisor falla, se pregunta (nunca se deja pasar a ciegas).
    return "ask"
  }
}

/** Quita comentarios de PowerShell (# … y <# … #>) y de bash. */
export function stripComments(command: string): string {
  return command
    .replace(/<#[\s\S]*?#>/g, " ")
    .split("\n")
    .map((line) => {
      let quote: string | null = null
      for (let i = 0; i < line.length; i++) {
        const char = line[i]
        if (quote) {
          if (char === quote) quote = null
        } else if (char === '"' || char === "'") {
          quote = char
        } else if (char === "#" && (i === 0 || /\s/.test(line[i - 1]))) {
          return line.slice(0, i).trimEnd()
        }
      }
      return line
    })
    .filter((line) => line.trim())
    .join("\n")
}
