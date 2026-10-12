"use client"

import { useState } from "react"
import {
  EllipsisIcon,
  FolderInputIcon,
  PencilIcon,
  PinIcon,
  PinOffIcon,
  Trash2Icon
} from "lucide-react"
import { ConfirmDialog } from "@/components/confirm-dialog"
import { RenameDialog } from "@/components/rename-dialog"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger
} from "@/components/ui/dropdown-menu"
import { SITE } from "@/config/site"

const TRIGGER =
  "grid size-6 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-background hover:text-foreground aria-expanded:bg-background aria-expanded:text-foreground"

/** "⋯" de una conversación de Work: fijar, renombrar y eliminar. */
export function ThreadMenu({
  title,
  pinned,
  onPin,
  onRename,
  onDelete
}: {
  title: string
  pinned: boolean
  onPin?: () => void
  onRename?: (title: string) => Promise<string | undefined>
  onDelete: () => Promise<string | undefined>
}) {
  const [dialog, setDialog] = useState<"rename" | "delete" | null>(null)
  const close = () => setDialog(null)

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          aria-label={`Opciones de “${title}”`}
          className={TRIGGER}
        >
          <EllipsisIcon className="size-3.5" />
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="start"
          className="w-44 rounded-xl p-1"
        >
          {onPin && (
            <DropdownMenuItem onSelect={onPin}>
              {pinned ? <PinOffIcon /> : <PinIcon />}
              {pinned ? "Desfijar" : "Fijar"}
            </DropdownMenuItem>
          )}
          {onRename && (
            <DropdownMenuItem onSelect={() => setDialog("rename")}>
              <PencilIcon />
              Renombrar
            </DropdownMenuItem>
          )}
          <DropdownMenuItem
            variant="destructive"
            onSelect={() => setDialog("delete")}
          >
            <Trash2Icon />
            {onRename ? "Eliminar" : "Borrar historial"}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      {onRename && (
        <RenameDialog
          open={dialog === "rename"}
          onOpenChange={(open) => !open && close()}
          title="Renombrar conversación"
          label="Nombre de la conversación"
          value={title}
          maxLength={SITE.limits.chat.renameLength}
          onSave={onRename}
        />
      )}

      <ConfirmDialog
        open={dialog === "delete"}
        onOpenChange={(open) => !open && close()}
        title={onRename ? "¿Eliminar conversación?" : "¿Borrar el historial?"}
        confirmLabel={onRename ? "Eliminar" : "Borrar"}
        onConfirm={onDelete}
      >
        {onRename
          ? `“${title}” se borrará de este equipo para siempre. Los archivos que creó el agente se quedan.`
          : "Todo lo que le has pedido a Mayo por voz se borrará de este equipo para siempre."}
      </ConfirmDialog>
    </>
  )
}

/** "⋯" de un proyecto de Work: renombrar, cambiar de carpeta y eliminar (la carpeta no se toca). */
export function WorkProjectMenu({
  name,
  onRename,
  onChangeFolder,
  onDelete
}: {
  name: string
  onRename: (name: string) => Promise<string | undefined>
  onChangeFolder: () => void
  onDelete: () => Promise<string | undefined>
}) {
  const [dialog, setDialog] = useState<"rename" | "delete" | null>(null)
  const close = () => setDialog(null)

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          aria-label={`Opciones del proyecto “${name}”`}
          className={TRIGGER}
        >
          <EllipsisIcon className="size-3.5" />
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="start"
          className="w-44 rounded-xl p-1"
        >
          <DropdownMenuItem onSelect={() => setDialog("rename")}>
            <PencilIcon />
            Renombrar
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={onChangeFolder}>
            <FolderInputIcon />
            Cambiar carpeta…
          </DropdownMenuItem>
          <DropdownMenuItem
            variant="destructive"
            onSelect={() => setDialog("delete")}
          >
            <Trash2Icon />
            Eliminar
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <RenameDialog
        open={dialog === "rename"}
        onOpenChange={(open) => !open && close()}
        title="Renombrar proyecto"
        label="Nombre del proyecto"
        value={name}
        maxLength={SITE.ai.work.projectNameLength}
        onSave={onRename}
      />

      <ConfirmDialog
        open={dialog === "delete"}
        onOpenChange={(open) => !open && close()}
        title="¿Eliminar proyecto?"
        confirmLabel="Eliminar"
        onConfirm={onDelete}
      >
        “{name}” y sus conversaciones se borrarán de May-O. La carpeta y sus
        archivos se quedan en tu equipo.
      </ConfirmDialog>
    </>
  )
}
