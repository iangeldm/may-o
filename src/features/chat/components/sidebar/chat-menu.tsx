"use client"

import { useState } from "react"
import {
  EllipsisIcon,
  FolderInputIcon,
  PencilIcon,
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
import { MoveChatDialog } from "./move-chat-dialog"

interface ChatMenuProps {
  chatId: string
  title: string
  /** El proyecto de la conversación, si tiene. */
  projectId: string | null
  /** Devuelve el error, si hubo. */
  onRename: (title: string) => Promise<string | undefined>
  onDelete: () => Promise<string | undefined>
  triggerClassName?: string
}

/** Menú "⋯" de una conversación: Renombrar, Mover a proyecto y Eliminar. */
export function ChatMenu({
  chatId,
  title,
  projectId,
  onRename,
  onDelete,
  triggerClassName = ""
}: ChatMenuProps) {
  const [dialog, setDialog] = useState<"rename" | "move" | "delete" | null>(
    null
  )
  const [error, setError] = useState("")
  const [deleting, setDeleting] = useState(false)

  async function remove() {
    setDeleting(true)
    const failure = await onDelete()
    setDeleting(false)
    if (failure) return setError(failure)
    setDialog(null)
  }

  function close() {
    setError("")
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
          <DropdownMenuItem onSelect={() => setDialog("rename")}>
            <PencilIcon />
            Renombrar
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => setDialog("move")}>
            <FolderInputIcon />
            Mover a proyecto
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

      {dialog === "move" && (
        <MoveChatDialog
          chatId={chatId}
          projectId={projectId}
          open
          onOpenChange={(isOpen) => !isOpen && close()}
        />
      )}

      <RenameDialog
        open={dialog === "rename"}
        onOpenChange={(open) => !open && close()}
        title="Renombrar conversación"
        label="Nombre de la conversación"
        value={title}
        maxLength={SITE.limits.chat.renameLength}
        onSave={onRename}
      />

      <ConfirmDialog
        open={dialog === "delete"}
        onOpenChange={(open) => !open && close()}
        title="¿Eliminar conversación?"
        confirmLabel="Eliminar"
        onConfirm={remove}
        busy={deleting}
        error={error}
      >
        “{title}” y sus archivos se borrarán para siempre.
      </ConfirmDialog>
    </>
  )
}
