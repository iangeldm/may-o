"use client"

import Link from "next/link"
import { LayoutGridIcon, PlusIcon } from "lucide-react"
import { SITE } from "@/config/site"
import type { ChatDrag } from "../../hooks/use-chat-drag"
import type { ExpandedProjects } from "../../hooks/use-expanded-projects"
import type { ChatProject, ChatSummary } from "../../types"
import { SidebarProject } from "./sidebar-project"
import { SidebarSection } from "./sidebar-section"

interface SidebarProjectsProps {
  projects: ChatProject[]
  chats: ChatSummary[]
  activeChatId?: string
  /** El proyecto cuya página está abierta. */
  pageProjectId?: string
  expanded: ExpandedProjects
  drag: ChatDrag
  onNavigate: () => void
  onRenameChat: (id: string, title: string) => Promise<string | undefined>
  onDeleteChat: (id: string) => Promise<string | undefined>
  onRenameProject: (id: string, name: string) => Promise<string | undefined>
  onDeleteProject: (id: string) => Promise<string | undefined>
}

const ACTION =
  "grid size-6 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"

/**
 * "Tus proyectos": cada proyecto con su rama de conversaciones. Sin
 * proyectos no ocupa lugar (se crean desde "Proyectos" arriba).
 */
export function SidebarProjects({
  projects,
  chats,
  activeChatId,
  pageProjectId,
  expanded,
  drag,
  onNavigate,
  onRenameChat,
  onDeleteChat,
  onRenameProject,
  onDeleteProject
}: SidebarProjectsProps) {
  if (projects.length === 0) return null

  return (
    <SidebarSection
      title="Tus proyectos"
      actions={
        <>
          <Link
            href={SITE.routes.projects}
            onClick={onNavigate}
            aria-label="Ver todos los proyectos"
            className={ACTION}
          >
            <LayoutGridIcon className="size-3.5" />
          </Link>
          <Link
            href={{ pathname: SITE.routes.projects, query: { new: "1" } }}
            onClick={onNavigate}
            aria-label="Nuevo proyecto"
            className={ACTION}
          >
            <PlusIcon className="size-3.5" />
          </Link>
        </>
      }
    >
      <ul className="flex flex-col gap-0.5">
        {projects.map((project) => (
          <SidebarProject
            key={project.id}
            project={project}
            chats={chats.filter((chat) => chat.project?.id === project.id)}
            activeChatId={activeChatId}
            active={project.id === pageProjectId}
            expanded={expanded.isOpen(project.id)}
            onToggle={() => expanded.toggle(project.id)}
            drag={drag}
            onNavigate={onNavigate}
            onRenameChat={onRenameChat}
            onDeleteChat={onDeleteChat}
            onRename={(name) => onRenameProject(project.id, name)}
            onDelete={() => onDeleteProject(project.id)}
          />
        ))}
      </ul>
    </SidebarSection>
  )
}
