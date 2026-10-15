import type * as acp from "@agentclientprotocol/sdk"
import { type UIMessage, getToolName, isToolUIPart } from "ai"
import path from "node:path"
import { describeTool } from "../tool-text"

/*
 * Lo que va mostrando el agente, dicho en ACP: cada versión del mensaje que
 * llega mientras se escribe (`onMessage` de runTurn) se compara con lo ya
 * mandado y sale solo lo nuevo: trozos de texto y de razonamiento, la
 * llamada a una herramienta al aparecer y su resultado al terminar, y la
 * lista de tareas como «plan». Sirve también para repetir una conversación
 * guardada (session/load).
 */

const MAX_OUTPUT = 4000
// Las que la cara responde por su cuenta (no son pasos para mostrar).
const HIDDEN_TOOLS = new Set(["todo", "clarify", "plan_exit"])
const DONE = new Set(["output-available", "output-error", "output-denied"])

type Part = UIMessage["parts"][number]
type ToolPart = Extract<Part, { toolCallId: string }>

export class UpdateTracker {
  /** Lo ya mandado de cada parte de texto o razonamiento (mensaje:índice → largo). */
  private sent = new Map<string, number>()
  /** El último estado mandado de cada herramienta. */
  private tools = new Map<string, "started" | "done">()
  private plan = ""

  constructor(private readonly folder: string) {}

  /** Lo nuevo de esta versión del mensaje. */
  next(message: UIMessage): acp.SessionUpdate[] {
    const updates: acp.SessionUpdate[] = []
    message.parts.forEach((part, index) => {
      const key = `${message.id}:${index}`
      if (part.type === "text" || part.type === "reasoning") {
        const before = this.sent.get(key) ?? 0
        if (part.text.length <= before) return
        this.sent.set(key, part.text.length)
        const text = part.text.slice(before)
        if (message.role === "user") {
          updates.push({
            sessionUpdate: "user_message_chunk",
            content: { type: "text", text }
          })
        } else {
          updates.push({
            sessionUpdate:
              part.type === "text"
                ? "agent_message_chunk"
                : "agent_thought_chunk",
            content: { type: "text", text }
          })
        }
        return
      }
      if (part.type === "data-todo") {
        const items = (part.data as { items?: TodoLike[] }).items ?? []
        const json = JSON.stringify(items)
        if (json === this.plan) return
        this.plan = json
        updates.push({ sessionUpdate: "plan", entries: items.map(toEntry) })
        return
      }
      if (isToolUIPart(part)) updates.push(...this.tool(part as ToolPart))
    })
    return updates
  }

  /** Toda una conversación guardada, de corrido. */
  replay(messages: UIMessage[]): acp.SessionUpdate[] {
    return messages.flatMap((message) => this.next(message))
  }

  private tool(part: ToolPart): acp.SessionUpdate[] {
    const name = getToolName(part)
    if (HIDDEN_TOOLS.has(name) || part.state === "input-streaming") return []
    const id = part.toolCallId
    const updates: acp.SessionUpdate[] = []
    if (!this.tools.has(id)) {
      this.tools.set(id, "started")
      updates.push({
        sessionUpdate: "tool_call",
        ...toolCall(name, part.input, this.folder),
        toolCallId: id,
        status: DONE.has(part.state) ? "in_progress" : "pending"
      })
    }
    if (DONE.has(part.state) && this.tools.get(id) !== "done") {
      this.tools.set(id, "done")
      updates.push({
        sessionUpdate: "tool_call_update",
        toolCallId: id,
        ...toolResult(name, part, this.folder)
      })
    }
    return updates
  }
}

/** Título, tipo y archivos de una llamada (también para pedir permiso). */
export function toolCall(name: string, input: unknown, folder: string) {
  const args = (input ?? {}) as Record<string, unknown>
  const paths = [args.path, args.from, args.to]
    .filter((value): value is string => typeof value === "string" && !!value)
    .map((value) => ({ path: path.resolve(folder, value) }))
  return {
    title: describeTool(name, input),
    kind: kindOf(name),
    rawInput: input,
    ...(paths.length > 0 && { locations: paths })
  }
}

function toolResult(
  name: string,
  part: ToolPart,
  folder: string
): Omit<acp.ToolCallUpdate, "toolCallId"> {
  if (part.state === "output-denied") {
    return { status: "failed", content: [text("No lo permitiste.")] }
  }
  if (part.state === "output-error") {
    return { status: "failed", content: [text(part.errorText ?? "Falló.")] }
  }
  const output = (part.output ?? {}) as Record<string, unknown>
  const input = (part.input ?? {}) as Record<string, unknown>
  const content: acp.ToolCallContent[] = []
  if (name === "fs_write" && typeof input.path === "string") {
    content.push({
      type: "diff",
      path: path.resolve(folder, input.path),
      oldText: null,
      newText: String(input.content ?? "")
    })
  } else if (typeof output.diff === "string" && output.diff.trim()) {
    content.push(text(fence(output.diff, "diff")))
  } else if (name === "sh_run" || name === "sh_start") {
    content.push(
      text(
        fence(
          `$ ${String(input.command ?? "")}\n${String(output.output ?? "")}`
        )
      )
    )
  } else {
    const shown =
      typeof output.content === "string"
        ? output.content
        : JSON.stringify(part.output, null, 2)
    if (shown) content.push(text(fence(shown)))
  }
  return { status: "completed", content, rawOutput: part.output }
}

function kindOf(name: string): acp.ToolKind {
  if (/^(fs_(read|list|info)|lsp)$/.test(name)) return "read"
  if (/^fs_(find|grep)$/.test(name)) return "search"
  if (/^(fs_(write|edit|multi_edit|mkdir|copy)|apply_patch)$/.test(name)) {
    return "edit"
  }
  if (name === "fs_delete") return "delete"
  if (name === "fs_move") return "move"
  if (/^(sh_|sys_kill)/.test(name)) return "execute"
  if (/^(web_|read_url|browser_|github)/.test(name)) return "fetch"
  if (name === "task") return "think"
  return "other"
}

interface TodoLike {
  text: string
  status: "pending" | "in_progress" | "done"
}

function toEntry(item: TodoLike): acp.PlanEntry {
  return {
    content: item.text,
    priority: "medium",
    status: item.status === "done" ? "completed" : item.status
  }
}

function text(value: string): acp.ToolCallContent {
  return { type: "content", content: { type: "text", text: value } }
}

function fence(value: string, language = "") {
  const clipped =
    value.length > MAX_OUTPUT ? `${value.slice(0, MAX_OUTPUT)}\n…` : value
  return `\`\`\`${language}\n${clipped.trimEnd()}\n\`\`\``
}
