import { Box, Text, useInput, useWindowSize } from "ink"
import { useEffect, useMemo, useState } from "react"
import type { ThreadInfo } from "../../backend"
import { type AgentInfo, COMMANDS, type CommandInfo } from "../../commands"
import { useTheme } from "../theme"
import { Dialog } from "../ui/dialog"
import { Select, type SelectItem } from "../ui/select"

/*
 * Los diálogos de una lista: la paleta (ctrl+p, todos los comandos), las
 * conversaciones de la carpeta, los agentes y las skills. Y uno de texto
 * para lo que responde un comando (/doctor, /insights, /undo).
 */

function useEscape(onClose: () => void) {
  useInput((_input, key) => {
    if (key.escape) onClose()
  })
}

/** ctrl+p: todos los comandos, por grupo, con su atajo. */
export function PaletteDialog({
  extra,
  onRun,
  onClose
}: {
  extra: CommandInfo[]
  /** Con argumentos, el comando va al composer para completarlo. */
  onRun: (command: CommandInfo) => void
  onClose: () => void
}) {
  useEscape(onClose)
  const items = useMemo(
    () =>
      [...COMMANDS, ...extra].map((command): SelectItem<CommandInfo> => ({
        key: command.name,
        title: `/${command.name}`,
        description: command.description,
        group: command.category,
        tag: command.keys,
        search: (command.aliases ?? []).join(" "),
        value: command
      })),
    [extra]
  )
  return (
    <Dialog
      title="Comandos"
      width={84}
      keys={[
        ["enter", "usar"],
        ["@", "archivos y agentes"],
        ["!", "terminal"]
      ]}
    >
      <Select
        items={items}
        height={16}
        placeholder="¿Qué quieres hacer?"
        onSelect={(chosen) => onRun(chosen.value)}
      />
    </Dialog>
  )
}

/** Las conversaciones (de esta carpeta, o tuyas en el servidor), con búsqueda. */
export function SessionsDialog({
  load,
  current,
  onOpen,
  onNew,
  onClose
}: {
  load: () => Promise<ThreadInfo[]>
  current: string
  onOpen: (threadId: string) => void
  onNew: () => void
  onClose: () => void
}) {
  const theme = useTheme()
  useEscape(onClose)
  const [threads, setThreads] = useState<ThreadInfo[] | null>(null)
  useEffect(() => {
    void load()
      .then(setThreads)
      .catch(() => setThreads([]))
  }, [])
  const items = useMemo(
    () =>
      (threads ?? []).map((thread): SelectItem<string> => ({
        key: thread.id,
        title: thread.title,
        description: thread.id === current ? "· esta" : undefined,
        tag: when(thread.updatedAt),
        value: thread.id
      })),
    [threads, current]
  )
  return (
    <Dialog
      title="Conversaciones"
      width={84}
      keys={[
        ["enter", "abrir"],
        ["ctrl+n", "nueva"]
      ]}
    >
      {threads === null ? (
        <Text color={theme.muted}>Buscando…</Text>
      ) : (
        <Select
          items={items}
          height={14}
          placeholder="Busca por título"
          empty="Todavía no hay conversaciones aquí."
          onSelect={(chosen) => onOpen(chosen.value)}
          actions={[{ ctrl: "n", label: "nueva", run: onNew }]}
        />
      )}
    </Dialog>
  )
}

/** «hace 5 min», «ayer», «12 oct». */
function when(iso: string): string {
  const date = new Date(iso)
  const minutes = Math.round((Date.now() - date.getTime()) / 60_000)
  if (minutes < 1) return "ahora"
  if (minutes < 60) return `hace ${minutes} min`
  const hours = Math.round(minutes / 60)
  if (hours < 24) return `hace ${hours} h`
  if (hours < 48) return "ayer"
  return new Intl.DateTimeFormat("es-CO", {
    day: "numeric",
    month: "short"
  }).format(date)
}

/** Los agentes: Enter deja «@nombre » en el composer para escribir el encargo. */
export function AgentsDialog({
  agents,
  onPick,
  onClose
}: {
  agents: AgentInfo[]
  onPick: (name: string) => void
  onClose: () => void
}) {
  const theme = useTheme()
  useEscape(onClose)
  return (
    <Dialog
      title="Agentes"
      keys={[["enter", "encargarle algo"]]}
    >
      <Text color={theme.muted}>
        Escribe @nombre y el encargo: el agente principal se lo pasa y te cuenta
        el informe. Los tuyos viven en .mayo/agents/.
      </Text>
      <Box marginTop={1}>
        <Select
          items={agents.map((agent) => ({
            key: agent.name,
            title: `@${agent.name}`,
            description: agent.description,
            group: agent.builtIn ? "De May-O" : "Tuyos",
            value: agent.name
          }))}
          height={12}
          onSelect={(chosen) => onPick(chosen.value)}
        />
      </Box>
    </Dialog>
  )
}

/** Las skills (y los comandos propios): Enter deja «/nombre » en el composer. */
export function SkillsDialog({
  extra,
  onPick,
  onClose
}: {
  extra: CommandInfo[]
  onPick: (name: string) => void
  onClose: () => void
}) {
  const theme = useTheme()
  useEscape(onClose)
  return (
    <Dialog
      title="Skills y tus comandos"
      width={84}
      keys={[["enter", "usar"]]}
    >
      <Text color={theme.muted}>
        mayo las carga solo cuando hacen falta; con /nombre le pides una. Más en
        el Skills Hub: mayo skills browse.
      </Text>
      <Box marginTop={1}>
        <Select
          items={extra.map((command) => ({
            key: command.name,
            title: `/${command.name}`,
            description: command.description,
            group: command.category,
            value: command.name
          }))}
          height={14}
          empty="No hay skills ni comandos propios."
          onSelect={(chosen) => onPick(chosen.value)}
        />
      </Box>
    </Dialog>
  )
}

/** Un texto largo con scroll (↑/↓, PgUp/PgDn). */
export function TextDialog({
  title,
  text,
  onClose
}: {
  title: string
  text: string
  onClose: () => void
}) {
  const theme = useTheme()
  const { rows } = useWindowSize()
  const height = Math.max(6, (rows || 30) - 12)
  const lines = text.split("\n")
  const [top, setTop] = useState(0)
  const max = Math.max(0, lines.length - height)
  useInput((_input, key) => {
    if (key.escape || key.return) return onClose()
    if (key.upArrow) setTop((at) => Math.max(0, at - 1))
    if (key.downArrow) setTop((at) => Math.min(max, at + 1))
    if (key.pageUp) setTop((at) => Math.max(0, at - height))
    if (key.pageDown) setTop((at) => Math.min(max, at + height))
  })
  return (
    <Dialog
      title={title}
      width={90}
      keys={lines.length > height ? [["↑/↓", "mover"]] : []}
    >
      <Text color={theme.fg}>{lines.slice(top, top + height).join("\n")}</Text>
      {lines.length > height && (
        <Text color={theme.faint}>
          {top + 1}–{Math.min(lines.length, top + height)} de {lines.length}
        </Text>
      )}
    </Dialog>
  )
}
