"use client"

import { useState, useSyncExternalStore } from "react"
import { ChevronDownIcon } from "lucide-react"
import {
  VoiceSelector,
  VoiceSelectorContent,
  VoiceSelectorDescription,
  VoiceSelectorEmpty,
  VoiceSelectorGroup,
  VoiceSelectorInput,
  VoiceSelectorItem,
  VoiceSelectorList,
  VoiceSelectorName,
  VoiceSelectorPreview,
  VoiceSelectorTrigger
} from "@/components/ai-elements/voice-selector"
import { BrandLogo } from "@/components/brand-logo"
import { SITE } from "@/config/site"
import { useActionData } from "@/hooks/use-action-data"
import { getCloudVoices } from "../actions/get-cloud-voices"
import {
  getServerVoices,
  getVoices,
  subscribeVoices
} from "../libs/browser-voices"
import {
  browserVoiceURI,
  playAudio,
  speak,
  stopSpeaking
} from "../libs/speaker"
import type { VoiceOption } from "../types"

const SAMPLE = `Hola, soy ${SITE.brand.name}. Así sonarán mis respuestas.`

// "es-MX" → "Español (México)".
const languageNames = new Intl.DisplayNames(["es"], { type: "language" })
function languageName(lang: string): string {
  try {
    return languageNames.of(lang) ?? lang
  } catch {
    return lang
  }
}

function toOption(voice: SpeechSynthesisVoice): VoiceOption & { lang: string } {
  return {
    id: `browser:${voice.voiceURI}`,
    name: voice.name.replace(/^(Microsoft|Google)\s+/, "").split(" - ")[0],
    provider: "browser",
    description: `${languageName(voice.lang)}${voice.localService ? " · en tu equipo" : " · en línea"}`,
    lang: voice.lang
  }
}

/** Selector de la voz de la IA (nube y navegador), con muestra para escuchar. */
export function VoicePicker({
  voiceId,
  onChange,
  className
}: {
  voiceId: string
  onChange: (voiceId: string) => void
  className: string
}) {
  const browserVoices = useSyncExternalStore(
    subscribeVoices,
    getVoices,
    getServerVoices
  )
  const cloudVoices = useActionData(getCloudVoices).data ?? []
  const [open, setOpen] = useState(false)
  const [previewing, setPreviewing] = useState<string | null>(null)

  const local = browserVoices.map(toOption)
  const openai = cloudVoices.filter((voice) => voice.provider === "openai")
  const elevenlabs = cloudVoices.filter(
    (voice) => voice.provider === "elevenlabs"
  )
  const spanish = local.filter((voice) => voice.lang.startsWith("es"))
  const others = local.filter((voice) => !voice.lang.startsWith("es"))

  const all = [...cloudVoices, ...local]
  const current =
    all.find((voice) => voice.id === voiceId) ??
    local.find((voice) => voice.id === `browser:${browserVoiceURI(voiceId)}`) ??
    local[0]

  function preview(voice: VoiceOption) {
    if (previewing === voice.id) {
      stopSpeaking()
      return setPreviewing(null)
    }
    setPreviewing(voice.id)
    const done = () =>
      setPreviewing((item) => (item === voice.id ? null : item))
    if (voice.previewUrl) playAudio(voice.previewUrl, done)
    else speak(SAMPLE, voice.id, done)
  }

  function pick(voice: VoiceOption) {
    stopSpeaking()
    onChange(voice.id)
    setOpen(false)
  }

  function renderVoice(voice: VoiceOption) {
    return (
      <VoiceSelectorItem
        key={voice.id}
        value={`${voice.name} ${voice.description} ${voice.provider}`}
        onSelect={() => pick(voice)}
        data-checked={voice.id === current?.id}
        className="gap-3 rounded-lg! px-2 py-2"
      >
        <VoiceSelectorPreview
          playing={previewing === voice.id}
          onPlay={() => preview(voice)}
          aria-label={`Escuchar ${voice.name}`}
          className="shrink-0 rounded-full border-0 bg-muted"
        />
        <span className="flex min-w-0 flex-1 flex-col">
          <VoiceSelectorName>{voice.name}</VoiceSelectorName>
          {voice.description && (
            <VoiceSelectorDescription className="truncate first-letter:uppercase">
              {voice.description}
            </VoiceSelectorDescription>
          )}
        </span>
      </VoiceSelectorItem>
    )
  }

  function heading(provider: string, label: string) {
    return (
      <span className="flex items-center gap-1.5">
        <BrandLogo
          name={provider}
          className="size-3.5"
        />
        {label}
      </span>
    )
  }

  return (
    <VoiceSelector
      open={open}
      onOpenChange={(isOpen) => {
        setOpen(isOpen)
        if (!isOpen) {
          stopSpeaking()
          setPreviewing(null)
        }
      }}
    >
      <VoiceSelectorTrigger
        aria-label={`Voz de la IA: ${current?.name ?? "predeterminada"}. Cambiar voz`}
        className={className}
      >
        {current && current.provider !== "browser" && (
          <BrandLogo
            name={current.provider}
            className="size-3.5"
          />
        )}
        <span className="truncate">{current?.name ?? "Voz"}</span>
        <ChevronDownIcon className="size-3.5 shrink-0 text-muted-foreground" />
      </VoiceSelectorTrigger>

      <VoiceSelectorContent
        title="Elegir la voz de la IA"
        className="rounded-2xl! shadow-lg sm:max-w-md"
      >
        <VoiceSelectorInput placeholder="Buscar voz o idioma…" />
        <VoiceSelectorList className="max-h-[min(26rem,60dvh)]">
          <VoiceSelectorEmpty>
            {all.length === 0
              ? "No hay voces disponibles."
              : "Ninguna voz coincide."}
          </VoiceSelectorEmpty>
          {openai.length > 0 && (
            <VoiceSelectorGroup heading={heading("openai", "OpenAI")}>
              {openai.map(renderVoice)}
            </VoiceSelectorGroup>
          )}
          {elevenlabs.length > 0 && (
            <VoiceSelectorGroup heading={heading("elevenlabs", "ElevenLabs")}>
              {elevenlabs.map(renderVoice)}
            </VoiceSelectorGroup>
          )}
          {spanish.length > 0 && (
            <VoiceSelectorGroup heading="Navegador · Español">
              {spanish.map(renderVoice)}
            </VoiceSelectorGroup>
          )}
          {others.length > 0 && (
            <VoiceSelectorGroup heading="Navegador · Otros idiomas">
              {others.map(renderVoice)}
            </VoiceSelectorGroup>
          )}
        </VoiceSelectorList>
        <p className="bg-sidebar px-4 py-2.5 text-xs text-muted-foreground">
          {cloudVoices.length > 0
            ? "Las voces de OpenAI y ElevenLabs usan tu clave y gastan saldo de tu cuenta."
            : "Para voces más realistas, conecta OpenAI o ElevenLabs en Configuración → Proveedores."}
        </p>
      </VoiceSelectorContent>
    </VoiceSelector>
  )
}
