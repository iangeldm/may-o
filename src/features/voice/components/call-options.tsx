"use client"

import { ChevronDownIcon, GlobeIcon, MicIcon } from "lucide-react"
import { MicSelectorValue } from "@/components/ai-elements/mic-selector"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger
} from "@/components/ui/dropdown-menu"
import { useVoiceSetting } from "../hooks/use-voice-setting"
import { MicPicker } from "./mic-picker"
import { VoicePicker } from "./voice-picker"

// Idiomas en los que se puede hablar.
const LANGUAGES = [
  { id: "es-CO", name: "Español (Colombia)", short: "Español · CO" },
  { id: "es-MX", name: "Español (México)", short: "Español · MX" },
  { id: "es-AR", name: "Español (Argentina)", short: "Español · AR" },
  { id: "es-ES", name: "Español (España)", short: "Español · ES" },
  { id: "es-US", name: "Español (Estados Unidos)", short: "Español · US" },
  { id: "en-US", name: "English (US)", short: "English · US" },
  { id: "pt-BR", name: "Português (Brasil)", short: "Português · BR" }
]

const CHIP =
  "flex h-8 max-w-44 items-center gap-1.5 rounded-full bg-background px-3 text-sm font-medium transition-colors hover:bg-muted aria-expanded:bg-muted"

/** Idioma, micrófono y voz de la llamada (compartidos con el dictado). */
export function CallOptions() {
  const [micId, setMicId] = useVoiceSetting("mic")
  const [language, setLanguage] = useVoiceSetting("language")
  const [voiceId, setVoiceId] = useVoiceSetting("voice")

  const current = LANGUAGES.find((item) => item.id === language)

  return (
    <div className="flex min-w-0 flex-wrap items-center gap-1.5">
      <DropdownMenu>
        <DropdownMenuTrigger
          aria-label={`Idioma en el que hablas: ${current?.name ?? language}. Cambiar`}
          className={CHIP}
        >
          <GlobeIcon className="size-3.5 shrink-0 text-muted-foreground" />
          <span className="truncate">{current?.short ?? language}</span>
          <ChevronDownIcon className="size-3.5 shrink-0 text-muted-foreground" />
        </DropdownMenuTrigger>
        <DropdownMenuContent
          side="top"
          align="start"
          className="w-60"
        >
          <DropdownMenuLabel>Idioma en el que hablas</DropdownMenuLabel>
          <DropdownMenuRadioGroup
            value={language}
            onValueChange={setLanguage}
          >
            {LANGUAGES.map((item) => (
              <DropdownMenuRadioItem
                key={item.id}
                value={item.id}
              >
                {item.name}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>

      <MicPicker
        value={micId}
        onChange={setMicId}
        className={`${CHIP} border-0 shadow-none dark:bg-background`}
      >
        <MicIcon className="size-3.5 shrink-0 text-muted-foreground" />
        <MicSelectorValue className="truncate" />
      </MicPicker>

      <VoicePicker
        voiceId={voiceId}
        onChange={setVoiceId}
        className={CHIP}
      />
    </div>
  )
}
