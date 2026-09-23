import Link from "next/link"
import { MenuIcon, SquarePenIcon } from "lucide-react"
import { SITE } from "@/config/site"
import { buildTitle } from "../../libs/messages"
import type { ChatMessage } from "../../types"
import { ChatMenu } from "../sidebar/chat-menu"
import { ContextMeter } from "./context-meter"

interface ConversationHeaderProps {
  /** `undefined` mientras la conversación no existe. */
  title?: string
  messages: ChatMessage[]
  maxTokens: number
  onRename: (title: string) => Promise<string | undefined>
  onDelete: () => Promise<string | undefined>
  onOpenSidebar: () => void
  onNewChat: () => void
}

/** Barra superior: título, menú "⋯" y contador. En móvil, menú y nueva conversación. */
export function ConversationHeader({
  title,
  messages,
  maxTokens,
  onRename,
  onDelete,
  onOpenSidebar,
  onNewChat
}: ConversationHeaderProps) {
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
        <p className="min-w-0 truncate text-sm font-medium">
          {title ?? (messages.length > 0 ? buildTitle(messages[0]) : "")}
        </p>
        {title && (
          <ChatMenu
            title={title}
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
