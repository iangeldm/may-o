"use client"

import type { DragEvent } from "react"
import Link from "next/link"
import { SITE } from "@/config/site"
import type { ChatActions, ChatSummary } from "../types"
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
  dragging: boolean
  dragProps: DragProps
  onNavigate: () => void
  actions: ChatActions
}

export function SidebarChatRow({
  chat,
  active,
  dragging,
  dragProps,
  onNavigate,
  actions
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
          chat={chat}
          actions={actions}
        />
      </div>
    </li>
  )
}
