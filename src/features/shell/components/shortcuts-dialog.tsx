"use client"

import { ShortcutKeys } from "@/components/shortcut-keys"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle
} from "@/components/ui/dialog"
import { GLOBAL_SHORTCUTS, SHORTCUTS } from "@/libs/shortcuts"

/** La lista de atajos de teclado (Ctrl + /). */
export function ShortcutsDialog({
  open,
  onOpenChange
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
    >
      <DialogContent className="gap-0 rounded-2xl p-6 sm:max-w-md">
        <DialogTitle className="font-heading text-lg font-semibold">
          Atajos de teclado
        </DialogTitle>
        <DialogDescription className="mt-1 text-sm">
          Funcionan en cualquier pantalla de la app.
        </DialogDescription>
        <ul className="mt-5 flex flex-col">
          {Object.values(SHORTCUTS).map((shortcut) => (
            <li
              key={shortcut.label}
              className="flex h-10 items-center justify-between gap-4 text-sm"
            >
              {shortcut.label}
              <ShortcutKeys shortcut={shortcut} />
            </li>
          ))}
        </ul>
        {/* Solo en el escritorio: Electron los registra para todo el equipo. */}
        <div className="mt-4 hidden desktop:block">
          <p className="text-xs font-medium text-muted-foreground">
            Desde cualquier app
          </p>
          <ul className="mt-1 flex flex-col">
            {Object.values(GLOBAL_SHORTCUTS).map((shortcut) => (
              <li
                key={shortcut.label}
                className="flex h-10 items-center justify-between gap-4 text-sm"
              >
                {shortcut.label}
                <ShortcutKeys shortcut={shortcut} />
              </li>
            ))}
          </ul>
        </div>
      </DialogContent>
    </Dialog>
  )
}
