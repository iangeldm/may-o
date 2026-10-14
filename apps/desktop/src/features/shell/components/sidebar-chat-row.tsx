"use client"

import Link from "next/link"
import { SITE } from "@/config/site"
import type { ChatDrag } from "../hooks/use-chat-drag"
import type { ChatActions, ChatSummary } from "../types"
import { ChatMenu } from "./chat-menu"

interface SidebarChatRowProps {
  chat: ChatSummary
  /** La conversación abierta (se resalta). */
  activeId: string | undefined
  /** Para arrastrarla a un proyecto (de `useChatDrag`). */
  drag: ChatDrag
  onNavigate: () => void
  actions: ChatActions
}

export function SidebarChatRow({
  chat,
  activeId,
  drag,
  onNavigate,
  actions
}: SidebarChatRowProps) {
  const active = chat.id === activeId
  const dragging = drag.draggedId === chat.id

  return (
    <li
      className={`group relative transition-opacity ${dragging ? "opacity-40" : ""}`}
    >
      <Link
        href={`${SITE.routes.chat}/${chat.id}`}
        onClick={onNavigate}
        {...drag.draggable(chat.id)}
        aria-current={active ? "page" : undefined}
        className={`flex items-center gap-2 rounded-lg py-1.5 pr-9 pl-2.5 text-sm transition-colors ${
          active
            ? "bg-muted font-medium text-foreground"
            : "text-muted-foreground hover:bg-muted hover:text-foreground"
        }`}
      >
        <span className="truncate">{chat.title}</span>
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
