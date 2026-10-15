import { Box, Text, useInput, usePaste } from "ink"
import { useMemo, useRef, useState } from "react"
import { type CommandInfo, suggestCommands } from "../commands"
import { mentionAtEnd, suggestFiles } from "../mentions"

/*
 * Donde escribes: cursor con ←/→, historial con ↑/↓, `\` + Enter para otra
 * línea, pegar texto largo, Tab completa `/comandos` y `@archivos`.
 */

interface Props {
  active: boolean
  busy: boolean
  files: () => string[]
  history: string[]
  /** Los comandos propios (`.mayo/commands/`). */
  custom: CommandInfo[]
  onSubmit: (text: string) => void
}

export function Composer({
  active,
  busy,
  files,
  history,
  custom,
  onSubmit
}: Props) {
  const [value, setValue] = useState("")
  const [cursor, setCursor] = useState(0)
  const [pick, setPick] = useState(0)
  const browsing = useRef<number | null>(null)

  const suggestions = useMemo(() => {
    const commands = suggestCommands(value, 6, custom)
    if (commands.length > 0) {
      return commands.map((command) => ({
        label: `/${command.name}`,
        hint: command.description,
        apply: () => `/${command.name}${command.args ? " " : ""}`
      }))
    }
    const partial = mentionAtEnd(value)
    if (partial === null) return []
    return suggestFiles(files(), partial).map((file) => ({
      label: `@${file}`,
      hint: "",
      apply: () => `${value.slice(0, value.length - partial.length)}${file} `
    }))
  }, [value, files, custom])

  const set = (next: string, at = next.length) => {
    setValue(next)
    setCursor(at)
    setPick(0)
  }

  usePaste(
    (text) => {
      const clean = text.replace(/\r\n?/g, "\n")
      set(
        value.slice(0, cursor) + clean + value.slice(cursor),
        cursor + clean.length
      )
    },
    { isActive: active }
  )

  useInput(
    (input, key) => {
      if (key.tab) {
        const chosen = suggestions[pick]
        if (chosen) set(chosen.apply())
        return
      }
      if (key.return) {
        // `\` al final: otra línea en vez de enviar.
        if (value.slice(0, cursor).endsWith("\\")) {
          set(`${value.slice(0, cursor - 1)}\n${value.slice(cursor)}`, cursor)
          return
        }
        const text = value.trim()
        if (!text) return
        browsing.current = null
        set("")
        onSubmit(text)
        return
      }
      if (key.upArrow) {
        if (suggestions.length > 0) {
          setPick((current) => Math.max(0, current - 1))
          return
        }
        if (history.length === 0) return
        const index =
          browsing.current === null
            ? history.length - 1
            : Math.max(0, browsing.current - 1)
        browsing.current = index
        set(history[index])
        return
      }
      if (key.downArrow) {
        if (suggestions.length > 0) {
          setPick((current) => Math.min(suggestions.length - 1, current + 1))
          return
        }
        if (browsing.current === null) return
        const index = browsing.current + 1
        browsing.current = index < history.length ? index : null
        set(index < history.length ? history[index] : "")
        return
      }
      if (key.leftArrow) return setCursor((at) => Math.max(0, at - 1))
      if (key.rightArrow)
        return setCursor((at) => Math.min(value.length, at + 1))
      if (key.home || (key.ctrl && input === "a")) return setCursor(0)
      if (key.end || (key.ctrl && input === "e")) return setCursor(value.length)
      if (key.ctrl && input === "u") return set(value.slice(cursor), 0)
      if (key.backspace || key.delete) {
        if (cursor === 0) return
        set(value.slice(0, cursor - 1) + value.slice(cursor), cursor - 1)
        return
      }
      if (key.ctrl || key.meta || key.escape || !input) return
      set(
        value.slice(0, cursor) + input + value.slice(cursor),
        cursor + input.length
      )
    },
    { isActive: active }
  )

  const before = value.slice(0, cursor)
  const at = value[cursor] ?? " "
  const after = value.slice(cursor + 1)

  return (
    <Box flexDirection="column">
      <Box
        borderStyle="round"
        borderColor={busy ? "gray" : "cyan"}
        paddingX={1}
      >
        <Text color="cyan">{"› "}</Text>
        {value ? (
          <Text>
            {before}
            <Text inverse>{at === "\n" ? " " : at}</Text>
            {at === "\n" ? "\n" : ""}
            {after}
          </Text>
        ) : (
          <Text dimColor>
            {busy
              ? "Trabajando… escribe para encaminarlo, Esc para detener"
              : "Pregunta o pide algo · /help · @archivo"}
          </Text>
        )}
      </Box>
      {active && suggestions.length > 0 && (
        <Box
          flexDirection="column"
          paddingX={2}
        >
          {suggestions.map((item, index) => (
            <Text
              key={item.label}
              color={index === pick ? "cyan" : undefined}
              dimColor={index !== pick}
            >
              {index === pick ? "› " : "  "}
              {item.label}
              {item.hint ? `  ${item.hint}` : ""}
            </Text>
          ))}
        </Box>
      )}
    </Box>
  )
}
