import { type UIMessage, getToolName, isToolUIPart } from "ai"
import { type PermissionMode, readConfig } from "./config"
import { resolveModel } from "./models"
import { openSession } from "./session"
import { describeTool } from "./tool-text"
import { runTurn } from "./turn"

/*
 * `mayo -p "…"`: una pregunta, la respuesta por stdout y listo (scripts,
 * CI, tuberías). No hay quien apruebe: lo que pediría permiso se niega (con
 * `--auto`, lo seguro corre solo). Lo que el agente va haciendo sale por
 * stderr; con `--json`, una línea JSON al final.
 */

export interface HeadlessOptions {
  prompt: string
  folder: string
  model?: string
  mode: PermissionMode
  resume?: string
  json: boolean
  quiet: boolean
}

export async function runHeadless(options: HeadlessOptions): Promise<number> {
  const config = readConfig()
  const modelId = options.model ?? config.model
  if (!modelId) {
    process.stderr.write(
      "No hay modelo elegido: corre `mayo setup` o usa --model.\n"
    )
    return 2
  }
  const resolved = await resolveModel(modelId, config)
  if ("error" in resolved) {
    process.stderr.write(`${resolved.error}\n`)
    return 2
  }
  const session = openSession({
    folder: options.folder,
    // Plan necesita a alguien que elija: sin persona, Manual.
    mode: options.mode === "plan" ? "manual" : options.mode,
    resume: options.resume
  })
  const controller = new AbortController()
  process.once("SIGINT", () => controller.abort())

  let printed = 0
  const seenTools = new Set<string>()
  const outcome = await runTurn({
    session,
    resolved,
    config,
    text: options.prompt,
    interactive: false,
    abortSignal: controller.signal,
    onMessage: (message) => {
      if (options.json) return
      const text = textOf(message)
      if (text.length > printed) {
        process.stdout.write(text.slice(printed))
        printed = text.length
      }
      if (options.quiet) return
      for (const part of message.parts) {
        if (!isToolUIPart(part) || seenTools.has(part.toolCallId)) continue
        if (part.state === "input-streaming") continue
        seenTools.add(part.toolCallId)
        process.stderr.write(
          `\n· ${describeTool(getToolName(part), part.input)}\n`
        )
      }
    }
  })

  const text = textOf(outcome.message)
  if (options.json) {
    process.stdout.write(
      `${JSON.stringify({
        threadId: session.threadId,
        text,
        error: outcome.error,
        usage: outcome.usage
      })}\n`
    )
  } else {
    if (printed > 0 && !text.endsWith("\n")) process.stdout.write("\n")
    if (outcome.error) process.stderr.write(`${outcome.error}\n`)
  }
  return outcome.error ? 1 : 0
}

function textOf(message: UIMessage | null) {
  return (message?.parts ?? [])
    .map((part) => (part.type === "text" ? part.text : ""))
    .join("")
}

/** Lo que llega por una tubería (`git diff | mayo -p "revisa"`); vacío si es una terminal. */
export async function readStdin(): Promise<string> {
  if (process.stdin.isTTY) return ""
  const chunks: Buffer[] = []
  for await (const chunk of process.stdin) chunks.push(chunk as Buffer)
  return Buffer.concat(chunks).toString("utf8").trim()
}
