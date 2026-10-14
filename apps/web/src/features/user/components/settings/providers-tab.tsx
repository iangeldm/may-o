"use client"

import { useActionState, useState } from "react"
import { ArrowUpRightIcon, EyeIcon, EyeOffIcon } from "lucide-react"
import { BrandLogo } from "@/components/brand-logo"
import { FormMessage } from "@/components/form/form-message"
import { SubmitButton } from "@/components/form/submit-button"
import { StatusPill, type StatusTone } from "@/components/status-pill"
import { SITE } from "@/config/site"
import {
  LOCAL_MODELS_ENABLED,
  type Provider,
  type ProviderId,
  availableProviders
} from "@/libs/ai/providers"
import type { ConnectedProvider, Profile } from "@/types/profile"
import { removeProviderKey } from "../../actions/remove-provider-key"
import { saveProviderKey } from "../../actions/save-provider-key"
import { updateModelVisibility } from "../../actions/update-model-visibility"
import { AutoSaveSwitch } from "./auto-save-switch"
import { BrowserModels } from "./browser-models"
import { SettingDisclosure, SettingsCard } from "./setting-rows"
import { TabSection } from "./tab-section"

/** Proveedores: conectar cada clave (solo se muestran sus últimos 4 caracteres). */
export function ProvidersTab({
  profile,
  failedProviders
}: {
  profile: Profile
  failedProviders: string[]
}) {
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
        failing={failedProviders.includes(provider.id)}
        open={openId === provider.id}
        onToggle={(next) => setOpenId(next ? provider.id : null)}
      />
    )
  }

  return (
    <>
      <TabSection title="OpenRouter">
        <SettingsCard>
          <AutoSaveSwitch
            label="Mostrar también los modelos de pago"
            hint="Usan los créditos de tu cuenta de OpenRouter. Apagado, solo ves los gratuitos."
            name="showPaidModels"
            defaultChecked={profile.showPaidModels}
            action={updateModelVisibility}
          />
        </SettingsCard>
      </TabSection>

      <TabSection
        title="En la nube"
        description="Usa tu propia clave de cada servicio. Los modelos de pago gastan el saldo de tu cuenta en ese servicio."
      >
        <SettingsCard>{cloud.map(renderRow)}</SettingsCard>
      </TabSection>

      <BrowserModels />

      <TabSection
        title="Voces"
        description="Para que la IA responda hablando con voces realistas. Las voces de OpenAI usan tu clave de OpenAI."
      >
        <SettingsCard>{voice.map(renderRow)}</SettingsCard>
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
          <SettingsCard>{local.map(renderRow)}</SettingsCard>
        )}
      </TabSection>
    </>
  )
}

interface ProviderRowProps {
  provider: Provider
  connected?: ConnectedProvider
  /** Está conectado pero no respondió al pedir sus modelos. */
  failing: boolean
  open: boolean
  onToggle: (open: boolean) => void
}

function ProviderRow({
  provider,
  connected,
  failing,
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
    <SettingDisclosure
      title={provider.name}
      hint={provider.description}
      icon={
        <BrandLogo
          name={provider.name}
          className="size-4 text-foreground"
        />
      }
      summary={
        <StatusPill tone={providerTone(connected, failing)}>
          {failing ? "No responde" : connectionLabel(connected)}
        </StatusPill>
      }
      open={open}
      onOpenChange={onToggle}
    >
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
            className="h-10 rounded-lg bg-background px-3 text-sm transition-colors outline-none placeholder:text-muted-foreground focus:bg-muted"
          />
        )}
        <div className="flex items-center rounded-lg bg-background transition-colors focus-within:bg-muted">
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

        <FormMessage result={saveResult} />
        <div className="flex flex-wrap items-center justify-between gap-3">
          {provider.keyUrl ? (
            <a
              href={provider.keyUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-xs text-muted-foreground underline underline-offset-4 hover:text-foreground"
            >
              Crear una clave en {provider.name}
              <ArrowUpRightIcon className="size-3" />
            </a>
          ) : (
            <span />
          )}
          <SubmitButton>
            {connected ? "Guardar cambios" : "Conectar"}
          </SubmitButton>
        </div>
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
    </SettingDisclosure>
  )
}

function connectionLabel(connected?: ConnectedProvider): string {
  if (!connected) return "Sin conectar"
  if (connected.keyHint) return `Conectado · …${connected.keyHint}`
  return "Conectado"
}

/** Verde si está conectado, rojo si no respondió, neutro si falta la clave. */
function providerTone(
  connected: ConnectedProvider | undefined,
  failing: boolean
): StatusTone {
  if (failing) return "danger"
  return connected ? "success" : "neutral"
}
