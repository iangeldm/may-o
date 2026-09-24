"use client"

import { useState } from "react"
import { DialogButton } from "@/components/dialog-button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle
} from "@/components/ui/dialog"

interface RenameDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** "Renombrar conversación", "Renombrar proyecto"… */
  title: string
  /** Lo que se renombra, para lectores de pantalla ("Nombre del proyecto"). */
  label: string
  value: string
  maxLength: number
  /** Guarda el nombre nuevo; devuelve el error, si hubo. */
  onSave: (value: string) => Promise<string | undefined>
}

/** Cambiar el nombre de algo: un campo, Cancelar y Guardar. */
export function RenameDialog({
  open,
  onOpenChange,
  title,
  label,
  value,
  maxLength,
  onSave
}: RenameDialogProps) {
  const [error, setError] = useState("")
  const [saving, setSaving] = useState(false)

  async function save(formData: FormData) {
    setSaving(true)
    const failure = await onSave(String(formData.get("value") ?? ""))
    setSaving(false)
    if (failure) return setError(failure)
    onOpenChange(false)
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(isOpen) => {
        setError("")
        onOpenChange(isOpen)
      }}
    >
      <DialogContent className="gap-0 rounded-2xl p-6 sm:max-w-sm">
        <form
          onSubmit={(event) => {
            event.preventDefault()
            save(new FormData(event.currentTarget))
          }}
        >
          <DialogTitle className="font-heading text-lg font-semibold">
            {title}
          </DialogTitle>
          <DialogDescription className="sr-only">
            Escribe el nuevo nombre.
          </DialogDescription>
          <input
            name="value"
            defaultValue={value}
            aria-label={label}
            maxLength={maxLength}
            autoFocus
            onFocus={(event) => event.currentTarget.select()}
            className="mt-4 h-10 w-full rounded-lg bg-sidebar px-3 text-sm outline-none focus:bg-muted"
          />
          {error && <p className="mt-2 text-sm text-destructive">{error}</p>}
          <div className="mt-5 flex justify-end gap-2">
            <DialogButton onClick={() => onOpenChange(false)}>
              Cancelar
            </DialogButton>
            <DialogButton
              tone="primary"
              type="submit"
              disabled={saving}
            >
              Guardar
            </DialogButton>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}
