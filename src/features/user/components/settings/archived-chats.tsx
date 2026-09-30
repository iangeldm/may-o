"use client"

import { useState } from "react"
import Link from "next/link"
import { ArchiveRestoreIcon, Trash2Icon } from "lucide-react"
import { ConfirmDialog } from "@/components/confirm-dialog"
import { FormMessage } from "@/components/form/form-message"
import { SITE } from "@/config/site"
import { archiveChat } from "@/features/chat/actions/archive-chat"
import { deleteChat } from "@/features/chat/actions/delete-chat"
import { getArchivedChats } from "@/features/chat/actions/get-archived-chats"
import { useActionData } from "@/hooks/use-action-data"
import { formatShortDate } from "@/libs/format"
import { TabEmpty, TabLoading } from "./tab-status"

const ACTION =
  "grid size-8 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-background hover:text-foreground disabled:opacity-50"

/** Las conversaciones archivadas: abrirlas, devolverlas al sidebar o borrarlas. */
export function ArchivedChats() {
  const { data: chats, failed, setData } = useActionData(getArchivedChats)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [error, setError] = useState("")
  const [deleting, setDeleting] = useState<{ id: string; title: string }>()

  async function run(id: string, action: () => Promise<{ error?: string }>) {
    setBusyId(id)
    const result = await action()
    setBusyId(null)
    setError(result.error ?? "")
    if (!result.error) setData((chats ?? []).filter((chat) => chat.id !== id))
  }

  if (failed) {
    return (
      <FormMessage
        result={{
          error: "No pudimos cargar las archivadas. Cierra y vuelve a abrir."
        }}
      />
    )
  }
  if (chats === null) return <TabLoading />
  if (chats.length === 0) {
    return (
      <TabEmpty>
        No tienes conversaciones archivadas. Archiva una desde su menú “⋯”.
      </TabEmpty>
    )
  }

  return (
    <>
      <ul className="flex flex-col gap-1 rounded-xl bg-sidebar p-1.5">
        {chats.map((chat) => (
          <li
            key={chat.id}
            className="flex items-center gap-2 rounded-lg py-1 pr-1 pl-3 hover:bg-muted"
          >
            <Link
              href={`${SITE.routes.chat}/${chat.id}`}
              className="min-w-0 flex-1 truncate text-sm hover:underline"
            >
              {chat.title}
            </Link>
            <time
              suppressHydrationWarning
              dateTime={chat.archivedAt}
              className="shrink-0 text-xs text-muted-foreground tabular-nums"
            >
              {formatShortDate(chat.archivedAt)}
            </time>
            <button
              type="button"
              aria-label={`Desarchivar “${chat.title}”`}
              title="Desarchivar"
              disabled={busyId === chat.id}
              onClick={() => run(chat.id, () => archiveChat(chat.id, false))}
              className={ACTION}
            >
              <ArchiveRestoreIcon className="size-4" />
            </button>
            <button
              type="button"
              aria-label={`Eliminar “${chat.title}”`}
              title="Eliminar para siempre"
              disabled={busyId === chat.id}
              onClick={() => setDeleting(chat)}
              className={`${ACTION} hover:text-destructive`}
            >
              <Trash2Icon className="size-4" />
            </button>
          </li>
        ))}
      </ul>
      <FormMessage result={{ error }} />

      <ConfirmDialog
        open={Boolean(deleting)}
        onOpenChange={(open) => !open && setDeleting(undefined)}
        title="¿Eliminar conversación?"
        confirmLabel="Eliminar"
        busy={busyId !== null}
        onConfirm={async () => {
          if (!deleting) return
          await run(deleting.id, () => deleteChat(deleting.id))
          setDeleting(undefined)
        }}
      >
        “{deleting?.title}” y sus archivos se borrarán para siempre.
      </ConfirmDialog>
    </>
  )
}
