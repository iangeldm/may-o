import Link from "next/link"
import { FolderIcon, MenuIcon, SquarePenIcon } from "lucide-react"
import { SITE } from "@/config/site"
import { buildTitle } from "../../libs/messages"
import type { ChatMessage, ChatProject } from "../../types"
import { ChatMenu } from "../sidebar/chat-menu"
import { ContextMeter } from "./context-meter"
import { ProjectSelect } from "./project-select"

interface ConversationHeaderProps {
  chatId: string
  /** `undefined` mientras la conversación no existe. */
  title?: string
  /** Si la conversación está en un proyecto, se muestra antes del título. */
  project: ChatProject | null
  projects: ChatProject[]
  onMoveToProject: (projectId: string | null) => Promise<string | undefined>
  messages: ChatMessage[]
  maxTokens: number
  onRename: (title: string) => Promise<string | undefined>
  onDelete: () => Promise<string | undefined>
  onOpenSidebar: () => void
  onNewChat: () => void
}

/**
 * Barra superior: proyecto, título, menú "⋯" y contador. En móvil, menú y
 * nueva conversación. El proyecto se puede cambiar cuando la conversación
 * ya tiene una respuesta (antes aún no existe).
 */
export function ConversationHeader({
  chatId,
  title,
  project,
  projects,
  onMoveToProject,
  messages,
  maxTokens,
  onRename,
  onDelete,
  onOpenSidebar,
  onNewChat
}: ConversationHeaderProps) {
  const canMove = Boolean(title) && messages.some((m) => m.role === "assistant")

  return (
    <header className="flex h-14 shrink-0 items-center justify-between gap-2 px-3 md:px-6">
      <button
        type="button"
        onClick={onOpenSidebar}
        aria-label="Abrir menú"
        className="rounded-md p-2 text-muted-foreground hover:bg-muted hover:text-foreground md:hidden"
      >
        <MenuIcon className="size-5" />
      </button>

      <div className="flex min-w-0 flex-1 items-center gap-1">
        {canMove ? (
          <ProjectSelect
            project={project}
            projects={projects}
            onChange={onMoveToProject}
          />
        ) : (
          project && (
            <Link
              href={`${SITE.routes.projects}/${project.id}`}
              className="flex max-w-44 min-w-0 shrink-0 items-center gap-1.5 rounded-md px-2 py-1 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              <FolderIcon className="size-4 shrink-0" />
              <span className="truncate">{project.name}</span>
            </Link>
          )
        )}
        <span
          aria-hidden
          className={canMove || project ? "text-muted-foreground/60" : "hidden"}
        >
          /
        </span>
        <p className="min-w-0 truncate text-sm font-medium">
          {title ?? (messages.length > 0 ? buildTitle(messages[0]) : "")}
        </p>
        {title && (
          <ChatMenu
            chatId={chatId}
            title={title}
            projectId={project?.id ?? null}
            onRename={onRename}
            onDelete={onDelete}
            triggerClassName="shrink-0 hover:bg-muted aria-expanded:bg-muted"
          />
        )}
      </div>

      {messages.length > 0 && (
        <ContextMeter
          messages={messages}
          maxTokens={maxTokens}
        />
      )}

      <Link
        href={SITE.routes.chat}
        onClick={onNewChat}
        aria-label="Nueva conversación"
        className="rounded-md p-2 text-muted-foreground hover:bg-muted hover:text-foreground md:hidden"
      >
        <SquarePenIcon className="size-5" />
      </Link>
    </header>
  )
}
