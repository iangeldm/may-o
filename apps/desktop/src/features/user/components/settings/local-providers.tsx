"use client"

import { useEffect, useState } from "react"
import { ChevronDownIcon, EyeIcon, EyeOffIcon } from "lucide-react"
import { BrandLogo } from "@/components/brand-logo"
import { StatusPill } from "@/components/status-pill"
import { type LocalKeySummary, getDesktop } from "@/features/desktop"
import { notifyLocalModelsChanged } from "@/hooks/use-local-models-version"
import { localProviders } from "@/libs/ai/local-providers"
import type { Provider } from "@/libs/ai/providers"
import { TabSection } from "./tab-section"

// Se buscan solos en su puerto de siempre (libs/ai/server/local-catalog.ts).
const AUTO_DETECTED = new Set(["ollama", "lmstudio"])

const BUTTON =
  "h-9 rounded-lg px-3 text-sm font-medium transition-colors disabled:opacity-50"

/**
 * Proveedores → En este equipo (solo el escritorio): servidores locales
 * (Ollama, LM Studio, llama.cpp…) y claves propias de la nube, cifradas en
 * el equipo. Work y la voz los llaman directo, sin pasar por May-O Server; el
 * chat sigue usando las claves de la cuenta.
 */
export function LocalProviders({ failed }: { failed: string[] }) {
  const [keys, setKeys] = useState<LocalKeySummary[] | null>(null)
  const [openId, setOpenId] = useState<string | null>(null)
  const desktop = getDesktop()

  async function reload() {
    setKeys((await desktop?.listLocalKeys()) ?? [])
    notifyLocalModelsChanged()
  }

  useEffect(() => {
    let active = true
    void getDesktop()
      ?.listLocalKeys()
      .then((next) => active && setKeys(next))
    return () => {
      active = false
    }
  }, [])

  if (!desktop) return null
  const providers = localProviders()
  const local = providers.filter((provider) => provider.kind === "local")
  const cloud = providers.filter((provider) => provider.kind !== "local")

  function row(provider: Provider) {
    return (
      <LocalProviderRow
        key={provider.id}
        provider={provider}
        saved={keys?.find((item) => item.provider === provider.id)}
        failing={failed.includes(provider.id)}
        open={openId === provider.id}
        onToggle={() => setOpenId(openId === provider.id ? null : provider.id)}
        onChanged={reload}
      />
    )
  }

  return (
    <>
      <TabSection
        title="En tu equipo"
        description="Modelos que corren en este PC: funcionan sin internet en Work y por voz. Ollama y LM Studio se detectan solos si están abiertos; los demás, con su dirección."
      >
        <ul className="flex flex-col gap-1">{local.map(row)}</ul>
      </TabSection>
      <TabSection
        title="Claves solo en este equipo"
        description="Work y la voz llaman al proveedor directo con esta clave, sin pasar por el servidor de May-O. Se guarda cifrada aquí (no en tu cuenta) y el chat no la usa."
      >
        <ul className="flex flex-col gap-1">{cloud.map(row)}</ul>
      </TabSection>
    </>
  )
}

interface LocalProviderRowProps {
  provider: Provider
  saved?: LocalKeySummary
  failing: boolean
  open: boolean
  onToggle: () => void
  onChanged: () => Promise<void>
}

function LocalProviderRow({
  provider,
  saved,
  failing,
  open,
  onToggle,
  onChanged
}: LocalProviderRowProps) {
  const [apiKey, setApiKey] = useState("")
  const [baseUrl, setBaseUrl] = useState(saved?.baseUrl ?? provider.baseUrl)
  const [visible, setVisible] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ error: boolean; text: string }>()
  const isLocal = provider.kind === "local"
  const desktop = getDesktop()

  async function save() {
    setBusy(true)
    const result = await desktop?.saveLocalKey({
      provider: provider.id,
      apiKey,
      baseUrl: isLocal ? baseUrl : null
    })
    setBusy(false)
    if (!result) return
    if (!result.ok) return setMessage({ error: true, text: result.error })
    setApiKey("")
    setMessage({ error: false, text: "Guardado en este equipo." })
    await onChanged()
  }

  async function remove() {
    setBusy(true)
    await desktop?.removeLocalKey(provider.id)
    setBusy(false)
    setMessage({ error: false, text: "Quitado de este equipo." })
    await onChanged()
  }

  const label = failing
    ? "No responde"
    : saved
      ? saved.keyHint
        ? `En este equipo · …${saved.keyHint}`
        : "Configurado"
      : AUTO_DETECTED.has(provider.id)
        ? "Automático"
        : isLocal
          ? "Sin configurar"
          : "Sin clave"

  return (
    <li className="rounded-xl bg-sidebar">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className="flex w-full items-center gap-3 rounded-xl p-3 text-left transition-colors hover:bg-muted"
      >
        <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-background">
          <BrandLogo
            name={provider.name}
            className="size-4"
          />
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="text-sm font-medium">{provider.name}</span>
          <span className="truncate text-xs text-muted-foreground">
            {provider.description}
          </span>
        </span>
        <StatusPill tone={failing ? "danger" : saved ? "success" : "neutral"}>
          {label}
        </StatusPill>
        <ChevronDownIcon
          className={`size-4 shrink-0 text-muted-foreground transition-transform ${
            open ? "rotate-180" : ""
          }`}
        />
      </button>

      {open && (
        <form
          className="flex flex-col gap-3 px-3 pb-3"
          onSubmit={(event) => {
            event.preventDefault()
            void save()
          }}
        >
          {isLocal && (
            <input
              value={baseUrl}
              onChange={(event) => setBaseUrl(event.target.value)}
              aria-label={`Dirección de ${provider.name}`}
              placeholder={provider.baseUrl}
              spellCheck={false}
              className="h-10 rounded-lg bg-background px-3 text-sm outline-none placeholder:text-muted-foreground"
            />
          )}
          <div className="flex items-center rounded-lg bg-background">
            <input
              value={apiKey}
              onChange={(event) => setApiKey(event.target.value)}
              type={visible ? "text" : "password"}
              placeholder={
                saved?.keyHint
                  ? "Pega una clave nueva para reemplazarla"
                  : isLocal
                    ? "Clave (opcional)"
                    : provider.keyPlaceholder
              }
              aria-label={`Clave de ${provider.name}`}
              autoComplete="off"
              spellCheck={false}
              className="h-10 min-w-0 flex-1 bg-transparent px-3 text-sm outline-none placeholder:text-muted-foreground"
            />
            <button
              type="button"
              onClick={() => setVisible(!visible)}
              aria-label={visible ? "Ocultar clave" : "Mostrar clave"}
              className="mr-1 grid size-8 place-items-center rounded-md text-muted-foreground hover:text-foreground"
            >
              {visible ? (
                <EyeOffIcon className="size-4" />
              ) : (
                <EyeIcon className="size-4" />
              )}
            </button>
          </div>
          {message && (
            <p
              role={message.error ? "alert" : "status"}
              className={`text-xs font-medium ${message.error ? "text-destructive" : "text-muted-foreground"}`}
            >
              {message.text}
            </p>
          )}
          <div className="flex items-center justify-between gap-2">
            {saved ? (
              <button
                type="button"
                onClick={() => void remove()}
                disabled={busy}
                className={`${BUTTON} text-destructive hover:bg-destructive/10`}
              >
                Quitar de este equipo
              </button>
            ) : (
              <span />
            )}
            <button
              type="submit"
              disabled={busy}
              className={`${BUTTON} bg-foreground text-background hover:opacity-90`}
            >
              {saved ? "Guardar cambios" : "Guardar"}
            </button>
          </div>
        </form>
      )}
    </li>
  )
}
