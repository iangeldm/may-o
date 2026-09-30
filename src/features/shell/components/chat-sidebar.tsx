"use client"

import { type ReactNode, useState } from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { XIcon } from "lucide-react"
import { SITE } from "@/config/site"
import { useChatDrag } from "../hooks/use-chat-drag"
import { useExpandedProjects } from "../hooks/use-expanded-projects"
import type {
  ChatActions,
  ChatProject,
  ChatSummary,
  ProjectActions
} from "../types"
import { SidebarChatRow } from "./sidebar-chat-row"
import { SidebarNav } from "./sidebar-nav"
import { SidebarProjects } from "./sidebar-projects"
import { SidebarSection } from "./sidebar-section"

interface ChatSidebarProps {
  chats: ChatSummary[]
  projects: ChatProject[]
  activeId?: string
  open: boolean
  onClose: () => void
  onNewChat: () => void
  onSearch: () => void
  chatActions: ChatActions
  projectActions: ProjectActions
  footer: ReactNode
}

/**
 * Una conversación se arrastra a un proyecto, o a "Recientes" para sacarla. En
 * móvil se abre encima.
 */
export function ChatSidebar({
  chats,
  projects,
  activeId,
  open,
  onClose,
  onNewChat,
  onSearch,
  chatActions,
  projectActions,
  footer
}: ChatSidebarProps) {
  const pathname = usePathname()
  const pageProjectId = projects.find(
    (project) => pathname === `${SITE.routes.projects}/${project.id}`
  )?.id
  const activeProjectId = chats.find((chat) => chat.id === activeId)?.project
    ?.id
  const expanded = useExpandedProjects(activeProjectId ?? pageProjectId ?? null)
  const [moveError, setMoveError] = useState("")

  const drag = useChatDrag(async (chatId, projectId) => {
    const chat = chats.find((item) => item.id === chatId)
    if (!chat || (chat.project?.id ?? null) === projectId) return
    if (projectId) expanded.expand(projectId)
    setMoveError((await chatActions.move(chatId, projectId)) ?? "")
  })

  // Las fijadas van en su propia sección, no se repiten en las demás.
  const pinnedChats = chats.filter((chat) => chat.pinned)
  const otherChats = chats.filter((chat) => !chat.pinned)
  const projectIds = new Set(projects.map((project) => project.id))
  const looseChats = otherChats.filter(
    (chat) => !chat.project || !projectIds.has(chat.project.id)
  )
  const draggedChat = chats.find((chat) => chat.id === drag.draggedId)
  const canLeaveProject = Boolean(
    draggedChat?.project && projectIds.has(draggedChat.project.id)
  )

  return (
    <>
      {open && (
        <div
          aria-hidden
          onClick={onClose}
          className="fixed inset-0 z-30 bg-black/40 md:hidden"
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-72 flex-col bg-sidebar transition-transform duration-200 ease-out md:static md:translate-x-0 ${
          open ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex h-14 shrink-0 items-center justify-between pr-3 pl-5">
          <Link
            href={SITE.routes.home}
            className="font-heading text-xl font-semibold tracking-tight"
          >
            {SITE.brand.name}
          </Link>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar menú"
            className="rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground md:hidden"
          >
            <XIcon className="size-5" />
          </button>
        </div>

        <SidebarNav
          onNewChat={onNewChat}
          onSearch={onSearch}
          onNavigate={onClose}
        />

        <div className="mt-5 flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto [mask-image:linear-gradient(to_bottom,black_calc(100%-2rem),transparent)] px-3 pb-6">
          {pinnedChats.length > 0 && (
            <SidebarSection title="Fijadas">
              <ul className="flex flex-col gap-0.5">
                {pinnedChats.map((chat) => (
                  <SidebarChatRow
                    key={chat.id}
                    chat={chat}
                    active={chat.id === activeId}
                    dragging={drag.draggedId === chat.id}
                    dragProps={drag.draggable(chat.id)}
                    onNavigate={onClose}
                    actions={chatActions}
                  />
                ))}
              </ul>
            </SidebarSection>
          )}

          <SidebarProjects
            projects={projects}
            chats={otherChats}
            activeChatId={activeId}
            pageProjectId={pageProjectId}
            expanded={expanded}
            drag={drag}
            onNavigate={onClose}
            chatActions={chatActions}
            projectActions={projectActions}
          />

          {(looseChats.length > 0 || canLeaveProject) && (
            <div
              {...drag.dropTarget(null)}
              className={`-mx-1 rounded-xl px-1 transition-colors ${
                canLeaveProject && drag.isOver(null) ? "bg-muted/60" : ""
              }`}
            >
              <SidebarSection title="Recientes">
                {canLeaveProject && (
                  <p className="px-2.5 pb-2 text-xs text-muted-foreground">
                    Suelta aquí para sacarla del proyecto
                  </p>
                )}
                {moveError && (
                  <p
                    role="alert"
                    className="mb-2 rounded-lg bg-destructive/10 px-2.5 py-2 text-xs font-medium text-destructive"
                  >
                    {moveError}
                  </p>
                )}
                <ul className="flex flex-col gap-0.5">
                  {looseChats.map((chat) => (
                    <SidebarChatRow
                      key={chat.id}
                      chat={chat}
                      active={chat.id === activeId}
                      dragging={drag.draggedId === chat.id}
                      dragProps={drag.draggable(chat.id)}
                      onNavigate={onClose}
                      actions={chatActions}
                    />
                  ))}
                </ul>
              </SidebarSection>
            </div>
          )}
        </div>

        <div className="shrink-0 px-3 pt-1 pb-3">{footer}</div>
      </aside>
    </>
  )
}
