import { Box, Text, useInput } from "ink"
import { useEffect, useState } from "react"
import { readConfig } from "../../config"
import {
  type Connection,
  type ConnectionState,
  accountState,
  connectKey,
  connectLocal,
  disconnect,
  listConnections
} from "../../connections"
import { localBaseUrl } from "../../models"
import type { Provider } from "../../providers"
import { ENV_KEYS } from "../../secrets"
import { useTheme } from "../theme"
import { Dialog } from "../ui/dialog"
import { TextField, useField } from "../ui/field"
import { Select, type SelectItem } from "../ui/select"
import { Spinner } from "../ui/toast"

/*
 * /providers: con qué está conectado `mayo`. Arriba tu cuenta de May-O (por
 * el navegador), después cada proveedor de la nube (tu clave, en el llavero)
 * y los servidores de tu equipo (Ollama, LM Studio…). Elige uno para
 * conectarlo, probarlo o quitarlo.
 */

type Target = { kind: "account" } | { kind: "provider"; provider: Provider }

type View =
  | { kind: "list" }
  | { kind: "actions"; target: Target; state: ConnectionState }
  | { kind: "key"; provider: Provider }
  | { kind: "url"; provider: Provider }
  | { kind: "working"; text: string }

export function ProvidersDialog({
  onLogin,
  onConnected,
  onClose,
  notify
}: {
  onLogin: () => void
  /** Se conectó algo: ver sus modelos. */
  onConnected: (message: string) => void
  onClose: () => void
  notify: (text: string, tone?: "error" | "success" | "info") => void
}) {
  const theme = useTheme()
  const [connections, setConnections] = useState<Connection[] | null>(null)
  const [account, setAccount] = useState<ConnectionState | null>(null)
  const [view, setView] = useState<View>({ kind: "list" })
  const [error, setError] = useState<string | null>(null)
  const [reload, setReload] = useState(0)
  const field = useField()

  useEffect(() => {
    let alive = true
    void Promise.all([listConnections(), accountState()]).then(
      ([found, state]) => {
        if (!alive) return
        setConnections(found)
        setAccount(state)
      }
    )
    return () => {
      alive = false
    }
  }, [reload])

  useInput((_input, key) => {
    if (!key.escape) return
    if (view.kind === "list") return onClose()
    setError(null)
    setView({ kind: "list" })
  })

  const describe = (state: ConnectionState): Partial<SelectItem<Target>> =>
    state.kind === "connected"
      ? { mark: "●", markTone: "success", tag: state.detail, tagTone: "muted" }
      : state.kind === "offline"
        ? {
            mark: "○",
            markTone: "muted",
            tag: "no responde",
            tagTone: "muted"
          }
        : { mark: "○", markTone: "muted", tag: "conectar", tagTone: "muted" }

  const choose = (target: Target, state: ConnectionState) => {
    setError(null)
    if (target.kind === "account") {
      if (state.kind === "missing" || state.kind === "offline") return onLogin()
      return setView({ kind: "actions", target, state })
    }
    if (target.provider.kind === "local" && state.kind !== "connected") {
      const url = localBaseUrl(target.provider.id, readConfig())
      field.setBuffer({ text: url, cursor: url.length })
      return setView({ kind: "url", provider: target.provider })
    }
    if (state.kind === "connected" || target.provider.kind === "local") {
      return setView({ kind: "actions", target, state })
    }
    field.setBuffer({ text: "", cursor: 0 })
    setView({ kind: "key", provider: target.provider })
  }

  const saveKey = async (provider: Provider, key: string) => {
    setView({
      kind: "working",
      text: `Probando la clave con ${provider.name}…`
    })
    const result = await connectKey(provider.id, key)
    if ("error" in result) {
      setError(result.error)
      return setView({ kind: "key", provider })
    }
    setReload((n) => n + 1)
    onConnected(`${provider.name} conectado: ${result.models} modelos.`)
  }

  const saveUrl = async (provider: Provider, url: string) => {
    setView({ kind: "working", text: `Buscando ${provider.name}…` })
    const result = await connectLocal(provider.id, url)
    if ("error" in result) {
      setError(result.error)
      return setView({ kind: "url", provider })
    }
    setReload((n) => n + 1)
    onConnected(
      `${provider.name}: ${result.models.length} modelos en tu equipo.`
    )
  }

  if (view.kind === "key") {
    return (
      <Dialog
        title={`Tu clave de ${view.provider.name}`}
        keys={[
          ["enter", "guardar y probar"],
          ["esc", "volver"]
        ]}
      >
        {view.provider.keyUrl ? (
          <Text color={theme.muted}>
            Créala en{" "}
            <Text
              color={theme.fg}
              underline
            >
              {view.provider.keyUrl}
            </Text>
          </Text>
        ) : null}
        <Text color={theme.muted}>
          Se guarda en el llavero del sistema, nunca en un archivo. También
          sirve la variable {ENV_KEYS[view.provider.id]}.
        </Text>
        <Box marginTop={1}>
          <Text color={theme.faint}>{"› "}</Text>
          <TextField
            value={field.buffer}
            onChange={field.setBuffer}
            mask
            placeholder="Pega la clave"
            onSubmit={(value) => value && saveKey(view.provider, value)}
          />
        </Box>
        {error && <Text color={theme.alarm}>{error}</Text>}
      </Dialog>
    )
  }

  if (view.kind === "url") {
    return (
      <Dialog
        title={`¿Dónde está ${view.provider.name}?`}
        keys={[
          ["enter", "buscar"],
          ["esc", "volver"]
        ]}
      >
        <Text color={theme.muted}>
          La dirección de su API compatible con OpenAI. Enter deja la de
          siempre.
        </Text>
        <Box marginTop={1}>
          <Text color={theme.faint}>{"› "}</Text>
          <TextField
            value={field.buffer}
            onChange={field.setBuffer}
            onSubmit={(value) => saveUrl(view.provider, value)}
          />
        </Box>
        {error && <Text color={theme.alarm}>{error}</Text>}
      </Dialog>
    )
  }

  if (view.kind === "working") {
    return (
      <Dialog title="Proveedores">
        <Text color={theme.muted}>
          <Spinner color={theme.muted} /> {view.text}
        </Text>
      </Dialog>
    )
  }

  if (view.kind === "actions") {
    const { target, state } = view
    const name =
      target.kind === "account" ? "Tu cuenta de May-O" : target.provider.name
    const local = target.kind === "provider" && target.provider.kind === "local"
    const fromEnv =
      state.kind === "connected" && state.detail.startsWith("variable")
    const options: SelectItem<string>[] = [
      ...(local
        ? [
            {
              key: "url",
              title: "Cambiar la dirección",
              description: localBaseUrl(target.provider.id),
              value: "url"
            }
          ]
        : target.kind === "provider"
          ? [{ key: "key", title: "Cambiar la clave", value: "key" }]
          : []),
      ...(state.kind === "connected"
        ? [{ key: "models", title: "Ver sus modelos", value: "models" }]
        : []),
      ...(!fromEnv && (state.kind === "connected" || local)
        ? [
            {
              key: "remove",
              title:
                target.kind === "account"
                  ? "Salir de la cuenta"
                  : local
                    ? "Volver a la dirección de siempre"
                    : "Quitar la clave",
              value: "remove"
            }
          ]
        : [])
    ]
    return (
      <Dialog
        title={name}
        keys={[
          ["enter", "elegir"],
          ["esc", "volver"]
        ]}
      >
        <Text color={theme.muted}>
          {state.kind === "connected"
            ? `Conectado · ${state.detail}`
            : state.kind === "offline"
              ? `No responde en ${state.detail}`
              : "Sin conectar"}
        </Text>
        {fromEnv && (
          <Text color={theme.faint}>
            La clave viene de una variable de entorno: se cambia donde la
            definiste.
          </Text>
        )}
        <Box marginTop={1}>
          <Select
            searchable={false}
            items={options}
            onSelect={async (chosen) => {
              if (chosen.value === "key" && target.kind === "provider") {
                field.setBuffer({ text: "", cursor: 0 })
                return setView({ kind: "key", provider: target.provider })
              }
              if (chosen.value === "url" && target.kind === "provider") {
                const url = localBaseUrl(target.provider.id, readConfig())
                field.setBuffer({ text: url, cursor: url.length })
                return setView({ kind: "url", provider: target.provider })
              }
              if (chosen.value === "models") return onConnected("")
              await disconnect(
                target.kind === "account" ? "account" : target.provider.id
              )
              notify(
                target.kind === "account"
                  ? "Saliste de tu cuenta."
                  : `Listo: ${name} sin conectar.`,
                "info"
              )
              setReload((n) => n + 1)
              setView({ kind: "list" })
            }}
          />
        </Box>
      </Dialog>
    )
  }

  if (!connections || !account) {
    return (
      <Dialog title="Proveedores">
        <Text color={theme.muted}>
          <Spinner color={theme.muted} /> Revisando tus conexiones…
        </Text>
      </Dialog>
    )
  }

  const items: SelectItem<Target>[] = [
    {
      key: "account",
      title: "May-O",
      description: "tu cuenta: modelos gratis y tus claves de la web",
      group: "Tu cuenta",
      value: { kind: "account" },
      ...describe(account)
    },
    ...connections.map((connection): SelectItem<Target> => ({
      key: connection.provider.id,
      title: connection.provider.name,
      group:
        connection.provider.kind === "local" ? "En tu equipo" : "Con tu clave",
      value: { kind: "provider", provider: connection.provider },
      ...describe(connection.state)
    }))
  ]
  const states = new Map(
    connections.map((connection) => [connection.provider.id, connection.state])
  )

  return (
    <Dialog
      title="Proveedores"
      width={80}
      keys={[
        ["enter", "conectar o ver"],
        ["esc", "cerrar"]
      ]}
    >
      <Select
        items={items}
        height={16}
        placeholder="Busca un proveedor"
        onSelect={(chosen) =>
          choose(
            chosen.value,
            chosen.value.kind === "account"
              ? account
              : (states.get(chosen.value.provider.id) ?? { kind: "missing" })
          )
        }
      />
    </Dialog>
  )
}
