"use client"

import { type ComponentProps, useState } from "react"
import { EllipsisIcon, PencilIcon, Trash2Icon } from "lucide-react"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle
} from "@/components/ui/dialog"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger
} from "@/components/ui/dropdown-menu"
import { SITE } from "@/config/site"

interface ChatMenuProps {
  title: string
  /** Devuelve el error, si hubo. */
  onRename: (title: string) => Promise<string | undefined>
  onDelete: () => Promise<string | undefined>
  triggerClassName?: string
}

/** Menú "⋯" de una conversación: Renombrar y Eliminar, con confirmación. */
export function ChatMenu({
  title,
  onRename,
  onDelete,
  triggerClassName = ""
}: ChatMenuProps) {
  const [dialog, setDialog] = useState<"rename" | "delete" | null>(null)
  const [error, setError] = useState("")
  const [saving, setSaving] = useState(false)

  function open(which: "rename" | "delete") {
    setError("")
    setDialog(which)
  }

  async function run(action: () => Promise<string | undefined>) {
    setSaving(true)
    const failure = await action()
    setSaving(false)
    if (failure) return setError(failure)
    setDialog(null)
  }

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          aria-label={`Opciones de “${title}”`}
          className={`grid size-7 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-background hover:text-foreground aria-expanded:bg-background aria-expanded:text-foreground ${triggerClassName}`}
        >
          <EllipsisIcon className="size-4" />
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="start"
          className="w-44 rounded-xl p-1"
        >
          <DropdownMenuItem onSelect={() => open("rename")}>
            <PencilIcon />
            Renombrar
          </DropdownMenuItem>
          <DropdownMenuItem
            variant="destructive"
            onSelect={() => open("delete")}
          >
            <Trash2Icon />
            Eliminar
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <Dialog
        open={dialog !== null}
        onOpenChange={(isOpen) => !isOpen && setDialog(null)}
      >
        <DialogContent className="gap-0 rounded-2xl p-6 sm:max-w-sm">
          {dialog === "rename" ? (
            <form
              onSubmit={(event) => {
                event.preventDefault()
                const value = new FormData(event.currentTarget).get("title")
                run(() => onRename(String(value ?? "")))
              }}
            >
              <DialogTitle className="font-heading text-lg font-semibold">
                Renombrar conversación
              </DialogTitle>
              <DialogDescription className="sr-only">
                Escribe el nuevo nombre de la conversación.
              </DialogDescription>
              <input
                name="title"
                defaultValue={title}
                aria-label="Nombre de la conversación"
                maxLength={SITE.limits.chat.renameLength}
                autoFocus
                onFocus={(event) => event.currentTarget.select()}
                className="mt-4 h-10 w-full rounded-lg bg-sidebar px-3 text-sm outline-none focus:bg-muted"
              />
              {error && (
                <p className="mt-2 text-sm text-destructive">{error}</p>
              )}
              <div className="mt-5 flex justify-end gap-2">
                <DialogButton onClick={() => setDialog(null)}>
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
          ) : (
            <div>
              <DialogTitle className="font-heading text-lg font-semibold">
                ¿Eliminar conversación?
              </DialogTitle>
              <DialogDescription className="mt-2 text-sm leading-relaxed">
                “{title}” y sus archivos se borrarán para siempre.
              </DialogDescription>
              {error && (
                <p className="mt-2 text-sm text-destructive">{error}</p>
              )}
              <div className="mt-5 flex justify-end gap-2">
                <DialogButton onClick={() => setDialog(null)}>
                  Cancelar
                </DialogButton>
                <DialogButton
                  tone="danger"
                  disabled={saving}
                  onClick={() => run(onDelete)}
                >
                  Eliminar
                </DialogButton>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  )
}

const BUTTON_TONES = {
  primary: "bg-foreground text-background hover:opacity-85",
  danger: "bg-destructive text-white hover:opacity-85 dark:text-black",
  plain: "text-muted-foreground hover:bg-muted hover:text-foreground"
}

/** Botón de los cuadros: principal, peligro o sin fondo. */
function DialogButton({
  tone = "plain",
  type = "button",
  ...props
}: ComponentProps<"button"> & { tone?: keyof typeof BUTTON_TONES }) {
  return (
    <button
      type={type}
      className={`h-9 rounded-lg px-4 text-sm font-medium transition disabled:opacity-60 ${BUTTON_TONES[tone]}`}
      {...props}
    />
  )
}
