"use client"

import { type ReactNode, useState } from "react"
import Link from "next/link"
import { EyeIcon, EyeOffIcon, ServerIcon } from "lucide-react"
import { StatusPill } from "@/components/status-pill"
import { SITE } from "@/config/site"
import { TelegramConnect } from "../components/telegram-connect"
import {
  type RemoteInstanceState,
  useRemoteInstance
} from "../hooks/use-remote-instance"
import type { RemoteSummary } from "../hooks/use-remote-instance"
import { setRemoteModel } from "../libs/remote-api"
import { blockedByBrowser } from "../libs/remote-instance"

const BUTTON =
  "h-9 rounded-lg px-3 text-sm font-medium transition-colors disabled:opacity-50"
const INPUT =
  "h-10 rounded-lg bg-sidebar px-3 text-sm outline-none placeholder:text-muted-foreground"

/**
 * Configuración → Tu servidor: tu propio servidor de May-O (`mayo serve` en
 * un VPS o en otro equipo). Se agrega con su dirección y tu token, se prueba,
 * se elige el modelo de allá y se une Telegram con un QR. La web habla directo
 * con él desde el navegador.
 */
export function RemoteSettings() {
  const remote = useRemoteInstance()
  const [editing, setEditing] = useState(false)
  if (remote.saved === undefined) {
    return <p className="text-sm text-muted-foreground">Cargando…</p>
  }

  const showForm = !remote.saved || editing
  const connected = remote.status?.ok ? remote.status : null

  return (
    <>
      <Section
        title="Tu servidor"
        description="May-O en tu propio servidor (mayo serve): su agente trabaja allá, con sus archivos y sus claves. El token queda guardado, sin cifrar, solo en este navegador: no lo uses en un equipo compartido."
      >
        {showForm ? (
          <InstanceForm
            saved={remote.saved}
            onSave={async (input) => {
              const result = await remote.save(input)
              if (!result.error) setEditing(false)
              return result
            }}
            onCancel={remote.saved ? () => setEditing(false) : undefined}
          />
        ) : (
          remote.saved && (
            <InstanceCard
              saved={remote.saved}
              remote={remote}
              onEdit={() => setEditing(true)}
            />
          )
        )}
      </Section>

      {remote.saved &&
        blockedByBrowser(remote.saved.url, window.location.protocol) && (
          <p
            role="alert"
            className="rounded-xl bg-warning/10 px-4 py-3 text-xs font-medium text-warning"
          >
            Esta web usa HTTPS y el navegador no deja llamar a un servidor http
            que no sea este equipo. Ponle HTTPS a tu servidor (Caddy, Tailscale
            Funnel, Cloudflare Tunnel).
          </p>
        )}

      {connected && (
        <>
          <Section
            title="Modelo en tu servidor"
            description="El agente de allá usa sus propias claves o modelos locales. Escríbelo como proveedor:modelo."
          >
            <ModelForm
              current={connected.me.settings.model ?? ""}
              onSaved={remote.test}
            />
          </Section>
          <Section
            title="Telegram"
            description="Habla con tu agente desde Telegram: escanea el QR con el teléfono (o abre el enlace) y el bot de tu servidor te reconoce."
          >
            <TelegramConnect />
          </Section>
        </>
      )}
    </>
  )
}

function Section({
  title,
  description,
  children
}: {
  title: string
  description: string
  children: ReactNode
}) {
  return (
    <section className="flex flex-col gap-3">
      <div className="px-1">
        <h3 className="text-sm font-semibold">{title}</h3>
        <p className="mt-0.5 text-xs leading-relaxed text-pretty text-muted-foreground">
          {description}
        </p>
      </div>
      {children}
    </section>
  )
}

interface InstanceCardProps {
  saved: RemoteSummary
  remote: RemoteInstanceState
  onEdit: () => void
}

/** La instancia guardada: cómo está, probar, abrir sus conversaciones, editar o quitar. */
function InstanceCard({ saved, remote, onEdit }: InstanceCardProps) {
  const { status, testing } = remote

  return (
    <div className="flex flex-col gap-3 rounded-2xl bg-sidebar p-4">
      <div className="flex items-center gap-3">
        <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-background">
          <ServerIcon className="size-4" />
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="text-sm font-medium">{saved.name}</span>
          <span className="truncate text-xs text-muted-foreground">
            {saved.url} · token …{saved.tokenHint}
          </span>
        </span>
        <StatusPill
          tone={
            testing || !status ? "neutral" : status.ok ? "success" : "danger"
          }
        >
          {testing || !status
            ? "Probando…"
            : status.ok
              ? `Conectado · v${status.version}`
              : "Sin conexión"}
        </StatusPill>
      </div>

      {status && !testing && (
        <p
          role={status.ok ? "status" : "alert"}
          className={`text-xs font-medium ${status.ok ? "text-muted-foreground" : "text-destructive"}`}
        >
          {status.ok
            ? `Entraste como ${status.me.name}${status.me.role === "admin" ? " (dueña del servidor)" : ""}.`
            : status.error}
        </p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => remote.remove()}
          className={`${BUTTON} text-destructive hover:bg-destructive/10`}
        >
          Quitar de este navegador
        </button>
        <div className="flex flex-wrap items-center gap-1">
          <button
            type="button"
            onClick={onEdit}
            className={`${BUTTON} hover:bg-muted`}
          >
            Editar
          </button>
          <button
            type="button"
            onClick={() => void remote.test()}
            disabled={testing}
            className={`${BUTTON} hover:bg-muted`}
          >
            Probar conexión
          </button>
          {status?.ok && (
            <Link
              href={SITE.routes.remote}
              className={`${BUTTON} inline-flex items-center bg-foreground text-background hover:opacity-90`}
            >
              Hablar con tu agente
            </Link>
          )}
        </div>
      </div>
    </div>
  )
}

interface InstanceFormProps {
  saved: RemoteSummary | null
  onSave: (input: {
    url: string
    token: string
    name: string
  }) => Promise<{ error?: string }>
  onCancel?: () => void
}

/** Agregar (o editar) tu servidor: dirección, token y un nombre opcional. */
function InstanceForm({ saved, onSave, onCancel }: InstanceFormProps) {
  const [url, setUrl] = useState(saved?.url ?? "")
  const [token, setToken] = useState("")
  const [name, setName] = useState(saved?.name ?? "")
  const [visible, setVisible] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")

  async function submit() {
    setBusy(true)
    setError("")
    const result = await onSave({ url, token, name })
    setBusy(false)
    if (result.error) setError(result.error)
  }

  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault()
        void submit()
      }}
    >
      <input
        value={url}
        onChange={(event) => setUrl(event.target.value)}
        aria-label="Dirección del servidor"
        placeholder="https://mayo.tudominio.com"
        spellCheck={false}
        className={INPUT}
      />
      <div className="flex items-center rounded-lg bg-sidebar">
        <input
          value={token}
          onChange={(event) => setToken(event.target.value)}
          type={visible ? "text" : "password"}
          aria-label="Token"
          placeholder={
            saved
              ? "Pega un token nuevo para reemplazarlo"
              : "mayo_… (de mayo users add o mayo users token)"
          }
          autoComplete="off"
          spellCheck={false}
          className="h-10 min-w-0 flex-1 bg-transparent px-3 text-sm outline-none placeholder:text-muted-foreground"
        />
        <button
          type="button"
          onClick={() => setVisible(!visible)}
          aria-label={visible ? "Ocultar token" : "Mostrar token"}
          className="mr-1 grid size-8 place-items-center rounded-md text-muted-foreground hover:text-foreground"
        >
          {visible ? (
            <EyeOffIcon className="size-4" />
          ) : (
            <EyeIcon className="size-4" />
          )}
        </button>
      </div>
      <input
        value={name}
        onChange={(event) => setName(event.target.value)}
        aria-label="Nombre"
        placeholder="Nombre (opcional), p. ej. Mi VPS"
        maxLength={60}
        className={INPUT}
      />
      {error && (
        <p
          role="alert"
          className="text-xs font-medium text-destructive"
        >
          {error}
        </p>
      )}
      <div className="flex items-center justify-end gap-2">
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className={`${BUTTON} hover:bg-muted`}
          >
            Cancelar
          </button>
        )}
        <button
          type="submit"
          disabled={busy}
          className={`${BUTTON} bg-foreground text-background hover:opacity-90`}
        >
          {busy ? "Conectando…" : "Guardar y probar"}
        </button>
      </div>
    </form>
  )
}

/** El modelo del agente en tu servidor (PUT /v1/settings: el servidor lo revisa). */
function ModelForm({
  current,
  onSaved
}: {
  current: string
  onSaved: () => Promise<void>
}) {
  const [model, setModel] = useState(current)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ error: boolean; text: string }>()

  async function submit() {
    setBusy(true)
    const result = await setRemoteModel(model)
    setBusy(false)
    if (result.error) return setMessage({ error: true, text: result.error })
    setMessage({ error: false, text: "Guardado en tu servidor." })
    await onSaved()
  }

  return (
    <form
      className="flex flex-col gap-2"
      onSubmit={(event) => {
        event.preventDefault()
        void submit()
      }}
    >
      <div className="flex gap-2">
        <input
          value={model}
          onChange={(event) => setModel(event.target.value)}
          aria-label="Modelo en tu servidor"
          placeholder="openrouter:openrouter/free"
          spellCheck={false}
          className={`${INPUT} min-w-0 flex-1`}
        />
        <button
          type="submit"
          disabled={busy || !model.trim() || model.trim() === current}
          className={`${BUTTON} bg-foreground text-background hover:opacity-90`}
        >
          Guardar
        </button>
      </div>
      {!current && !message && (
        <p className="text-xs font-medium text-warning">
          Tu servidor aún no tiene modelo: elige uno para poder hablar.
        </p>
      )}
      {message && (
        <p
          role={message.error ? "alert" : "status"}
          className={`text-xs font-medium ${message.error ? "text-destructive" : "text-muted-foreground"}`}
        >
          {message.text}
        </p>
      )}
    </form>
  )
}
