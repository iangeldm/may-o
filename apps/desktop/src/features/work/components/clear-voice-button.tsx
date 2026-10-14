"use client"

import { useState } from "react"
import { Trash2Icon } from "lucide-react"
import { ConfirmDialog } from "@/components/confirm-dialog"
import { getDesktop } from "@/features/desktop"
import { clearVoiceThread } from "../actions/clear-voice-thread"

/**
 * "Borrar conversación" de «Mayo · voz»: los mensajes, las copias para
 * deshacer y lo que el asistente recuerda de esta charla (Pulso se queda).
 */
export function ClearVoiceButton({ onCleared }: { onCleared: () => void }) {
  const [open, setOpen] = useState(false)

  async function clear() {
    const result = await clearVoiceThread()
    if (result.error) return result.error
    getDesktop()?.resetAssistant()
    onCleared()
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        title="Borrar la conversación y empezar de cero"
        className="flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
      >
        <Trash2Icon className="size-4" />
        <span className="hidden sm:inline">Borrar conversación</span>
      </button>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title="¿Borrar la conversación con Mayo?"
        confirmLabel="Borrar"
        onConfirm={clear}
      >
        Se borran los mensajes de «Mayo · voz» y las copias para deshacer, y
        Mayo olvida lo que hablaron. Tus métricas de Pulso se quedan. También
        puedes decirle «Mayo, olvida la conversación».
      </ConfirmDialog>
    </>
  )
}
