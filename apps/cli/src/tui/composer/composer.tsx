import { Box, Text, useInput, usePaste } from "ink"
import { type ReactNode, useEffect, useMemo, useRef, useState } from "react"
import { useTheme } from "../theme"
import { type Sources, type Suggestion, suggest } from "./autocomplete"
import * as edit from "./buffer"

/*
 * Donde escribes: una caja redonda, como la de la web, con el perfil, el
 * modo y el modelo abajo. Enter envía; shift+Enter (terminales que lo
 * distinguen), alt+Enter o `\` al final abren otra línea.
 * ↑/↓ se mueven entre líneas y, en la primera o la última, por lo que ya
 * escribiste. `/` sugiere comandos y skills, `@` archivos, carpetas y
 * agentes; Tab o Enter eligen. `!` con el cuadro vacío pasa a la terminal:
 * lo que escribas corre en la carpeta (Esc vuelve).
 */

export type ComposerMode = "normal" | "shell"

interface Props {
  active: boolean
  busy: boolean
  history: string[]
  sources: Sources
  onSubmit: (text: string, mode: ComposerMode) => void
  /** La fila de abajo: perfil · modelo · proveedor. */
  meta?: ReactNode
  /** Texto que pone otro (la paleta): cambia `nonce` para volver a ponerlo. */
  inject?: { text: string; nonce: number }
  maxLines?: number
  width?: number
}

export function Composer({
  active,
  busy,
  history,
  sources,
  onSubmit,
  meta,
  inject,
  maxLines = 8
}: Props) {
  const theme = useTheme()
  const [buffer, setBuffer] = useState<edit.Buffer>(edit.EMPTY)
  const [mode, setMode] = useState<ComposerMode>("normal")
  const [pick, setPick] = useState(0)
  const [dismissed, setDismissed] = useState(false)
  const browsing = useRef<number | null>(null)
  const draft = useRef("")
  // Las teclas pueden llegar varias antes de volver a dibujar: siempre el último texto.
  const latest = useRef(buffer)
  latest.current = buffer

  useEffect(() => {
    if (!inject) return
    setMode("normal")
    setBuffer(edit.at(inject.text))
  }, [inject?.nonce])

  const suggestions: Suggestion[] = useMemo(
    () => (mode === "normal" && !dismissed ? suggest(buffer, sources) : []),
    [buffer, sources, mode, dismissed]
  )
  const open = active && suggestions.length > 0

  const change = (next: edit.Buffer) => {
    latest.current = next
    setBuffer(next)
    setPick(0)
    setDismissed(false)
  }

  const send = (text: string) => {
    browsing.current = null
    draft.current = ""
    change(edit.EMPTY)
    onSubmit(text, mode)
    if (mode === "shell") setMode("normal")
  }

  const historyMove = (direction: -1 | 1) => {
    if (history.length === 0) return
    if (browsing.current === null) {
      if (direction === 1) return
      draft.current = buffer.text
      browsing.current = history.length - 1
    } else {
      const next = browsing.current + direction
      if (next >= history.length) {
        browsing.current = null
        return change(edit.at(draft.current))
      }
      browsing.current = Math.max(0, next)
    }
    change(edit.at(history[browsing.current] ?? ""))
  }

  usePaste(
    (text) => change(edit.insert(latest.current, text.replace(/\r\n?/g, "\n"))),
    { isActive: active }
  )

  useInput(
    (input, key) => {
      const buffer = latest.current
      if (open && (key.tab || key.return) && !key.shift) {
        const chosen = suggestions[Math.min(pick, suggestions.length - 1)]
        if (!chosen) return
        if (key.return && chosen.runs) return send(chosen.key)
        return change(chosen.apply(buffer))
      }
      if (key.tab) return
      if (key.return) {
        // alt+Enter, shift+Enter (terminales con kitty) o `\` al final: otra línea.
        if (key.meta || key.shift) return change(edit.insert(buffer, "\n"))
        if (buffer.text.slice(0, buffer.cursor).endsWith("\\")) {
          return change(edit.insert(edit.backspace(buffer), "\n"))
        }
        const text = buffer.text.trim()
        if (text) send(text)
        return
      }
      if (key.escape) {
        if (open) return setDismissed(true)
        if (mode === "shell") {
          setMode("normal")
          change(edit.EMPTY)
        }
        return
      }
      if (key.upArrow || key.downArrow) {
        const direction = key.upArrow ? -1 : 1
        if (open) {
          return setPick((at) =>
            Math.max(0, Math.min(suggestions.length - 1, at + direction))
          )
        }
        const moved = edit.verticalMove(buffer, direction)
        if (moved) {
          latest.current = moved
          return setBuffer(moved)
        }
        return historyMove(direction)
      }
      if (key.pageUp || key.pageDown) return
      if (input === "!" && mode === "normal" && buffer.text === "") {
        return setMode("shell")
      }
      if (
        (key.backspace || key.delete) &&
        mode === "shell" &&
        buffer.text === ""
      ) {
        return setMode("normal")
      }
      if (key.leftArrow)
        return change(
          key.ctrl || key.meta ? edit.wordLeft(buffer) : edit.left(buffer)
        )
      if (key.rightArrow)
        return change(
          key.ctrl || key.meta ? edit.wordRight(buffer) : edit.right(buffer)
        )
      if (key.home || (key.ctrl && input === "a"))
        return change(edit.lineStart(buffer))
      if (key.end || (key.ctrl && input === "e"))
        return change(edit.lineEnd(buffer))
      if (key.ctrl && input === "u") return change(edit.killToStart(buffer))
      if (key.ctrl && input === "k") return change(edit.killToEnd(buffer))
      if (key.ctrl && input === "w") return change(edit.deleteWordBack(buffer))
      // ctrl+j: otra línea (solo llega así en terminales con teclado kitty).
      if (key.ctrl && input === "j") return change(edit.insert(buffer, "\n"))
      if (key.backspace || key.delete)
        return change(
          key.meta ? edit.deleteWordBack(buffer) : edit.backspace(buffer)
        )
      if (key.ctrl || key.meta || !input) return
      change(edit.insert(buffer, input.replace(/\r\n?/g, "\n")))
    },
    { isActive: active }
  )

  const { lines, row, column } = edit.layout(buffer)
  const first = Math.max(
    0,
    Math.min(row - Math.floor(maxLines / 2), lines.length - maxLines)
  )
  const shown = lines.slice(first, first + maxLines)
  // El borde de la caja: encendido mientras escribes, apagado si no.
  const frame =
    mode === "shell"
      ? theme.warning
      : busy || !active
        ? theme.faint
        : theme.muted
  const placeholder =
    mode === "shell"
      ? "Un comando para esta carpeta · esc vuelve"
      : busy
        ? "Trabajando… escribe para encaminarlo · esc detiene"
        : "Pregunta o pide algo"

  return (
    <Box flexDirection="column">
      {open && (
        <Box
          flexDirection="column"
          borderStyle="round"
          borderColor={theme.faint}
          paddingX={0}
        >
          {suggestions.map((item, index) => (
            <Box
              key={item.key}
              backgroundColor={index === pick ? theme.selected : undefined}
              paddingX={1}
            >
              <Box flexGrow={1}>
                <Text wrap="truncate-end">
                  <Text
                    color={theme.fg}
                    bold={index === pick}
                  >
                    {item.label}
                  </Text>
                  {item.hint ? (
                    <Text color={theme.muted}> {item.hint}</Text>
                  ) : null}
                </Text>
              </Box>
              <Box
                flexShrink={0}
                marginLeft={2}
              >
                <Text color={theme.faint}>{item.tag}</Text>
              </Box>
            </Box>
          ))}
        </Box>
      )}
      <Box
        flexDirection="column"
        borderStyle="round"
        borderColor={frame}
        paddingX={1}
      >
        <Box flexDirection="column">
          {buffer.text === "" ? (
            <Text>
              {mode === "shell" ? <Text color={theme.warning}>! </Text> : null}
              {active ? <Text inverse> </Text> : null}
              <Text color={theme.faint}>{placeholder}</Text>
            </Text>
          ) : (
            shown.map((line, index) => {
              const lineIndex = first + index
              const prefix =
                mode === "shell" && lineIndex === 0 ? (
                  <Text color={theme.warning}>! </Text>
                ) : null
              if (lineIndex !== row || !active) {
                return (
                  <Text
                    key={lineIndex}
                    color={theme.fg}
                  >
                    {prefix}
                    {line || " "}
                  </Text>
                )
              }
              return (
                <Text
                  key={lineIndex}
                  color={theme.fg}
                >
                  {prefix}
                  {line.slice(0, column)}
                  <Text inverse>{line[column] ?? " "}</Text>
                  {line.slice(column + 1)}
                </Text>
              )
            })
          )}
          {lines.length > shown.length && (
            <Text color={theme.faint}>
              línea {row + 1} de {lines.length}
            </Text>
          )}
        </Box>
        {meta ? <Box marginTop={1}>{meta}</Box> : null}
      </Box>
    </Box>
  )
}
