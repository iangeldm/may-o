"use client"

import { useEffect, useState } from "react"
import { DialogButton } from "@/components/dialog-button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle
} from "@/components/ui/dialog"
import { plural } from "@/libs/format"
import type { ConversationRewind, RewindInfo } from "../../types"

interface RewindDialogProps {
  /** El mensaje tuyo al que se vuelve (`null`: cerrado). */
  messageId: string | null
  rewind: ConversationRewind
  onClose: () => void
  /** Volvió: el texto de ese mensaje (para el cuadro de texto). */
  onDone: (messageId: string, text: string) => void
}

const SHOWN = 8

/**
 * «Volver aquí»: qué se quita de la conversación y qué archivos vuelven a
 * como estaban antes de ese mensaje. Se puede volver solo la conversación.
 */
export function RewindDialog({
  messageId,
  rewind,
  onClose,
  onDone
}: RewindDialogProps) {
  const [info, setInfo] = useState<RewindInfo | { error: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")

  useEffect(() => {
    if (!messageId) return
    let alive = true
    // eslint-disable-next-line react-hooks/set-state-in-effect -- se limpia al abrir otro mensaje
    setInfo(null)
    setError("")
    void rewind.preview(messageId).then((next) => alive && setInfo(next))
    return () => {
      alive = false
    }
  }, [messageId, rewind])

  async function apply(withFiles: boolean) {
    if (!messageId) return
    setBusy(true)
    const result = await rewind.apply(messageId, withFiles)
    setBusy(false)
    if ("error" in result) return setError(result.error)
    onDone(messageId, result.text)
  }

  const ready = info && !("error" in info) ? info : null
  const files = ready && ready.mode !== "none" && ready.changes.length > 0

  return (
    <Dialog
      open={messageId !== null}
      onOpenChange={(open) => !open && !busy && onClose()}
    >
      <DialogContent className="gap-0 rounded-2xl p-6 sm:max-w-lg">
        <DialogTitle className="font-heading text-lg font-semibold">
          ¿Volver a este mensaje?
        </DialogTitle>
        <DialogDescription className="mt-2 text-sm leading-relaxed">
          {ready
            ? `Se quita${ready.messages === 1 ? "" : "n"} ${plural(ready.messages, "mensaje", "mensajes")} (este y lo que siguió); tu mensaje vuelve al cuadro de texto para cambiarlo.`
            : info && "error" in info
              ? info.error
              : "Revisando qué cambió desde este mensaje…"}
        </DialogDescription>

        {ready && (
          <div className="mt-4 rounded-xl bg-sidebar px-4 py-3 text-sm">
            {files ? (
              <>
                <p className="font-medium">
                  {ready.mode === "git"
                    ? ready.changes.length === 1
                      ? "1 archivo vuelve a como estaba antes de este mensaje"
                      : `${ready.changes.length} archivos vuelven a como estaban antes de este mensaje`
                    : "Lo que el agente cambió desde aquí se deshace"}
                </p>
                <ul className="mt-2 space-y-0.5 text-xs text-muted-foreground">
                  {ready.changes.slice(0, SHOWN).map((change) => (
                    <li
                      key={change}
                      className="truncate"
                    >
                      {change}
                    </li>
                  ))}
                  {ready.changes.length > SHOWN && (
                    <li>y {ready.changes.length - SHOWN} más</li>
                  )}
                </ul>
              </>
            ) : (
              <p className="text-muted-foreground">
                El agente no cambió archivos desde este mensaje.
              </p>
            )}
            {ready.notes.map((note) => (
              <p
                key={note}
                className="mt-2 text-xs text-muted-foreground"
              >
                {note}
              </p>
            ))}
          </div>
        )}

        {error && <p className="mt-3 text-sm text-destructive">{error}</p>}

        <div className="mt-5 flex flex-wrap justify-end gap-2">
          <DialogButton
            onClick={onClose}
            disabled={busy}
          >
            Cancelar
          </DialogButton>
          {files && (
            <DialogButton
              onClick={() => void apply(false)}
              disabled={busy}
            >
              Solo la conversación
            </DialogButton>
          )}
          <DialogButton
            tone="primary"
            onClick={() => void apply(Boolean(files))}
            disabled={busy || !ready}
          >
            {busy ? "Volviendo…" : files ? "Volver con los archivos" : "Volver"}
          </DialogButton>
        </div>
      </DialogContent>
    </Dialog>
  )
}
