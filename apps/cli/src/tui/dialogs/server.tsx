import { Box, Text, useInput } from "ink"
import { useEffect, useState } from "react"
import type { AdminClient, ServerStatus } from "../../admin"
import type { Check } from "../../doctor"
import type { LogLevel, LogLine, LogPart } from "../../logs"
import { useTheme } from "../theme"
import { Dialog } from "../ui/dialog"
import { TextField, useField } from "../ui/field"
import { Select, type SelectItem } from "../ui/select"
import { Spinner } from "../ui/toast"

/*
 * /server: tu `mayo serve` (el de este equipo o el que estás usando, si eres
 * la dueña). Pestañas con ←/→: estado, personas (agregar, rotar el token,
 * quitar; el token se ve una sola vez), canales, registros y revisión. Lo de
 * arrancar, respaldar o arreglar llega por `actions` (solo en este equipo).
 */

const TABS = ["Estado", "Personas", "Canales", "Registros", "Revisión"] as const
type Tab = (typeof TABS)[number]

export interface ServerActions {
  /** Arranca `mayo supervise serve` en segundo plano. */
  start?: () => void
  backup?: () => string
  fix?: () => string[]
}

export function ServerDialog({
  admin,
  actions = {},
  notify,
  onClose
}: {
  admin: AdminClient
  actions?: ServerActions
  notify: (text: string, tone?: "error" | "success" | "info") => void
  onClose: () => void
}) {
  const theme = useTheme()
  const [tab, setTab] = useState<Tab>("Estado")
  const [status, setStatus] = useState<ServerStatus | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [reload, setReload] = useState(0)
  /** Un paso dentro de Personas: el formulario, la confirmación o el token nuevo. */
  const [person, setPerson] = useState<
    | { kind: "list" }
    | { kind: "add"; admin: boolean }
    | { kind: "actions"; name: string }
    | { kind: "confirm"; name: string; what: "remove" | "token" }
    | { kind: "token"; name: string; token: string }
  >({ kind: "list" })
  const field = useField()

  useEffect(() => {
    let alive = true
    setError(null)
    admin
      .status()
      .then((found) => alive && setStatus(found))
      .catch((reason: Error) => alive && setError(reason.message))
    return () => {
      alive = false
    }
  }, [reload])

  // Las pestañas con ←/→ (no mientras se escribe un nombre).
  const typing = tab === "Personas" && person.kind === "add"
  useInput((input, key) => {
    if (key.escape) {
      if (tab === "Personas" && person.kind !== "list")
        return setPerson({ kind: "list" })
      return onClose()
    }
    if (typing) return
    const at = TABS.indexOf(tab)
    if (key.rightArrow) return setTab(TABS[(at + 1) % TABS.length]!)
    if (key.leftArrow)
      return setTab(TABS[(at - 1 + TABS.length) % TABS.length]!)
  })

  const tabs = (
    <Box marginBottom={1}>
      {TABS.map((name, index) => (
        <Text key={name}>
          {index > 0 ? <Text color={theme.faint}>{"  "}</Text> : null}
          <Text
            color={name === tab ? theme.fg : theme.muted}
            bold={name === tab}
            underline={name === tab}
          >
            {name}
          </Text>
        </Text>
      ))}
    </Box>
  )

  const keys: [string, string][] = [
    ["←/→", "pestañas"],
    ...(tab === "Estado" && admin.kind === "local"
      ? ([
          ["a", "arrancar"],
          ["r", "respaldar"]
        ] as [string, string][])
      : []),
    ...(tab === "Revisión" && actions.fix
      ? ([["f", "arreglar lo seguro"]] as [string, string][])
      : [])
  ]

  return (
    <Dialog
      title={`Servidor · ${admin.label}`}
      width={90}
      keys={keys}
    >
      {tabs}
      {error ? (
        <Text color={theme.alarm}>{error}</Text>
      ) : !status ? (
        <Text color={theme.muted}>
          <Spinner color={theme.muted} /> Preguntando al servidor…
        </Text>
      ) : tab === "Estado" ? (
        <StatusTab
          status={status}
          admin={admin}
          actions={actions}
          notify={notify}
          onChanged={() => setReload((n) => n + 1)}
        />
      ) : tab === "Personas" ? (
        <PeopleTab
          status={status}
          step={person}
          setStep={setPerson}
          field={field}
          admin={admin}
          notify={notify}
          onChanged={() => setReload((n) => n + 1)}
        />
      ) : tab === "Canales" ? (
        <ChannelsTab status={status} />
      ) : tab === "Registros" ? (
        <LogsTab admin={admin} />
      ) : (
        <DoctorTab
          admin={admin}
          fix={actions.fix}
        />
      )}
    </Dialog>
  )
}

function uptime(seconds?: number) {
  if (seconds === undefined) return null
  if (seconds < 3600) return `${Math.round(seconds / 60)} min`
  if (seconds < 86_400) return `${Math.round(seconds / 3600)} h`
  return `${Math.round(seconds / 86_400)} días`
}

function StatusTab({
  status,
  admin,
  actions,
  notify,
  onChanged
}: {
  status: ServerStatus
  admin: AdminClient
  actions: ServerActions
  notify: (text: string, tone?: "error" | "success" | "info") => void
  onChanged: () => void
}) {
  const theme = useTheme()
  useInput((input) => {
    if (admin.kind !== "local") return
    if (input === "a" && actions.start) {
      if (status.reachable) return notify("Ya está corriendo.")
      actions.start()
      notify("Arrancando mayo serve en segundo plano…")
      setTimeout(onChanged, 2500)
    }
    if (input === "r" && actions.backup) {
      try {
        notify(`Respaldo en ${actions.backup()}`, "success")
      } catch (reason) {
        notify((reason as Error).message, "error")
      }
    }
  })
  const ready = status.channels.filter((channel) => channel.ready)
  return (
    <Box flexDirection="column">
      <Text>
        <Text color={status.reachable ? theme.success : theme.faint}>
          {status.reachable ? "● En marcha" : "○ Detenido"}
        </Text>
        <Text color={theme.muted}>
          {"  "}
          {status.url}
          {status.version ? ` · ${status.version}` : ""}
          {uptime(status.uptime)
            ? ` · arriba hace ${uptime(status.uptime)}`
            : ""}
        </Text>
      </Text>
      <Box
        marginTop={1}
        flexDirection="column"
      >
        <Text color={theme.fg}>
          {status.people.length} persona{status.people.length === 1 ? "" : "s"}
          <Text color={theme.muted}>
            {" "}
            ({status.people.filter((item) => item.role === "admin").length}{" "}
            dueña
            {status.people.filter((item) => item.role === "admin").length === 1
              ? ""
              : "s"}
            )
          </Text>
        </Text>
        <Text color={theme.fg}>
          {ready.length} de {status.channels.length} canales listos
          {ready.length ? (
            <Text color={theme.muted}>
              {" "}
              ({ready.map((item) => item.label).join(", ")})
            </Text>
          ) : null}
        </Text>
      </Box>
      {!status.reachable && admin.kind === "local" && (
        <Box
          marginTop={1}
          flexDirection="column"
        >
          <Text color={theme.muted}>
            {status.people.length === 0
              ? "Sin personas no arranca: agrega a la dueña en Personas."
              : "a lo arranca ahora (y vuelve si se cae). Para que arranque con el equipo:"}
          </Text>
          {status.people.length > 0 && (
            <Text color={theme.fg}> mayo service install serve</Text>
          )}
        </Box>
      )}
    </Box>
  )
}

type PersonStep =
  | { kind: "list" }
  | { kind: "add"; admin: boolean }
  | { kind: "actions"; name: string }
  | { kind: "confirm"; name: string; what: "remove" | "token" }
  | { kind: "token"; name: string; token: string }

function PeopleTab({
  status,
  step,
  setStep,
  field,
  admin,
  notify,
  onChanged
}: {
  status: ServerStatus
  step: PersonStep
  setStep: (step: PersonStep) => void
  field: ReturnType<typeof useField>
  admin: AdminClient
  notify: (text: string, tone?: "error" | "success" | "info") => void
  onChanged: () => void
}) {
  const theme = useTheme()
  const [busy, setBusy] = useState(false)

  useInput(
    (_input, key) => {
      if (step.kind === "add" && key.tab)
        setStep({ kind: "add", admin: !step.admin })
    },
    { isActive: step.kind === "add" }
  )

  const run = async (work: () => Promise<void>) => {
    setBusy(true)
    try {
      await work()
    } catch (reason) {
      notify((reason as Error).message, "error")
      setStep({ kind: "list" })
    } finally {
      setBusy(false)
      onChanged()
    }
  }

  if (busy)
    return (
      <Text color={theme.muted}>
        <Spinner color={theme.muted} /> Un momento…
      </Text>
    )

  if (step.kind === "token") {
    return (
      <Box flexDirection="column">
        <Text color={theme.fg}>
          El token de <Text bold>{step.name}</Text>. Cópialo ahora: no se vuelve
          a mostrar.
        </Text>
        <Box
          marginY={1}
          paddingX={1}
          backgroundColor={theme.selected}
        >
          <Text color={theme.fg}>{step.token}</Text>
        </Box>
        <Text color={theme.muted}>
          Para entrar desde otra terminal: mayo connect {status.url} (y pega el
          token). Esc vuelve.
        </Text>
      </Box>
    )
  }

  if (step.kind === "add") {
    return (
      <Box flexDirection="column">
        <Text color={theme.muted}>
          Nombre (letras, números, punto o guion) ·{" "}
          <Text color={step.admin ? theme.warning : theme.fg}>
            {step.admin
              ? "dueña: sin jaula, con terminal"
              : "invitada: su carpeta y sus claves"}
          </Text>{" "}
          · tab cambia
        </Text>
        <Box marginTop={1}>
          <Text color={theme.faint}>{"› "}</Text>
          <TextField
            value={field.buffer}
            onChange={field.setBuffer}
            placeholder="ana"
            onSubmit={(name) =>
              name &&
              run(async () => {
                const created = await admin.addUser(name, step.admin)
                field.setBuffer({ text: "", cursor: 0 })
                setStep({
                  kind: "token",
                  name: created.name,
                  token: created.token
                })
              })
            }
          />
        </Box>
      </Box>
    )
  }

  if (step.kind === "confirm") {
    return (
      <Box flexDirection="column">
        <Text color={theme.warning}>
          {step.what === "remove"
            ? `¿Quitar a ${step.name}? Ya no podrá entrar (sus archivos quedan en el servidor).`
            : `¿Token nuevo para ${step.name}? El de ahora deja de servir en todos sus equipos.`}
        </Text>
        <Box marginTop={1}>
          <Select
            searchable={false}
            items={[
              { key: "no", title: "No", value: false },
              {
                key: "yes",
                title: step.what === "remove" ? "Sí, quitar" : "Sí, cambiar",
                value: true
              }
            ]}
            onSelect={(chosen) => {
              if (!chosen.value)
                return setStep({ kind: "actions", name: step.name })
              void run(async () => {
                if (step.what === "remove") {
                  await admin.removeUser(step.name)
                  notify(`Quitaste a ${step.name}.`, "success")
                  setStep({ kind: "list" })
                } else {
                  const token = await admin.rotateToken(step.name)
                  setStep({ kind: "token", name: step.name, token })
                }
              })
            }}
          />
        </Box>
      </Box>
    )
  }

  if (step.kind === "actions") {
    return (
      <Box flexDirection="column">
        <Text color={theme.fg}>{step.name}</Text>
        <Box marginTop={1}>
          <Select
            searchable={false}
            items={[
              {
                key: "token",
                title: "Darle un token nuevo",
                value: "token" as const
              },
              {
                key: "remove",
                title: "Quitarla del servidor",
                value: "remove" as const
              }
            ]}
            onSelect={(chosen) =>
              setStep({ kind: "confirm", name: step.name, what: chosen.value })
            }
          />
        </Box>
      </Box>
    )
  }

  const items: SelectItem<string | null>[] = [
    {
      key: "+",
      title: "Agregar una persona",
      description:
        status.people.length === 0 ? "la primera es la dueña" : undefined,
      value: null
    },
    ...status.people.map((item) => ({
      key: item.name,
      title: item.name,
      tag: `${item.role === "admin" ? "dueña" : "invitada"} · desde ${item.createdAt.slice(0, 10)}`,
      tagTone:
        item.role === "admin" ? ("warning" as const) : ("muted" as const),
      value: item.name
    }))
  ]
  return (
    <Select
      items={items}
      height={10}
      searchable={status.people.length > 8}
      onSelect={(chosen) =>
        chosen.value
          ? setStep({ kind: "actions", name: chosen.value })
          : setStep({ kind: "add", admin: status.people.length === 0 })
      }
    />
  )
}

function ChannelsTab({ status }: { status: ServerStatus }) {
  const theme = useTheme()
  return (
    <Box flexDirection="column">
      {status.channels.map((channel) => (
        <Text
          key={channel.id}
          wrap="truncate-end"
        >
          <Text color={channel.ready ? theme.success : theme.faint}>
            {channel.ready ? "● " : "○ "}
          </Text>
          <Text color={theme.fg}>{channel.label.padEnd(10)}</Text>
          <Text color={theme.muted}>
            {channel.ready
              ? "listo"
              : channel.started
                ? `falta ${channel.missing.join(", ")}`
                : "sin configurar"}
          </Text>
        </Text>
      ))}
      <Box marginTop={1}>
        <Text color={theme.muted}>
          Se configuran en el servidor: mayo gateway status · echo TOKEN | mayo
          gateway &lt;canal&gt; token. Arrancan con mayo gateway (o mayo service
          install gateway).
        </Text>
      </Box>
    </Box>
  )
}

function LogsTab({ admin }: { admin: AdminClient }) {
  const theme = useTheme()
  const [part, setPart] = useState<LogPart>("serve")
  const [level, setLevel] = useState<LogLevel>("info")
  const [lines, setLines] = useState<LogLine[] | null>(null)

  useEffect(() => {
    let alive = true
    const load = () =>
      admin
        .logs(part, level)
        .then((found) => alive && setLines(found))
        .catch(() => alive && setLines([]))
    void load()
    // Sigue lo nuevo mientras está abierto.
    const timer = setInterval(load, 3000)
    return () => {
      alive = false
      clearInterval(timer)
    }
  }, [part, level])

  useInput((input) => {
    if (input === "s") setPart("serve")
    if (input === "g") setPart("gateway")
    if (input === "e")
      setLevel((current) =>
        current === "info" ? "warn" : current === "warn" ? "error" : "info"
      )
  })

  const color = (item: LogLine) =>
    item.level === "error"
      ? theme.alarm
      : item.level === "warn"
        ? theme.warning
        : theme.muted
  return (
    <Box flexDirection="column">
      <Text color={theme.muted}>
        <Text color={part === "serve" ? theme.fg : theme.muted}>s serve</Text> ·{" "}
        <Text color={part === "gateway" ? theme.fg : theme.muted}>
          g gateway
        </Text>{" "}
        · e nivel: <Text color={theme.fg}>{level}</Text>
      </Text>
      <Box
        marginTop={1}
        flexDirection="column"
      >
        {lines === null ? (
          <Text color={theme.muted}>Leyendo…</Text>
        ) : lines.length === 0 ? (
          <Text color={theme.muted}>Sin registros con ese nivel.</Text>
        ) : (
          lines.slice(-14).map((item, index) => (
            <Text
              key={`${item.at}-${index}`}
              wrap="truncate-end"
            >
              <Text color={theme.faint}>
                {item.at.slice(5, 19).replace("T", " ")}{" "}
              </Text>
              <Text color={color(item)}>{item.text}</Text>
            </Text>
          ))
        )}
      </Box>
    </Box>
  )
}

function DoctorTab({
  admin,
  fix
}: {
  admin: AdminClient
  fix?: () => string[]
}) {
  const theme = useTheme()
  const [checks, setChecks] = useState<Check[] | null>(null)
  const [fixed, setFixed] = useState<string[] | null>(null)
  const [reload, setReload] = useState(0)
  useEffect(() => {
    setChecks(null)
    void admin
      .doctor()
      .then(setChecks)
      .catch((reason: Error) =>
        setChecks([
          { name: "Servidor", status: "fail", detail: reason.message }
        ])
      )
  }, [reload])
  useInput((input) => {
    if (input === "f" && fix) {
      setFixed(fix())
      setReload((n) => n + 1)
    }
  })
  const mark = { ok: "✓", warn: "!", fail: "✗" }
  const tone = (status: Check["status"]) =>
    status === "ok"
      ? theme.success
      : status === "warn"
        ? theme.warning
        : theme.alarm
  return (
    <Box flexDirection="column">
      {fixed && (
        <Box
          marginBottom={1}
          flexDirection="column"
        >
          {fixed.map((line, index) => (
            <Text
              key={index}
              color={theme.fg}
            >
              {line}
            </Text>
          ))}
        </Box>
      )}
      {!checks ? (
        <Text color={theme.muted}>
          <Spinner color={theme.muted} /> Revisando…
        </Text>
      ) : (
        checks.map((check) => (
          <Text
            key={check.name}
            wrap="truncate-end"
          >
            <Text color={tone(check.status)}>{mark[check.status]} </Text>
            <Text color={theme.fg}>{check.name.padEnd(16)}</Text>
            <Text color={theme.muted}>{check.detail}</Text>
          </Text>
        ))
      )}
    </Box>
  )
}
