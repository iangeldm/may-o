import type { UIMessage } from "ai"
import { Box, type DOMElement, Text, useBoxMetrics } from "ink"
import { useEffect, useRef } from "react"
import type { ShellRun } from "../shell"
import { MessageView, ShellView, type ViewOptions } from "./message-view"
import { useTheme } from "./theme"

/*
 * La conversación con scroll propio (la pantalla completa no usa el
 * historial de la terminal): se dibujan los últimos mensajes dentro de una
 * caja que recorta, y se corre hacia arriba con PgUp. Mientras no subas,
 * sigue lo último que llega.
 */

export type TranscriptItem =
  | { kind: "message"; id: string; message: UIMessage }
  | {
      kind: "shell"
      id: string
      run: ShellRun | { id: string; command: string }
      pending?: boolean
    }
  | { kind: "divider"; id: string; text: string }

/** Cuántos se dibujan como mucho (los de antes siguen en /sessions). */
const WINDOW = 60

export function Transcript({
  items,
  live,
  options,
  scrollBack,
  onMeasure
}: {
  items: TranscriptItem[]
  live: UIMessage | null
  options: ViewOptions
  /** Líneas subidas desde el final (0 = siguiendo lo último). */
  scrollBack: number
  /** Cuánto se puede subir, para que quien maneja PgUp no se pase. */
  onMeasure: (maxScroll: number, viewport: number) => void
}) {
  const theme = useTheme()
  const frame = useRef<DOMElement>(null)
  const content = useRef<DOMElement>(null)
  const outer = useBoxMetrics(frame)
  const inner = useBoxMetrics(content)
  const maxScroll = Math.max(0, inner.height - outer.height)
  const back = Math.min(scrollBack, maxScroll)

  useEffect(() => {
    onMeasure(maxScroll, outer.height)
  }, [maxScroll, outer.height])

  const shown = items.slice(-WINDOW)
  const hidden = items.length - shown.length
  return (
    <Box
      ref={frame}
      flexGrow={1}
      flexDirection="column"
      overflow="hidden"
    >
      <Box
        ref={content}
        flexDirection="column"
        flexShrink={0}
        marginTop={-(maxScroll - back)}
        paddingRight={1}
      >
        {hidden > 0 && (
          <Text color={theme.faint}>
            … {hidden} mensajes antes (ábrela en /sessions para verla completa)
          </Text>
        )}
        {shown.map((item) =>
          item.kind === "message" ? (
            <MessageView
              key={item.id}
              message={item.message}
              options={options}
            />
          ) : item.kind === "shell" ? (
            <ShellView
              key={item.id}
              run={item.run}
              pending={item.pending}
              expanded={options.expanded}
            />
          ) : (
            <Box
              key={item.id}
              marginTop={1}
            >
              <Text color={theme.faint}>── {item.text} ──</Text>
            </Box>
          )
        )}
        {live && (
          <MessageView
            message={live}
            options={options}
          />
        )}
      </Box>
      {back > 0 && (
        <Box
          position="absolute"
          bottom={0}
          right={1}
          backgroundColor={theme.surface}
          paddingX={1}
        >
          <Text color={theme.muted}>↓ {back} líneas más abajo · PgDn</Text>
        </Box>
      )}
    </Box>
  )
}
