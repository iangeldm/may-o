"use client"

import { MicIcon, SquareIcon } from "lucide-react"
import { Spinner } from "@/components/ui/spinner"
import { cn } from "@/libs/utils"
import { useLocalDictation } from "../hooks/use-local-dictation"

interface LocalDictationButtonProps {
  micId: string
  language: string
  onTranscript: (text: string) => void
  onListeningChange: (listening: boolean) => void
}

/** El botón de dictar del escritorio (whisper local en vez del navegador). */
export function LocalDictationButton(props: LocalDictationButtonProps) {
  const dictation = useLocalDictation(props)
  const label = dictation.listening ? "Dejar de dictar" : "Dictar por voz"

  return (
    <button
      type="button"
      onClick={dictation.toggle}
      aria-label={label}
      aria-pressed={dictation.listening}
      title={dictation.error || label}
      className={cn(
        "relative grid size-7 place-items-center rounded-md transition-colors",
        dictation.listening
          ? "bg-foreground text-background hover:bg-foreground/85"
          : "text-muted-foreground hover:bg-background hover:text-foreground",
        dictation.error && !dictation.listening && "text-destructive"
      )}
    >
      {dictation.processing ? (
        <Spinner className="size-3.5" />
      ) : dictation.listening ? (
        <SquareIcon className="size-3 fill-current" />
      ) : (
        <MicIcon className="size-4" />
      )}
    </button>
  )
}
