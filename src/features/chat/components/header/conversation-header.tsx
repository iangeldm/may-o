import Link from "next/link"
import { FolderIcon, MenuIcon, SquarePenIcon } from "lucide-react"
import { SITE } from "@/config/site"
import { ChatMenu, type ChatProject, type Shell } from "@/features/shell"
import { buildTitle } from "../../libs/messages"
import type { ChatMessage } from "../../types"
import { ContextMeter } from "./context-meter"
import { ProjectSelect } from "./project-select"

interface ConversationHeaderProps {
  chatId: string
  /** El marco: la lista de chats (título, renombrar, borrar) y los proyectos. */
  frame: Shell
  project: ChatProject | null
  messages: ChatMessage[]
  maxTokens: number
  onNewChat: () => void
}

/**
 * El proyecto se puede cambiar cuando la conversación ya tiene respuesta (antes
 * no existe).
 */
export function ConversationHeader({
  chatId,
  frame,
  project,
  messages,
  maxTokens,
  onNewChat
}: ConversationHeaderProps) {
  // `undefined` mientras la conversación no existe.
  const title = frame.chats.find((chat) => chat.id === chatId)?.title
  const canMove = Boolean(title) && messages.some((m) => m.role === "assistant")

  return (
    <header className="flex h-14 shrink-0 items-center justify-between gap-2 px-3 md:px-6">
      <button
        type="button"
        onClick={frame.openSidebar}
        aria-label="Abrir menú"
        className="rounded-md p-2 text-muted-foreground hover:bg-muted hover:text-foreground md:hidden"
      >
        <MenuIcon className="size-5" />
      </button>

      <div className="flex min-w-0 flex-1 items-center gap-1">
        {canMove ? (
          <ProjectSelect
            project={project}
            projects={frame.projects}
            onChange={(projectId) => frame.moveChat(chatId, projectId)}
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
            onRename={(name) => frame.rename(chatId, name)}
            onDelete={() => frame.remove(chatId)}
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
