"use client"

import type { DragEvent } from "react"
import Link from "next/link"
import { SITE } from "@/config/site"
import type { ChatSummary } from "../../types"
import { ChatMenu } from "./chat-menu"

/** Lo que hace arrastrable una conversación (de `useChatDrag`). */
interface DragProps {
  draggable: boolean
  onDragStart: (event: DragEvent) => void
  onDragEnd: () => void
}

interface SidebarChatRowProps {
  chat: ChatSummary
  active: boolean
  /** Se está arrastrando esta conversación. */
  dragging: boolean
  dragProps: DragProps
  onNavigate: () => void
  /** Devuelven el error, si hubo. */
  onRename: (title: string) => Promise<string | undefined>
  onDelete: () => Promise<string | undefined>
}

/** Una conversación del sidebar: enlace arrastrable y su menú "⋯". */
export function SidebarChatRow({
  chat,
  active,
  dragging,
  dragProps,
  onNavigate,
  onRename,
  onDelete
}: SidebarChatRowProps) {
  return (
    <li
      className={`group relative transition-opacity ${dragging ? "opacity-40" : ""}`}
    >
      <Link
        href={`${SITE.routes.chat}/${chat.id}`}
        onClick={onNavigate}
        {...dragProps}
        aria-current={active ? "page" : undefined}
        className={`block truncate rounded-lg py-2 pr-9 pl-2.5 text-sm transition-colors ${
          active
            ? "bg-muted font-medium text-foreground"
            : "text-muted-foreground hover:bg-muted hover:text-foreground"
        }`}
      >
        {chat.title}
      </Link>
      <div className="absolute top-1/2 right-1.5 -translate-y-1/2 transition-opacity focus-within:opacity-100 has-aria-expanded:opacity-100 md:opacity-0 md:group-hover:opacity-100">
        <ChatMenu
          chatId={chat.id}
          title={chat.title}
          projectId={chat.project?.id ?? null}
          onRename={onRename}
          onDelete={onDelete}
        />
      </div>
    </li>
  )
}
