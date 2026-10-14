"use client"

import { AudioLinesIcon } from "lucide-react"
import { SpeechInput } from "@/components/ai-elements/speech-input"
import { useLocalStt } from "@/hooks/use-local-stt"
import { LocalDictationButton } from "../components/local-dictation-button"
import { MicPicker } from "../components/mic-picker"
import { useVoiceSetting } from "../hooks/use-voice-setting"

/** Sin `onStartCall` no hay botón de llamada (solo dictado). */
export function VoiceControls({
  onTranscript,
  onListeningChange,
  onStartCall
}: {
  onTranscript: (text: string) => void
  onListeningChange: (listening: boolean) => void
  onStartCall?: () => void
}) {
  const [micId, setMicId] = useVoiceSetting("mic")
  const [language] = useVoiceSetting("language")
  // En el escritorio no hay reconocimiento del navegador: whisper local.
  const local = useLocalStt()

  return (
    <div
      role="group"
      aria-label="Voz"
      className="flex h-8 items-center gap-px rounded-lg bg-muted/70 p-0.5"
    >
      {local ? (
        <LocalDictationButton
          micId={micId}
          language={language}
          onTranscript={onTranscript}
          onListeningChange={onListeningChange}
        />
      ) : (
        <SpeechInput
          size="icon-sm"
          className="size-7 rounded-md"
          deviceId={micId || undefined}
          lang={language}
          onTranscriptionChange={onTranscript}
          onListeningChange={onListeningChange}
        />
      )}
      {onStartCall && (
        <button
          type="button"
          onClick={onStartCall}
          aria-label="Hablar con la IA"
          title="Modo voz: habla con la IA y te responde en voz alta"
          className="grid size-7 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-background hover:text-foreground"
        >
          <AudioLinesIcon className="size-4" />
        </button>
      )}
      <MicPicker
        value={micId}
        onChange={setMicId}
        className="h-7 w-6 rounded-md border-0 bg-transparent px-0 text-muted-foreground shadow-none hover:bg-background hover:text-foreground dark:bg-transparent"
      />
    </div>
  )
}
