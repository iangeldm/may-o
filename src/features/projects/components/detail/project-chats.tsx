import Link from "next/link"
import { MessageSquareIcon } from "lucide-react"
import { SITE } from "@/config/site"
import { formatRelativeDate } from "@/libs/format"
import type { ProjectChat } from "../../types"

/** Las conversaciones del proyecto, de la más reciente a la más vieja. */
export function ProjectChats({ chats }: { chats: ProjectChat[] }) {
  if (chats.length === 0) {
    return (
      <p className="rounded-2xl bg-sidebar px-4 py-6 text-center text-sm text-muted-foreground">
        Aún no hay conversaciones. La primera empieza arriba.
      </p>
    )
  }

  return (
    <ul className="flex flex-col gap-0.5">
      {chats.map((chat) => (
        <li key={chat.id}>
          <Link
            href={`${SITE.routes.chat}/${chat.id}`}
            className="flex items-center gap-3 rounded-xl px-3 py-3 transition-colors hover:bg-muted"
          >
            <MessageSquareIcon className="size-4 shrink-0 text-muted-foreground" />
            <span className="min-w-0 flex-1 truncate text-sm font-medium">
              {chat.title}
            </span>
            <span className="shrink-0 text-xs text-muted-foreground">
              {formatRelativeDate(chat.updatedAt)}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  )
}
