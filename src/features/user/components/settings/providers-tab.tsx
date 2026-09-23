"use client"

import { useActionState, useState } from "react"
import {
  ArrowUpRightIcon,
  ChevronDownIcon,
  EyeIcon,
  EyeOffIcon
} from "lucide-react"
import { BrandLogo } from "@/components/brand-logo"
import { SITE } from "@/config/site"
import { removeProviderKey } from "../../actions/remove-provider-key"
import { saveProviderKey } from "../../actions/save-provider-key"
import { updateModelVisibility } from "../../actions/update-model-visibility"
import {
  LOCAL_MODELS_ENABLED,
  type Provider,
  availableProviders
} from "../../libs/providers"
import type { ConnectedProvider, Profile, ProviderId } from "../../types"
import { FormMessage } from "../forms/form-message"
import { SubmitButton } from "../forms/submit-button"
import { TabSection } from "./tab-section"

/** Proveedores: conectar cada clave (solo se muestran sus últimos 4 caracteres). */
export function ProvidersTab({ profile }: { profile: Profile }) {
  const [openId, setOpenId] = useState<ProviderId | null>(
    profile.providers.length === 0 ? "openrouter" : null
  )

  const providers = availableProviders()
  const cloud = providers.filter(
    (provider) => provider.kind === "gateway" || provider.kind === "cloud"
  )
  const voice = providers.filter((provider) => provider.kind === "voice")
  const local = providers.filter((provider) => provider.kind === "local")

  function renderRow(provider: Provider) {
    const connected = profile.providers.find((item) => item.id === provider.id)

    return (
      <ProviderRow
        key={provider.id}
        provider={provider}
        connected={connected}
        open={openId === provider.id}
        onToggle={() => setOpenId(openId === provider.id ? null : provider.id)}
      />
    )
  }

  return (
    <>
      <ModelVisibility showPaidModels={profile.showPaidModels} />

      <TabSection
        title="En la nube"
        description="Usa tu propia clave de cada servicio. Los modelos de pago gastan el saldo de tu cuenta en ese servicio."
      >
        <ul className="flex flex-col gap-1">{cloud.map(renderRow)}</ul>
      </TabSection>

      <TabSection
        title="Voces"
        description="Para que la IA responda hablando con voces realistas. Las voces de OpenAI usan tu clave de OpenAI."
      >
        <ul className="flex flex-col gap-1">{voice.map(renderRow)}</ul>
      </TabSection>

      <TabSection
        title="En tu equipo"
        description={
          LOCAL_MODELS_ENABLED
            ? "Servidores de modelos que corren en este equipo. Escribe su dirección; la clave es opcional."
            : `Ollama, LM Studio, llama.cpp, vLLM o LocalAI. Se activan cuando ${SITE.brand.name} corre en tu propio equipo con NEXT_PUBLIC_ENABLE_LOCAL_MODELS="true".`
        }
      >
        {local.length > 0 && (
          <ul className="flex flex-col gap-1">{local.map(renderRow)}</ul>
        )}
      </TabSection>
    </>
  )
}

/** Interruptor de modelos de pago: se guarda al tocarlo. */
function ModelVisibility({ showPaidModels }: { showPaidModels: boolean }) {
  const [result, formAction] = useActionState(updateModelVisibility, {})

  return (
    <TabSection title="Modelos de OpenRouter">
      <form
        action={formAction}
        className="flex flex-col gap-3"
      >
        <label className="flex cursor-pointer items-center gap-4 rounded-xl bg-sidebar p-4">
          <span className="flex flex-1 flex-col gap-0.5">
            <span className="text-sm font-medium">
              Mostrar también los modelos de pago
            </span>
            <span className="text-xs leading-relaxed text-muted-foreground">
              Usan los créditos de tu cuenta de OpenRouter. Apagado, solo ves
              los gratuitos.
            </span>
          </span>
          <input
            type="checkbox"
            name="showPaidModels"
            defaultChecked={showPaidModels}
            onChange={(event) => event.currentTarget.form?.requestSubmit()}
            className="peer sr-only"
          />
          <span
            aria-hidden
            className="relative h-6 w-10 shrink-0 rounded-full bg-muted-foreground/30 transition-colors peer-checked:bg-foreground peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-foreground after:absolute after:top-1 after:left-1 after:size-4 after:rounded-full after:bg-background after:transition-transform peer-checked:after:translate-x-4"
          />
        </label>
        <FormMessage result={result} />
      </form>
    </TabSection>
  )
}

interface ProviderRowProps {
  provider: Provider
  connected?: ConnectedProvider
  open: boolean
  onToggle: () => void
}

function ProviderRow({
  provider,
  connected,
  open,
  onToggle
}: ProviderRowProps) {
  const [saveResult, saveAction] = useActionState(
    saveProviderKey.bind(null, provider.id),
    {}
  )
  const [removeResult, removeAction] = useActionState(
    removeProviderKey.bind(null, provider.id),
    {}
  )
  const [visible, setVisible] = useState(false)
  const isLocal = provider.kind === "local"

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
        <span
          className={`shrink-0 rounded-full px-2 py-0.5 text-xs ${
            connected
              ? "bg-foreground text-background"
              : "bg-muted text-muted-foreground"
          }`}
        >
          {connectionLabel(connected)}
        </span>
        <ChevronDownIcon
          className={`size-4 shrink-0 text-muted-foreground transition-transform ${
            open ? "rotate-180" : ""
          }`}
        />
      </button>

      {open && (
        <div className="flex flex-col gap-3 px-3 pb-3">
          <form
            action={saveAction}
            className="flex flex-col gap-3"
          >
            {isLocal && (
              <input
                name="baseUrl"
                defaultValue={connected?.baseUrl ?? provider.baseUrl}
                aria-label={`Dirección de ${provider.name}`}
                placeholder={provider.baseUrl}
                spellCheck={false}
                className="h-10 rounded-lg bg-background px-3 text-sm outline-none placeholder:text-muted-foreground"
              />
            )}
            <div className="flex items-center rounded-lg bg-background">
              <input
                name="apiKey"
                type={visible ? "text" : "password"}
                placeholder={
                  connected
                    ? "Pega una clave nueva para reemplazarla"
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

            {provider.keyUrl && (
              <a
                href={provider.keyUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex w-fit items-center gap-1 text-xs text-muted-foreground underline underline-offset-4 hover:text-foreground"
              >
                Crear una clave en {provider.name}
                <ArrowUpRightIcon className="size-3" />
              </a>
            )}

            <FormMessage result={saveResult} />
            <SubmitButton className="self-end">
              {connected ? "Guardar cambios" : "Conectar"}
            </SubmitButton>
          </form>

          {connected && (
            <form
              action={removeAction}
              className="flex flex-col gap-3"
            >
              <FormMessage result={removeResult} />
              <SubmitButton
                variant="ghost"
                className="self-start text-destructive! hover:bg-destructive/10"
              >
                Desconectar {provider.name}
              </SubmitButton>
            </form>
          )}
        </div>
      )}
    </li>
  )
}

function connectionLabel(connected?: ConnectedProvider): string {
  if (!connected) return "Sin conectar"
  if (connected.keyHint) return `Conectado · …${connected.keyHint}`
  return "Conectado"
}
