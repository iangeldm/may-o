import { Box, Text, useAnimation, useWindowSize } from "ink"
import { useTheme } from "../theme"

/*
 * Los avisos cortos («Modelo: …», «Clave guardada», un error): arriba a la
 * derecha, unos segundos, sin quedar en la conversación. Una píldora
 * redonda con el punto del color de su estado.
 */

export interface Toast {
  id: number
  text: string
  tone: "info" | "success" | "warning" | "error"
}

export function Toasts({ toasts }: { toasts: Toast[] }) {
  const theme = useTheme()
  const { columns } = useWindowSize()
  if (toasts.length === 0) return null
  const width = Math.min(60, Math.max(24, (columns || 100) - 6))
  return (
    <Box
      position="absolute"
      top={1}
      left={Math.max(0, (columns || 100) - width - 2)}
      width={width}
      flexDirection="column"
      gap={0}
    >
      {toasts.slice(-3).map((toast) => {
        const color =
          toast.tone === "error"
            ? theme.alarm
            : toast.tone === "warning"
              ? theme.warning
              : toast.tone === "success"
                ? theme.success
                : theme.info
        return (
          <Box
            key={toast.id}
            backgroundColor={theme.surface}
            borderStyle="round"
            borderColor={theme.faint}
            paddingX={1}
          >
            <Text>
              <Text color={color}>● </Text>
              <Text color={theme.fg}>{toast.text}</Text>
            </Text>
          </Box>
        )
      })}
    </Box>
  )
}

/** Tres puntos que van y vienen: May-O está en ello. */
const FRAMES = ["●∙∙", "∙●∙", "∙∙●", "∙●∙"]

export function Spinner({ color }: { color?: string }) {
  const { frame } = useAnimation({ interval: 180 })
  return <Text color={color}>{FRAMES[frame % FRAMES.length]}</Text>
}
