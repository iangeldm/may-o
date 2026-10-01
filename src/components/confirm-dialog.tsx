"use client"

import type { ReactNode } from "react"
import { useState } from "react"
import { DialogButton } from "@/components/dialog-button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle
} from "@/components/ui/dialog"

interface ConfirmDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  children: ReactNode
  /** Texto del botón rojo ("Eliminar", "Retirar"…). */
  confirmLabel: string
  /** Hace la acción; devuelve el error, si hubo (el cuadro sigue abierto con él). */
  onConfirm: () => Promise<string | undefined | void>
}

/**
 * Confirmación de algo que no se deshace: título, explicación y botón rojo.
 * Mientras confirma, el botón espera; si sale bien, se cierra solo.
 */
export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  children,
  confirmLabel,
  onConfirm
}: ConfirmDialogProps) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")

  function change(isOpen: boolean) {
    setError("")
    onOpenChange(isOpen)
  }

  async function confirm() {
    setBusy(true)
    const failure = await onConfirm()
    setBusy(false)
    if (failure) return setError(failure)
    change(false)
  }

  return (
    <Dialog
      open={open}
      onOpenChange={change}
    >
      <DialogContent className="gap-0 rounded-2xl p-6 sm:max-w-sm">
        <DialogTitle className="font-heading text-lg font-semibold">
          {title}
        </DialogTitle>
        <DialogDescription className="mt-2 text-sm leading-relaxed">
          {children}
        </DialogDescription>
        {error && <p className="mt-2 text-sm text-destructive">{error}</p>}
        <div className="mt-5 flex justify-end gap-2">
          <DialogButton onClick={() => change(false)}>Cancelar</DialogButton>
          <DialogButton
            tone="danger"
            disabled={busy}
            onClick={confirm}
          >
            {confirmLabel}
          </DialogButton>
        </div>
      </DialogContent>
    </Dialog>
  )
}
