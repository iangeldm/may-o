import { Box, Text, useInput, useWindowSize } from "ink"
import { useEffect, useMemo, useState } from "react"
import { fuzzyFilter } from "../../fuzzy"
import { useWheel } from "../mouse"
import { useTheme } from "../theme"
import { TextField, useField } from "./field"

/*
 * La lista de todos los diálogos (/models, /providers, /sessions, la
 * paleta…): se escribe para filtrar (búsqueda difusa), ↑/↓ o PgUp/PgDn para
 * moverse, Enter elige. Los grupos se muestran con su título; al filtrar se
 * aplanan y queda primero lo que mejor calza. `actions` son atajos con ctrl
 * sobre la fila elegida (ctrl+f favorito…).
 */

export interface SelectItem<T> {
  key: string
  title: string
  description?: string
  group?: string
  /** A la derecha: «Gratis», «conectado», «ctrl+x m»… */
  tag?: string
  tagTone?: "success" | "warning" | "alarm" | "info" | "muted"
  /** Una marca a la izquierda (● conectado, ★ favorito). */
  mark?: string
  markTone?: "success" | "warning" | "alarm" | "info" | "muted"
  disabled?: boolean
  /** Más texto donde buscar (no se muestra). */
  search?: string
  value: T
}

export interface SelectAction<T> {
  /** La letra con ctrl («f» = ctrl+f). */
  ctrl: string
  label: string
  run: (item: SelectItem<T> | undefined) => void
}

interface Props<T> {
  items: SelectItem<T>[]
  onSelect: (item: SelectItem<T>) => void
  actions?: SelectAction<T>[]
  placeholder?: string
  /** Filas visibles. */
  height?: number
  empty?: string
  active?: boolean
  /** Sin cuadro de búsqueda (listas cortas, p. ej. sí/no). */
  searchable?: boolean
  /** Lo escrito en la búsqueda, para quien quiera usarlo (un id a mano). */
  onQuery?: (query: string) => void
  /** La fila elegida cambió (vista previa). */
  onCursor?: (item: SelectItem<T>) => void
}

type Row<T> =
  | { kind: "group"; title: string }
  | { kind: "item"; item: SelectItem<T>; index: number }

export function Select<T>({
  items,
  onSelect,
  actions = [],
  placeholder = "Buscar…",
  height: wanted = 12,
  empty = "Nada por aquí.",
  active = true,
  searchable = true,
  onQuery,
  onCursor
}: Props<T>) {
  const theme = useTheme()
  // Que el diálogo quepa en la terminal (título, búsqueda y pie aparte).
  const { rows: screen } = useWindowSize()
  const height = Math.max(4, Math.min(wanted, (screen || 30) - 16))
  const { buffer, setBuffer } = useField()
  const query = buffer.text
  const [cursor, setCursor] = useState(0)

  const visible = useMemo(
    () =>
      query.trim()
        ? fuzzyFilter(items, query, (item) => [
            item.title,
            item.description ?? "",
            item.group ?? "",
            item.search ?? ""
          ])
        : items,
    [items, query]
  )

  useEffect(() => {
    setCursor(0)
    onQuery?.(query)
  }, [query])

  useEffect(() => {
    const item = visible[cursor]
    if (item) onCursor?.(item)
  }, [cursor, visible])

  // Que la fila elegida no quede en una deshabilitada.
  const move = (from: number, step: number) => {
    let next = from
    for (let tries = 0; tries < visible.length; tries++) {
      next = Math.max(0, Math.min(visible.length - 1, next + step))
      if (!visible[next]?.disabled) return next
      if (next === 0 || next === visible.length - 1) break
    }
    return from
  }

  useInput(
    (input, key) => {
      if (key.upArrow) return setCursor((at) => move(at, -1))
      if (key.downArrow) return setCursor((at) => move(at, 1))
      if (key.pageUp) return setCursor((at) => Math.max(0, at - (height - 1)))
      if (key.pageDown)
        return setCursor((at) =>
          Math.min(visible.length - 1, at + (height - 1))
        )
      if (key.return) {
        const chosen = visible[cursor]
        if (chosen && !chosen.disabled) onSelect(chosen)
        return
      }
      if (key.ctrl) {
        const action = actions.find((item) => item.ctrl === input)
        if (action) action.run(visible[cursor])
      }
    },
    { isActive: active }
  )

  // La rueda del mouse mueve la fila elegida, como las flechas.
  useWheel(
    (direction) => setCursor((at) => move(at, direction === "up" ? -1 : 1)),
    active
  )

  // Las filas con los títulos de grupo (sin grupos al filtrar).
  const rows: Row<T>[] = []
  let lastGroup: string | undefined
  visible.forEach((item, index) => {
    if (!query.trim() && item.group && item.group !== lastGroup) {
      rows.push({ kind: "group", title: item.group })
      lastGroup = item.group
    }
    rows.push({ kind: "item", item, index })
  })
  const selectedRow = rows.findIndex(
    (row) => row.kind === "item" && row.index === cursor
  )
  // Lo que cabe en `height` líneas (un título de grupo no al principio gasta dos).
  const fit = (from: number) => {
    const out: Row<T>[] = []
    let used = 0
    for (let at = from; at < rows.length; at++) {
      const row = rows[at]!
      const cost = row.kind === "group" && out.length > 0 ? 2 : 1
      if (used + cost > height) break
      out.push(row)
      used += cost
    }
    return out
  }
  let start = Math.max(
    0,
    Math.min(selectedRow - Math.floor(height / 2), rows.length - height)
  )
  let shown = fit(start)
  while (selectedRow >= start + shown.length && start < rows.length - 1) {
    start++
    shown = fit(start)
  }

  const tone = (name?: SelectItem<T>["tagTone"]) =>
    name === "success"
      ? theme.success
      : name === "warning"
        ? theme.warning
        : name === "alarm"
          ? theme.alarm
          : name === "info"
            ? theme.info
            : theme.muted

  return (
    <Box flexDirection="column">
      {searchable && (
        <Box marginBottom={1}>
          <Text color={theme.faint}>{"› "}</Text>
          <TextField
            value={buffer}
            onChange={setBuffer}
            placeholder={placeholder}
            active={active}
          />
        </Box>
      )}
      <Box
        flexDirection="column"
        height={height}
        flexShrink={0}
      >
        {visible.length === 0 ? (
          <Text color={theme.muted}>{empty}</Text>
        ) : (
          shown.map((row, index) =>
            row.kind === "group" ? (
              <Box
                key={`g:${row.title}:${index}`}
                marginTop={index === 0 ? 0 : 1}
              >
                <Text
                  color={theme.muted}
                  bold
                >
                  {row.title}
                </Text>
              </Box>
            ) : (
              <Box
                key={row.item.key}
                backgroundColor={
                  row.index === cursor ? theme.selected : undefined
                }
                paddingX={1}
              >
                <Box flexGrow={1}>
                  <Text wrap="truncate-end">
                    <Text color={tone(row.item.markTone)}>
                      {row.item.mark ? `${row.item.mark} ` : ""}
                    </Text>
                    <Text
                      color={row.item.disabled ? theme.faint : theme.fg}
                      bold={row.index === cursor}
                    >
                      {row.item.title}
                    </Text>
                    {row.item.description ? (
                      <Text color={theme.muted}> {row.item.description}</Text>
                    ) : null}
                  </Text>
                </Box>
                {row.item.tag ? (
                  <Box
                    flexShrink={0}
                    marginLeft={2}
                  >
                    <Text color={tone(row.item.tagTone)}>{row.item.tag}</Text>
                  </Box>
                ) : null}
              </Box>
            )
          )
        )}
      </Box>
      {rows.length > height && (
        <Text color={theme.faint}>
          {cursor + 1} de {visible.length}
        </Text>
      )}
    </Box>
  )
}
