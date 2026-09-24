"use client"

import Link from "next/link"
import {
  ChevronRightIcon,
  FolderIcon,
  FolderOpenIcon,
  PlusIcon
} from "lucide-react"
import { SITE } from "@/config/site"
import type { ChatDrag } from "../../hooks/use-chat-drag"
import type { ChatProject, ChatSummary } from "../../types"
import { ProjectMenu } from "./project-menu"
import { SidebarChatRow } from "./sidebar-chat-row"

interface SidebarProjectProps {
  project: ChatProject
  /** Las conversaciones de este proyecto. */
  chats: ChatSummary[]
  activeChatId?: string
  /** La página del proyecto está abierta. */
  active: boolean
  expanded: boolean
  onToggle: () => void
  drag: ChatDrag
  onNavigate: () => void
  onRenameChat: (id: string, title: string) => Promise<string | undefined>
  onDeleteChat: (id: string) => Promise<string | undefined>
  onRename: (name: string) => Promise<string | undefined>
  onDelete: () => Promise<string | undefined>
}

/**
 * Un proyecto en el sidebar, como rama. La carpeta se vuelve flecha al pasar
 * el mouse y muestra u oculta sus conversaciones; "+" abre una nueva dentro
 * del proyecto y "⋯" lo renombra o lo borra. Recibe las conversaciones que
 * se sueltan encima.
 */
export function SidebarProject({
  project,
  chats,
  activeChatId,
  active,
  expanded,
  onToggle,
  drag,
  onNavigate,
  onRenameChat,
  onDeleteChat,
  onRename,
  onDelete
}: SidebarProjectProps) {
  const over = drag.isOver(project.id)
  const Folder = over || expanded ? FolderOpenIcon : FolderIcon

  return (
    <li {...drag.dropTarget(project.id)}>
      <div
        className={`group flex h-9 items-center rounded-lg pr-1 transition-colors ${rowTone(active, over, drag.draggedId !== null)}`}
      >
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={expanded}
          aria-label={`${expanded ? "Ocultar" : "Mostrar"} conversaciones de “${project.name}”`}
          className="relative ml-1.5 grid size-6 shrink-0 place-items-center rounded-md hover:bg-background"
        >
          <Folder className="size-4 transition-opacity group-focus-within:opacity-0 group-hover:opacity-0" />
          <ChevronRightIcon
            className={`absolute size-3.5 opacity-0 transition duration-200 ease-out group-focus-within:opacity-100 group-hover:opacity-100 ${expanded ? "rotate-90" : ""}`}
          />
        </button>
        <Link
          href={`${SITE.routes.projects}/${project.id}`}
          onClick={onNavigate}
          aria-current={active ? "page" : undefined}
          className="flex h-full min-w-0 flex-1 items-center pl-2 text-sm"
        >
          <span className="truncate">{project.name}</span>
        </Link>
        <div className="flex shrink-0 items-center transition-opacity focus-within:opacity-100 has-aria-expanded:opacity-100 md:opacity-0 md:group-hover:opacity-100">
          <Link
            href={{
              pathname: SITE.routes.chat,
              query: { project: project.id }
            }}
            onClick={onNavigate}
            aria-label={`Nueva conversación en “${project.name}”`}
            className="grid size-6 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-background hover:text-foreground"
          >
            <PlusIcon className="size-3.5" />
          </Link>
          <ProjectMenu
            name={project.name}
            onRename={onRename}
            onDelete={onDelete}
          />
        </div>
      </div>

      {expanded && chats.length > 0 && (
        <ul className="mt-0.5 flex flex-col gap-0.5 pl-5">
          {chats.map((chat) => (
            <SidebarChatRow
              key={chat.id}
              chat={chat}
              active={chat.id === activeChatId}
              dragging={drag.draggedId === chat.id}
              dragProps={drag.draggable(chat.id)}
              onNavigate={onNavigate}
              onRename={(title) => onRenameChat(chat.id, title)}
              onDelete={() => onDeleteChat(chat.id)}
            />
          ))}
        </ul>
      )}
    </li>
  )
}

function rowTone(active: boolean, over: boolean, dragging: boolean) {
  if (over) return "bg-background font-medium text-foreground shadow-sm"
  if (active) return "bg-muted font-medium text-foreground"
  if (dragging) return "bg-muted/60 text-foreground"
  return "text-muted-foreground hover:bg-muted hover:text-foreground"
}
