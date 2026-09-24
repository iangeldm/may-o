"use client"

import type { ReactNode } from "react"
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
  onConfirm: () => void
  busy?: boolean
  /** Por qué falló, si falló. */
  error?: string
}

/** Confirmación de algo que no se deshace: título, explicación y botón rojo. */
export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  children,
  confirmLabel,
  onConfirm,
  busy = false,
  error
}: ConfirmDialogProps) {
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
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
          <DialogButton onClick={() => onOpenChange(false)}>
            Cancelar
          </DialogButton>
          <DialogButton
            tone="danger"
            disabled={busy}
            onClick={onConfirm}
          >
            {confirmLabel}
          </DialogButton>
        </div>
      </DialogContent>
    </Dialog>
  )
}
