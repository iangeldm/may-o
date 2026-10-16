import { Box, Text, useWindowSize } from "ink"
import type { ReactNode } from "react"
import { useTheme } from "../theme"

/*
 * Un diálogo encima de todo, centrado arriba: una tarjeta redonda (como las
 * de la web) con título, contenido y, abajo, las teclas que sirven. Esc lo
 * cierra (lo maneja quien lo abre).
 */

export function Dialog({
  title,
  keys = [],
  width = 72,
  children
}: {
  title: string
  /** Pistas del pie: [["enter", "elegir"], ["esc", "cerrar"]]. */
  keys?: [string, string][]
  width?: number
  children: ReactNode
}) {
  const theme = useTheme()
  const { columns, rows } = useWindowSize()
  const cols = columns || 100
  const inner = Math.max(30, Math.min(width, cols - 4))
  return (
    <Box
      position="absolute"
      top={Math.max(1, Math.floor((rows || 30) / 8))}
      left={Math.max(0, Math.floor((cols - inner) / 2))}
      width={inner}
      flexDirection="column"
      backgroundColor={theme.surface}
      borderStyle="round"
      borderColor={theme.faint}
      paddingX={2}
    >
      <Box justifyContent="space-between">
        <Text
          bold
          color={theme.fg}
        >
          {title}
        </Text>
        <Text color={theme.faint}>esc cerrar</Text>
      </Box>
      <Box
        flexDirection="column"
        marginTop={1}
      >
        {children}
      </Box>
      {keys.length > 0 && (
        <Box marginTop={1}>
          <Keys
            keys={keys}
            quiet
          />
        </Box>
      )}
    </Box>
  )
}

/**
 * «enter elegir · ctrl+f favorito»: la tecla en el color del texto, lo que
 * hace atenuado. `quiet` (pies de pantalla y diálogos): todo un tono más
 * bajo y separado por aire en vez de puntos.
 */
export function Keys({
  keys,
  quiet = false
}: {
  keys: [string, string][]
  quiet?: boolean
}) {
  const theme = useTheme()
  return (
    <Text wrap="truncate-end">
      {keys.map(([key, label], index) => (
        <Text key={key}>
          {index > 0 ? (
            <Text color={theme.faint}>{quiet ? "   " : " · "}</Text>
          ) : null}
          <Text color={quiet ? theme.muted : theme.fg}>{key}</Text>
          <Text color={quiet ? theme.faint : theme.muted}> {label}</Text>
        </Text>
      ))}
    </Text>
  )
}
