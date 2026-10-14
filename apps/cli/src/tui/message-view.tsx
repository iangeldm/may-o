import { type UIMessage, getToolName, isToolUIPart } from "ai"
import { Box, Text } from "ink"
import { type DiffLine, describeTool, diffLines } from "../tool-text"

/*
 * Un mensaje de la conversación: lo tuyo, el texto del agente, lo que
 * pensó (atenuado), cada herramienta con su estado, los diffs en color, la
 * lista de tareas y los avisos del motor.
 */

type Part = UIMessage["parts"][number]

export function MessageView({ message }: { message: UIMessage }) {
  if (message.role === "user") {
    const first = message.parts.find((part) => part.type === "text")
    const attached =
      message.parts.filter((part) => part.type === "text").length > 1
    return (
      <Box marginTop={1}>
        <Text
          color="cyan"
          bold
        >
          {"› "}
        </Text>
        <Text bold>
          {first?.type === "text" ? first.text : ""}
          {attached ? <Text dimColor> (con archivos)</Text> : null}
        </Text>
      </Box>
    )
  }
  return (
    <Box
      flexDirection="column"
      marginTop={1}
    >
      {message.parts.map((part, index) => (
        <PartView
          key={index}
          part={part}
        />
      ))}
    </Box>
  )
}

function PartView({ part }: { part: Part }) {
  if (part.type === "text") {
    return part.text.trim() ? <Text>{part.text.trim()}</Text> : null
  }
  if (part.type === "reasoning") {
    const lines = part.text.trim().split("\n").filter(Boolean)
    if (lines.length === 0) return null
    return (
      <Text
        dimColor
        italic
      >
        {lines.slice(-3).join("\n")}
      </Text>
    )
  }
  if (isToolUIPart(part)) return <ToolView part={part} />
  if (part.type === "data-todo") {
    const items = (part.data as { items: { text: string; status: string }[] })
      .items
    return (
      <Box flexDirection="column">
        {items.map((item, index) => (
          <Text
            key={index}
            dimColor={item.status === "done"}
            color={item.status === "in_progress" ? "yellow" : undefined}
          >
            {item.status === "done"
              ? "  ☑ "
              : item.status === "in_progress"
                ? "  ▸ "
                : "  ☐ "}
            {item.text}
          </Text>
        ))}
      </Box>
    )
  }
  if (part.type === "data-profile") {
    const { profile } = part.data as { profile: string }
    return <Text dimColor>· perfil: {profile}</Text>
  }
  if (part.type === "data-compaction") {
    return <Text dimColor>· conversación resumida para liberar contexto</Text>
  }
  if (part.type === "data-steer") {
    const { text } = part.data as { text: string }
    return <Text color="cyan">→ {text}</Text>
  }
  return null
}

type ToolPart = Extract<Part, { toolCallId: string }>

const STATE: Record<string, { mark: string; color?: string }> = {
  "input-streaming": { mark: "○", color: "gray" },
  "input-available": { mark: "◐", color: "yellow" },
  "approval-requested": { mark: "?", color: "yellow" },
  "approval-responded": { mark: "◐", color: "yellow" },
  "output-available": { mark: "●", color: "green" },
  "output-error": { mark: "✗", color: "red" },
  "output-denied": { mark: "⊘", color: "gray" }
}

function ToolView({ part }: { part: ToolPart }) {
  const name = getToolName(part)
  // clarify, plan_exit y todo se dibujan aparte.
  if (name === "todo") return null
  const state = STATE[part.state] ?? { mark: "·" }
  const output = part.state === "output-available" ? part.output : null
  return (
    <Box flexDirection="column">
      <Text>
        <Text color={state.color}>{state.mark} </Text>
        <Text dimColor={part.state === "output-denied"}>
          {name === "plan_exit"
            ? "plan"
            : name === "clarify"
              ? "preguntas"
              : describeTool(name, part.input)}
        </Text>
        {part.state === "output-denied" ? <Text dimColor> (no)</Text> : null}
      </Text>
      {part.state === "output-error" && (
        <Text color="red">
          {"  "}
          {String(part.errorText).slice(0, 300)}
        </Text>
      )}
      {output ? (
        <ToolOutput
          name={name}
          output={output}
        />
      ) : null}
    </Box>
  )
}

function ToolOutput({ name, output }: { name: string; output: unknown }) {
  const data = output as Record<string, unknown>
  if (typeof data?.diff === "string")
    return <DiffView lines={diffLines(data.diff, 40)} />
  if (
    (name === "sh_run" || name === "sh_read") &&
    typeof data?.output === "string"
  ) {
    const lines = data.output.trimEnd().split("\n").filter(Boolean)
    if (lines.length === 0) return null
    const shown = lines.slice(-6)
    return (
      <Box
        flexDirection="column"
        paddingLeft={2}
      >
        {lines.length > shown.length && (
          <Text dimColor>… {lines.length - shown.length} líneas</Text>
        )}
        {shown.map((line, index) => (
          <Text
            key={index}
            dimColor
          >
            {line.slice(0, 200)}
          </Text>
        ))}
        {typeof data.exitCode === "number" && data.exitCode !== 0 && (
          <Text color="red">salió con {String(data.exitCode)}</Text>
        )}
      </Box>
    )
  }
  if (name === "task" && typeof data?.summary === "string") {
    return (
      <Text dimColor>
        {"  "}
        {data.summary.slice(0, 300)}
      </Text>
    )
  }
  return null
}

const DIFF_COLOR: Record<DiffLine["kind"], string | undefined> = {
  add: "green",
  del: "red",
  hunk: "cyan",
  ctx: undefined
}

export function DiffView({ lines }: { lines: DiffLine[] }) {
  if (lines.length === 0) return null
  return (
    <Box
      flexDirection="column"
      paddingLeft={2}
    >
      {lines.map((line, index) => (
        <Text
          key={index}
          color={DIFF_COLOR[line.kind]}
          dimColor={line.kind === "ctx"}
        >
          {line.text.slice(0, 200)}
        </Text>
      ))}
    </Box>
  )
}
