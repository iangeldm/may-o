"use client"

import { useState } from "react"
import {
  MicIcon,
  MicOffIcon,
  PhoneOffIcon,
  RotateCcwIcon,
  SquareIcon
} from "lucide-react"
import { Orb } from "@/components/orb"
import { useLocalStt } from "@/hooks/use-local-stt"
import { CallOptions } from "../components/call-options"
import { useAnswerSpeaker } from "../hooks/use-answer-speaker"
import { useListening } from "../hooks/use-listening"
import { useLocalListening } from "../hooks/use-local-listening"
import { useMicrophone } from "../hooks/use-microphone"
import { useVoiceSetting } from "../hooks/use-voice-setting"
import { callStatus } from "../libs/call-status"
import { getRecognition } from "../libs/recognition"

const CAPTION_TONES = {
  error: "text-destructive",
  heard: "text-foreground",
  muted: "text-muted-foreground"
}

interface VoiceCallProps {
  busy: boolean
  /** La última respuesta (se lee mientras se escribe). */
  answer?: { id: string; text: string }
  error?: string
  onSend: (text: string) => void
  onStop: () => void
  onEnd: () => void
}

/**
 * Un panel en lugar del cuadro de texto. Si hablas mientras responde, se calla.
 */
export function VoiceCall({
  busy,
  answer,
  error,
  onSend,
  onStop,
  onEnd
}: VoiceCallProps) {
  const [micId] = useVoiceSetting("mic")
  const [language] = useVoiceSetting("language")
  const [muted, setMuted] = useState(false)

  // En el escritorio escucha whisper local; en la web, el navegador.
  const local = useLocalStt()
  const supported = local || Boolean(getRecognition())
  const mic = useMicrophone(micId, supported)
  const voice = useAnswerSpeaker(answer, busy)
  const aiBusy = busy || voice.speaking

  function interrupt() {
    voice.stop()
    if (busy) onStop()
  }

  const listenOptions = {
    track: mic.track,
    language,
    aiBusy,
    answerText: answer?.text ?? "",
    onPhrase: (text: string) => {
      voice.clearError()
      onSend(text)
    },
    onInterrupt: interrupt
  }
  const browserListening = useListening({
    ...listenOptions,
    enabled: !muted && !local
  })
  const localListening = useLocalListening({
    ...listenOptions,
    enabled: !muted && local
  })
  const listening = local ? localListening : browserListening

  const micError = mic.error || listening.error
  const status = callStatus({
    supported,
    micError,
    heard: listening.heard,
    busy,
    speaking: voice.speaking,
    muted,
    ready: Boolean(mic.track)
  })
  const aiError =
    !listening.heard && !aiBusy && !micError ? voice.error || error : ""

  return (
    <section
      aria-label="Llamada con la IA"
      className="rounded-3xl bg-sidebar p-3 motion-safe:animate-in motion-safe:duration-300 motion-safe:fade-in-0 motion-safe:slide-in-from-bottom-2 md:p-4"
    >
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={aiBusy ? interrupt : undefined}
          disabled={!aiBusy}
          aria-label={aiBusy ? "Interrumpir a la IA" : undefined}
          aria-hidden={!aiBusy}
          tabIndex={aiBusy ? 0 : -1}
          className="shrink-0 rounded-full transition-transform outline-none focus-visible:ring-2 focus-visible:ring-ring enabled:active:scale-95 disabled:cursor-default"
        >
          <Orb
            state={status.orb}
            className="size-16"
          />
        </button>
        <div
          aria-live="polite"
          className="min-w-0 flex-1"
        >
          <p className="font-heading text-lg font-semibold tracking-tight">
            {status.label}
          </p>
          {status.caption && (
            <p className={`line-clamp-2 text-sm ${CAPTION_TONES[status.tone]}`}>
              {status.caption}
            </p>
          )}
          {aiError && (
            <p className="line-clamp-2 text-sm text-destructive">{aiError}</p>
          )}
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <CallOptions />

        <div className="ml-auto flex items-center gap-1.5">
          {micError ? (
            <button
              type="button"
              onClick={mic.retry}
              className="flex h-10 items-center gap-2 rounded-full bg-background px-4 text-sm font-medium transition-colors hover:bg-muted"
            >
              <RotateCcwIcon className="size-4" />
              Reintentar
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setMuted(!muted)}
              disabled={!supported}
              aria-pressed={muted}
              aria-label={muted ? "Activar micrófono" : "Silenciar micrófono"}
              title={muted ? "Activar micrófono" : "Silenciar micrófono"}
              className={`grid size-10 place-items-center rounded-full transition-colors disabled:opacity-40 ${
                muted
                  ? "bg-foreground text-background hover:opacity-85"
                  : "bg-background hover:bg-muted"
              }`}
            >
              {muted ? (
                <MicOffIcon className="size-4" />
              ) : (
                <MicIcon className="size-4" />
              )}
            </button>
          )}
          <button
            type="button"
            onClick={interrupt}
            disabled={!aiBusy}
            aria-label="Detener respuesta"
            title="Detener respuesta"
            className="grid size-10 place-items-center rounded-full bg-background transition-colors hover:bg-muted disabled:opacity-40 disabled:hover:bg-background"
          >
            <SquareIcon className="size-3.5 fill-current" />
          </button>
          <button
            type="button"
            onClick={onEnd}
            className="flex h-10 items-center gap-2 rounded-full bg-destructive px-4 text-sm font-medium text-white transition-opacity hover:opacity-90"
          >
            <PhoneOffIcon className="size-4" />
            Terminar
          </button>
        </div>
      </div>
    </section>
  )
}
