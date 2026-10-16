import { Box, Text } from "ink"
import os from "node:os"
import type { ReactNode } from "react"
import { type SessionMetrics, compact, contextText, dollars } from "../metrics"
import type { ShellRun } from "../shell"
import { MODE_LABEL, PROFILE_LABEL, modeColor, useTheme } from "./theme"
import { Keys } from "./ui/dialog"

/*
 * Lo que rodea a la conversación, con la cara de May-O (la misma sala de
 * chat de la web, en la terminal): al empezar, la marca y un saludo encima
 * de la caja redonda donde escribes; en una conversación, una línea arriba
 * con dónde trabaja, un filete fino debajo, el lateral separado por una
 * línea (≥120 columnas) y las teclas abajo, sin cajas de color.
 */

/** La marca: un punto y el nombre, como en la barra de la web. */
export function Brand({ dim = false }: { dim?: boolean }) {
  const theme = useTheme()
  return (
    <Text>
      <Text color={dim ? theme.muted : theme.accent}>●</Text>
      <Text
        bold
        color={theme.fg}
      >
        {" "}
        May-O
      </Text>
    </Text>
  )
}

/** La carpeta corta: «~/dev/may-o» en vez de la ruta entera. */
export function shortFolder(folder: string, max = 40) {
  const home = os.homedir()
  const relative = folder.startsWith(home)
    ? `~${folder.slice(home.length).replace(/\\/g, "/")}`
    : folder.replace(/\\/g, "/")
  if (relative.length <= max) return relative
  const parts = relative.split("/")
  return `…/${parts.slice(-2).join("/")}`
}

/** Arriba en una conversación: marca · carpeta, el título y un filete. */
export function Header({
  folder,
  title,
  remote,
  width
}: {
  folder: string
  title: string
  remote?: string
  width: number
}) {
  const theme = useTheme()
  return (
    <Box flexDirection="column">
      <Box
        justifyContent="space-between"
        paddingX={2}
      >
        <Text wrap="truncate-end">
          <Brand dim />
          <Text color={theme.faint}>{"  "}</Text>
          <Text color={theme.muted}>{remote ?? shortFolder(folder)}</Text>
        </Text>
        <Box
          flexShrink={1}
          marginLeft={2}
        >
          <Text
            color={theme.fg}
            wrap="truncate-end"
          >
            {title}
          </Text>
        </Box>
      </Box>
      <Box paddingX={1}>
        <Text color={theme.selected}>{"─".repeat(Math.max(0, width - 2))}</Text>
      </Box>
    </Box>
  )
}

/** Dentro de la caja, abajo: perfil y modo a la izquierda, el modelo a la derecha. */
export function MetaRow({
  profile,
  model,
  provider,
  mode,
  metrics
}: {
  profile: string
  model: string | null
  provider: string | null
  mode: string
  /** La línea de la sesión: «↑3k ↓200 · ctx 1k/10k (10%) · $0,03 · 42 tok/s». */
  metrics: string[]
}) {
  const theme = useTheme()
  const color = modeColor(theme, mode)
  return (
    <Box
      flexGrow={1}
      justifyContent="space-between"
    >
      <Box flexShrink={0}>
        <Text>
          <Text color={theme.muted}>{PROFILE_LABEL[profile] ?? profile}</Text>
          <Text color={theme.faint}> · </Text>
          <Text color={color ?? theme.muted}>{MODE_LABEL[mode] ?? mode}</Text>
        </Text>
      </Box>
      {metrics.length > 0 ? (
        <Box
          flexShrink={1}
          marginLeft={2}
        >
          <Text
            color={theme.faint}
            wrap="truncate-end"
          >
            {metrics.join(" · ")}
          </Text>
        </Box>
      ) : null}
      <Box
        flexShrink={1}
        marginLeft={2}
      >
        <Text wrap="truncate-start">
          {model ? (
            <>
              {provider ? <Text color={theme.faint}>{provider} </Text> : null}
              <Text color={theme.fg}>{model}</Text>
              <Text color={theme.faint}> ▾</Text>
            </>
          ) : (
            <Text color={theme.warning}>sin modelo · ctrl+t</Text>
          )}
        </Text>
      </Box>
    </Box>
  )
}

export function Footer({ busy, version }: { busy: boolean; version: string }) {
  const theme = useTheme()
  const keys: [string, string][] = busy
    ? [
        ["esc", "detener"],
        ["enter", "encaminar"],
        ["ctrl+o", "ver salida"]
      ]
    : [
        ["ctrl+p", "comandos"],
        ["ctrl+t", "modelo"],
        ["shift+tab", "modo"],
        ["ctrl+b", "lateral"],
        ["ctrl+s", "sesiones"]
      ]
  return (
    <Box
      justifyContent="space-between"
      paddingX={2}
    >
      <Box flexShrink={1}>
        <Keys
          keys={keys}
          quiet
        />
      </Box>
      <Box
        flexShrink={0}
        marginLeft={2}
      >
        <Text color={theme.faint}>v{version}</Text>
      </Box>
    </Box>
  )
}

export const SIDEBAR_WIDTH = 34

export function Sidebar({
  title,
  folder,
  model,
  provider,
  via,
  mode,
  metrics,
  window,
  todo,
  shell
}: {
  title: string
  folder: string
  model: string | null
  provider: string | null
  via: string | null
  mode: string
  metrics: SessionMetrics
  /** La ventana de contexto del modelo (0 si no se sabe). */
  window: number
  todo: { text: string; status: string }[]
  shell: ShellRun[]
}) {
  const theme = useTheme()
  const Section = ({
    label,
    children
  }: {
    label: string
    children: ReactNode
  }) => (
    <Box
      flexDirection="column"
      marginBottom={1}
    >
      <Text color={theme.faint}>{label.toUpperCase()}</Text>
      {children}
    </Box>
  )
  return (
    <Box
      width={SIDEBAR_WIDTH}
      flexShrink={0}
      flexDirection="column"
      borderStyle="single"
      borderTop={false}
      borderRight={false}
      borderBottom={false}
      borderLeftColor={theme.selected}
      paddingLeft={2}
      paddingRight={1}
    >
      {title ? (
        <Box marginBottom={1}>
          <Text
            bold
            color={theme.fg}
            wrap="truncate-end"
          >
            {title}
          </Text>
        </Box>
      ) : null}
      <Section label="Carpeta">
        <Text
          color={theme.muted}
          wrap="truncate-start"
        >
          {shortFolder(folder, SIDEBAR_WIDTH - 4)}
        </Text>
      </Section>
      <Section label="Modelo">
        <Text
          color={model ? theme.fg : theme.warning}
          wrap="truncate-end"
        >
          {model ?? "sin modelo"}
        </Text>
        {provider ? (
          <Text color={theme.muted}>
            {provider}
            {via ? ` · ${via}` : ""}
          </Text>
        ) : null}
      </Section>
      <Section label="Modo">
        <Text color={modeColor(theme, mode) ?? theme.fg}>
          {MODE_LABEL[mode] ?? mode}
        </Text>
      </Section>
      {metrics.input + metrics.output > 0 && (
        <Section label="En esta sesión">
          <Text color={theme.fg}>
            ↑ {compact(metrics.input)} entrada · ↓ {compact(metrics.output)}{" "}
            salida
          </Text>
          {contextText(metrics.context, window) ? (
            <Text color={theme.muted}>
              {contextText(metrics.context, window)}
            </Text>
          ) : null}
          <Text color={theme.muted}>
            {metrics.cost !== null ? dollars(metrics.cost) : "sin precio"}
            {metrics.speed !== null
              ? ` · ${Math.round(metrics.speed)} tok/s`
              : ""}
          </Text>
        </Section>
      )}
      {todo.length > 0 && (
        <Section label="Tareas">
          {todo.slice(0, 12).map((item, index) => (
            <Text
              key={index}
              wrap="truncate-end"
              color={
                item.status === "done"
                  ? theme.faint
                  : item.status === "in_progress"
                    ? theme.warning
                    : theme.fg
              }
            >
              {item.status === "done"
                ? "✓ "
                : item.status === "in_progress"
                  ? "› "
                  : "○ "}
              {item.text}
            </Text>
          ))}
        </Section>
      )}
      {shell.length > 0 && (
        <Section label="Va con tu próximo mensaje">
          {shell.map((run) => (
            <Text
              key={run.id}
              color={theme.muted}
              wrap="truncate-end"
            >
              ! {run.command}
            </Text>
          ))}
          <Text color={theme.faint}>esc con la caja vacía los quita</Text>
        </Section>
      )}
    </Box>
  )
}
