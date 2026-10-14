"use client"

import { useState } from "react"
import { Undo2Icon } from "lucide-react"
import { DialogButton } from "@/components/dialog-button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle
} from "@/components/ui/dialog"
import { getUndoPreview } from "../actions/get-undo-preview"
import { undoWorkTurn } from "../actions/undo-work-turn"
import type { UndoPreview } from "../types"

type View =
  | { step: "closed" }
  | { step: "loading" }
  | { step: "preview"; preview: UndoPreview | null }
  | { step: "done"; result: UndoPreview }

/**
 * "Deshacer": devuelve archivos y carpetas a como estaban antes del último
 * pedido que cambió algo. Antes muestra qué va a restaurar y qué no se puede
 * (los comandos). Lo que se quita va a la Papelera.
 */
export function UndoButton({ threadId }: { threadId: string }) {
  const [view, setView] = useState<View>({ step: "closed" })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")

  async function open() {
    setError("")
    setView({ step: "loading" })
    setView({ step: "preview", preview: await getUndoPreview(threadId) })
  }

  async function confirm() {
    setBusy(true)
    const result = await undoWorkTurn(threadId)
    setBusy(false)
    if (result.error || !result.undone) return setError(result.error ?? "")
    setView({ step: "done", result: result.undone })
  }

  const preview =
    view.step === "preview"
      ? view.preview
      : view.step === "done"
        ? view.result
        : null

  return (
    <>
      <button
        type="button"
        onClick={() => void open()}
        title="Deshacer los cambios del último pedido"
        className="flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
      >
        <Undo2Icon className="size-4" />
        <span className="hidden sm:inline">Deshacer</span>
      </button>

      <Dialog
        open={view.step !== "closed"}
        onOpenChange={(isOpen) => !isOpen && setView({ step: "closed" })}
      >
        <DialogContent className="gap-0 rounded-2xl p-6 sm:max-w-md">
          <DialogTitle className="font-heading text-lg font-semibold">
            {view.step === "done"
              ? "Listo, deshecho"
              : "¿Deshacer el último cambio?"}
          </DialogTitle>
          <DialogDescription className="mt-2 text-sm text-muted-foreground">
            {view.step === "loading" && "Revisando qué cambió…"}
            {view.step === "preview" &&
              (preview
                ? "Los archivos vuelven a como estaban antes de tu último pedido que cambió algo. Lo que se quita va a la Papelera."
                : "No hay cambios del agente para deshacer en esta conversación.")}
            {view.step === "done" && "Así quedó:"}
          </DialogDescription>

          {preview && (
            <div className="mt-4 max-h-64 overflow-y-auto rounded-xl bg-muted/60 p-3 text-sm">
              <ul className="flex flex-col gap-1">
                {preview.changes.map((change, index) => (
                  <li key={index}>{change}</li>
                ))}
              </ul>
              {preview.notes.length > 0 && (
                <ul className="mt-3 flex flex-col gap-1 text-xs text-muted-foreground">
                  {preview.notes.map((note, index) => (
                    <li key={index}>{note}</li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {error && (
            <p
              role="alert"
              className="mt-3 text-sm font-medium text-destructive"
            >
              {error}
            </p>
          )}

          <div className="mt-6 flex justify-end gap-2">
            <DialogButton onClick={() => setView({ step: "closed" })}>
              {view.step === "preview" && preview ? "Cancelar" : "Cerrar"}
            </DialogButton>
            {view.step === "preview" && preview && (
              <DialogButton
                tone="primary"
                onClick={() => void confirm()}
                disabled={busy}
              >
                {busy ? "Deshaciendo…" : "Deshacer"}
              </DialogButton>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </>
  )
}
