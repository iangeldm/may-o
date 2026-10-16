import { type UIMessage, getToolName, isToolUIPart } from "ai"
import { Box, Text } from "ink"
import { memo } from "react"
import type { ShellRun } from "../shell"
import { type DiffLine, describeTool, diffLines } from "../tool-text"
import { Markdown } from "./markdown"
import { type Theme, useTheme } from "./theme"

/*
 * Un mensaje de la conversación, como en el chat de la web: lo tuyo en una
 * burbuja a la derecha (con lo que adjuntaste), la respuesta a la izquierda
 * con su nombre encima, en markdown, lo que pensó (plegado: ctrl+r), cada herramienta
 * con su estado y su salida (plegada: ctrl+o), los diffs, la lista de
 * tareas y los avisos del motor.
 */

type Part = UIMessage["parts"][number]

export interface ViewOptions {
  /** ctrl+o: la salida completa de las herramientas. */
  expanded: boolean
  /** ctrl+r: el razonamiento completo. */
  reasoning: boolean
}

export const MessageView = memo(function MessageView({
  message,
  options
}: {
  message: UIMessage
  options: ViewOptions
}) {
  const theme = useTheme()
  if (message.role === "user") return <UserView message={message} />
  // El primer texto va pegado al nombre; los siguientes, con aire.
  const firstText = message.parts.findIndex((part) => part.type === "text")
  return (
    <Box
      flexDirection="column"
      marginTop={1}
      gap={0}
    >
      <Text
        color={theme.muted}
        bold
      >
        May-O
      </Text>
      {message.parts.map((part, index) => (
        <PartView
          key={index}
          part={part}
          theme={theme}
          options={options}
          first={index === firstText}
        />
      ))}
    </Box>
  )
})

/** Lo adjuntado en el mensaje (archivos, carpetas, git, terminal), para mostrarlo. */
function attachedOf(message: UIMessage): string[] {
  const extra = message.parts
    .filter((part) => part.type === "text")
    .slice(1)
    .map((part) => (part.type === "text" ? part.text : ""))
    .join("\n")
  return [
    ...[...extra.matchAll(/<(?:archivo|carpeta) ruta="([^"]+)">/g)].map(
      (match) => `@${match[1]}`
    ),
    ...[...extra.matchAll(/<git (cambios|preparado)>/g)].map((match) =>
      match[1] === "preparado" ? "@staged" : "@diff"
    ),
    ...[...extra.matchAll(/<terminal comando="([^"]+)"/g)].map(
      (match) => `!${match[1]}`
    )
  ]
}

function UserView({ message }: { message: UIMessage }) {
  const theme = useTheme()
  const first = message.parts.find((part) => part.type === "text")
  const attached = attachedOf(message)
  return (
    <Box
      marginTop={1}
      flexDirection="column"
      alignSelf="flex-end"
      maxWidth="80%"
      backgroundColor={theme.selected}
      paddingX={1}
    >
      <Text color={theme.fg}>{first?.type === "text" ? first.text : ""}</Text>
      {attached.length > 0 && (
        <Text
          color={theme.muted}
          wrap="truncate-end"
        >
          {attached.join("  ")}
        </Text>
      )}
    </Box>
  )
}

function PartView({
  part,
  theme,
  options,
  first
}: {
  part: Part
  theme: Theme
  options: ViewOptions
  first: boolean
}) {
  if (part.type === "text") {
    const text = part.text.trim()
    return text ? (
      <Box marginTop={first ? 0 : 1}>
        <Markdown text={text} />
      </Box>
    ) : null
  }
  if (part.type === "reasoning") {
    const lines = part.text.trim().split("\n").filter(Boolean)
    if (lines.length === 0) return null
    if (!options.reasoning) {
      return (
        <Text color={theme.faint}>
          ∴ Pensó · {lines.length} línea{lines.length === 1 ? "" : "s"}{" "}
          <Text color={theme.faint}>(ctrl+r)</Text>
        </Text>
      )
    }
    return (
      <Box
        borderStyle="single"
        borderTop={false}
        borderRight={false}
        borderBottom={false}
        borderLeftColor={theme.faint}
        paddingLeft={1}
      >
        <Text
          color={theme.muted}
          italic
        >
          {lines.join("\n")}
        </Text>
      </Box>
    )
  }
  if (isToolUIPart(part))
    return (
      <ToolView
        part={part}
        theme={theme}
        expanded={options.expanded}
      />
    )
  if (part.type === "data-todo") {
    const items = (part.data as { items: { text: string; status: string }[] })
      .items
    return (
      <Box
        flexDirection="column"
        marginTop={1}
      >
        {items.map((item, index) => (
          <Text
            key={index}
            color={
              item.status === "done"
                ? theme.faint
                : item.status === "in_progress"
                  ? theme.warning
                  : theme.fg
            }
            strikethrough={item.status === "done"}
          >
            {item.status === "done"
              ? "✓ "
              : item.status === "in_progress"
                ? "› "
                : "○ "}
            {item.text}
          </Text>
        ))}
      </Box>
    )
  }
  if (part.type === "data-profile") {
    const { profile } = part.data as { profile: string }
    return <Text color={theme.faint}>· perfil: {profile}</Text>
  }
  if (part.type === "data-compaction") {
    return (
      <Text color={theme.faint}>
        · conversación resumida para liberar contexto
      </Text>
    )
  }
  if (part.type === "data-steer") {
    const { text } = part.data as { text: string }
    return <Text color={theme.info}>→ {text}</Text>
  }
  return null
}

type ToolPart = Extract<Part, { toolCallId: string }>

function stateOf(state: string, theme: Theme): { mark: string; color: string } {
  switch (state) {
    case "input-streaming":
      return { mark: "○", color: theme.faint }
    case "input-available":
    case "approval-responded":
      return { mark: "◐", color: theme.warning }
    case "approval-requested":
      return { mark: "?", color: theme.warning }
    case "output-available":
      return { mark: "●", color: theme.success }
    case "output-error":
      return { mark: "✗", color: theme.alarm }
    case "output-denied":
      return { mark: "⊘", color: theme.faint }
    default:
      return { mark: "·", color: theme.faint }
  }
}

function ToolView({
  part,
  theme,
  expanded
}: {
  part: ToolPart
  theme: Theme
  expanded: boolean
}) {
  const name = getToolName(part)
  // La lista de tareas se dibuja aparte.
  if (name === "todo") return null
  const state = stateOf(part.state, theme)
  const output = part.state === "output-available" ? part.output : null
  return (
    <Box flexDirection="column">
      <Text wrap="truncate-end">
        <Text color={state.color}>{state.mark} </Text>
        <Text
          color={part.state === "output-denied" ? theme.faint : theme.muted}
        >
          {name === "plan_exit"
            ? "plan"
            : name === "clarify"
              ? "preguntas"
              : describeTool(name, part.input)}
        </Text>
        {part.state === "output-denied" ? (
          <Text color={theme.faint}> (no)</Text>
        ) : null}
      </Text>
      {part.state === "output-error" && (
        <Box paddingLeft={2}>
          <Text color={theme.alarm}>
            {String(part.errorText).slice(0, expanded ? 4000 : 300)}
          </Text>
        </Box>
      )}
      {output ? (
        <ToolOutput
          name={name}
          output={output}
          theme={theme}
          expanded={expanded}
        />
      ) : null}
    </Box>
  )
}

function ToolOutput({
  name,
  output,
  theme,
  expanded
}: {
  name: string
  output: unknown
  theme: Theme
  expanded: boolean
}) {
  const data = output as Record<string, unknown>
  if (typeof data?.diff === "string")
    return <DiffView lines={diffLines(data.diff, expanded ? 400 : 40)} />
  if (
    (name === "sh_run" || name === "sh_read") &&
    typeof data?.output === "string"
  ) {
    return (
      <OutputLines
        text={data.output}
        exitCode={typeof data.exitCode === "number" ? data.exitCode : null}
        theme={theme}
        expanded={expanded}
      />
    )
  }
  if (name === "task" && typeof data?.summary === "string") {
    return (
      <Box paddingLeft={2}>
        <Text color={theme.muted}>
          {expanded ? data.summary : data.summary.slice(0, 300)}
        </Text>
      </Box>
    )
  }
  return null
}

/** La salida de un comando: las últimas líneas, o todas con ctrl+o. */
function OutputLines({
  text,
  exitCode,
  theme,
  expanded
}: {
  text: string
  exitCode: number | null
  theme: Theme
  expanded: boolean
}) {
  const lines = text.trimEnd().split("\n").filter(Boolean)
  const shown = expanded ? lines.slice(-400) : lines.slice(-6)
  return (
    <Box
      flexDirection="column"
      paddingLeft={2}
    >
      {lines.length > shown.length && (
        <Text color={theme.faint}>
          … {lines.length - shown.length} líneas más arriba (ctrl+o)
        </Text>
      )}
      {shown.map((line, index) => (
        <Text
          key={index}
          color={theme.muted}
          wrap="truncate-end"
        >
          {line}
        </Text>
      ))}
      {exitCode !== null && exitCode !== 0 && (
        <Text color={theme.alarm}>salió con {exitCode}</Text>
      )}
    </Box>
  )
}

/** Un `!comando` que corriste tú (no pasó por el modelo). */
export function ShellView({
  run,
  pending,
  expanded
}: {
  run: ShellRun | { command: string; id: string }
  /** Todavía no termina. */
  pending?: boolean
  expanded: boolean
}) {
  const theme = useTheme()
  const done = "output" in run ? run : null
  const failed = done && (done.timedOut || (done.exitCode ?? 0) !== 0)
  return (
    <Box
      flexDirection="column"
      marginTop={1}
    >
      <Text wrap="truncate-end">
        <Text color={theme.warning}>! </Text>
        <Text color={theme.fg}>{run.command}</Text>
        <Text color={theme.faint}>
          {pending
            ? "  corriendo…"
            : done
              ? `  ${failed ? (done.timedOut ? "tiempo agotado" : `salió con ${done.exitCode}`) : "listo"} · ${(done.ms / 1000).toFixed(1)} s`
              : ""}
        </Text>
      </Text>
      {done && done.output.trim() ? (
        <OutputLines
          text={done.output}
          exitCode={null}
          theme={theme}
          expanded={expanded}
        />
      ) : null}
    </Box>
  )
}

export function DiffView({ lines }: { lines: DiffLine[] }) {
  const theme = useTheme()
  if (lines.length === 0) return null
  const color: Record<DiffLine["kind"], string> = {
    add: theme.success,
    del: theme.alarm,
    hunk: theme.info,
    ctx: theme.faint
  }
  return (
    <Box
      flexDirection="column"
      paddingLeft={2}
    >
      {lines.map((line, index) => (
        <Text
          key={index}
          color={color[line.kind]}
          wrap="truncate-end"
        >
          {line.text}
        </Text>
      ))}
    </Box>
  )
}
