import { Text, useInput, usePaste } from "ink"
import { useRef, useState } from "react"
import * as edit from "../composer/buffer"
import { useTheme } from "../theme"

/*
 * Un campo de una línea (clave, dirección, correo, búsqueda): cursor con
 * ←/→, saltos por palabra, pegar y, si es secreto, puntos en vez de letras.
 */

export function useField(initial = "") {
  const [buffer, setBuffer] = useState<edit.Buffer>(() => edit.at(initial))
  return { buffer, setBuffer }
}

/** Aplica una tecla al texto; `true` si la usó. */
export function fieldKey(
  buffer: edit.Buffer,
  input: string,
  key: Parameters<Parameters<typeof useInput>[0]>[1]
): edit.Buffer | null {
  if (key.leftArrow)
    return key.ctrl || key.meta ? edit.wordLeft(buffer) : edit.left(buffer)
  if (key.rightArrow)
    return key.ctrl || key.meta ? edit.wordRight(buffer) : edit.right(buffer)
  if (key.home || (key.ctrl && input === "a")) return edit.lineStart(buffer)
  if (key.end || (key.ctrl && input === "e")) return edit.lineEnd(buffer)
  if (key.ctrl && input === "u") return edit.killToStart(buffer)
  if (key.ctrl && input === "k") return edit.killToEnd(buffer)
  if (key.ctrl && input === "w") return edit.deleteWordBack(buffer)
  if (key.backspace || (key.delete && !key.ctrl))
    return key.meta ? edit.deleteWordBack(buffer) : edit.backspace(buffer)
  if (key.ctrl || key.meta || key.escape || key.return || key.tab || !input)
    return null
  if (key.upArrow || key.downArrow || key.pageUp || key.pageDown) return null
  return edit.insert(buffer, input.replace(/[\r\n]/g, ""))
}

interface Props {
  value: edit.Buffer
  onChange: (next: edit.Buffer) => void
  onSubmit?: (text: string) => void
  placeholder?: string
  mask?: boolean
  active?: boolean
}

export function TextField({
  value,
  onChange,
  onSubmit,
  placeholder = "",
  mask = false,
  active = true
}: Props) {
  const theme = useTheme()
  // Varias teclas antes de volver a dibujar: siempre sobre el último texto.
  const latest = useRef(value)
  latest.current = value
  const update = (next: edit.Buffer) => {
    latest.current = next
    onChange(next)
  }
  usePaste(
    (text) =>
      update(edit.insert(latest.current, text.replace(/[\r\n]+/g, " "))),
    { isActive: active }
  )
  useInput(
    (input, key) => {
      if (key.return) return onSubmit?.(latest.current.text.trim())
      const next = fieldKey(latest.current, input, key)
      if (next) update(next)
    },
    { isActive: active }
  )

  const shown = mask ? "•".repeat(value.text.length) : value.text
  if (!shown && placeholder) {
    return (
      <Text>
        {active ? <Text inverse> </Text> : null}
        <Text color={theme.faint}>{placeholder}</Text>
      </Text>
    )
  }
  const before = shown.slice(0, value.cursor)
  const at = shown[value.cursor] ?? " "
  const after = shown.slice(value.cursor + 1)
  return (
    <Text color={theme.fg}>
      {before}
      {active ? <Text inverse>{at}</Text> : at}
      {after}
    </Text>
  )
}
