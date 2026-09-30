"use client"

import { useState } from "react"
import {
  ArchiveIcon,
  EllipsisIcon,
  FolderInputIcon,
  PencilIcon,
  PinIcon,
  PinOffIcon,
  Share2Icon,
  Trash2Icon
} from "lucide-react"
import { ConfirmDialog } from "@/components/confirm-dialog"
import { RenameDialog } from "@/components/rename-dialog"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from "@/components/ui/dropdown-menu"
import { SITE } from "@/config/site"
import type { ChatActions, ChatSummary } from "../types"
import { MoveChatDialog } from "./move-chat-dialog"
import { ShareDialog } from "./share-dialog"

/** Menú "⋯" de una conversación: fijar, compartir, renombrar, mover, archivar y eliminar. */
export function ChatMenu({
  chat,
  actions,
  triggerClassName = ""
}: {
  chat: ChatSummary
  actions: ChatActions
  triggerClassName?: string
}) {
  const { id, title } = chat
  const [dialog, setDialog] = useState<
    "rename" | "move" | "share" | "delete" | null
  >(null)
  const [error, setError] = useState("")
  const [deleting, setDeleting] = useState(false)

  async function remove() {
    setDeleting(true)
    const failure = await actions.remove(id)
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
          <DropdownMenuItem onSelect={() => actions.pin(id, !chat.pinned)}>
            {chat.pinned ? <PinOffIcon /> : <PinIcon />}
            {chat.pinned ? "Desfijar" : "Fijar"}
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => setDialog("share")}>
            <Share2Icon />
            Compartir
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => setDialog("rename")}>
            <PencilIcon />
            Renombrar
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => setDialog("move")}>
            <FolderInputIcon />
            Mover a proyecto
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => actions.archive(id)}>
            <ArchiveIcon />
            Archivar
          </DropdownMenuItem>
          <DropdownMenuSeparator />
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
          chatId={id}
          projectId={chat.project?.id ?? null}
          open
          onOpenChange={(isOpen) => !isOpen && close()}
        />
      )}

      {dialog === "share" && (
        <ShareDialog
          chatId={id}
          title={title}
          onClose={close}
        />
      )}

      <RenameDialog
        open={dialog === "rename"}
        onOpenChange={(open) => !open && close()}
        title="Renombrar conversación"
        label="Nombre de la conversación"
        value={title}
        maxLength={SITE.limits.chat.renameLength}
        onSave={(name) => actions.rename(id, name)}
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
