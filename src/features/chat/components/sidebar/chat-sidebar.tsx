"use client"

import type { ReactNode } from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { PlusIcon, SwordsIcon, XIcon } from "lucide-react"
import { SITE } from "@/config/site"
import type { ChatSummary } from "../../types"
import { ChatMenu } from "./chat-menu"

interface ChatSidebarProps {
  chats: ChatSummary[]
  activeId?: string
  open: boolean
  onClose: () => void
  onNewChat: () => void
  /** Devuelven el error, si hubo. */
  onRename: (id: string, title: string) => Promise<string | undefined>
  onDelete: (id: string) => Promise<string | undefined>
  footer: ReactNode
}

/** Panel de conversaciones. Fijo en escritorio; en móvil se abre encima. */
export function ChatSidebar({
  chats,
  activeId,
  open,
  onClose,
  onNewChat,
  onRename,
  onDelete,
  footer
}: ChatSidebarProps) {
  const inBattle = usePathname() === SITE.routes.battle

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
        <div className="flex items-center justify-between px-5 pt-5 pb-4">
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

        <div className="px-3">
          <Link
            href={SITE.routes.chat}
            onClick={onNewChat}
            className="flex w-full items-center gap-2 rounded-lg bg-background px-3 py-2.5 text-sm font-medium shadow-xs transition-colors hover:bg-muted"
          >
            <PlusIcon className="size-4" />
            Nueva conversación
          </Link>
          <Link
            href={SITE.routes.battle}
            onClick={onClose}
            aria-current={inBattle ? "page" : undefined}
            className={`mt-1 flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
              inBattle
                ? "bg-muted text-foreground"
                : "text-muted-foreground hover:bg-muted hover:text-foreground"
            }`}
          >
            <SwordsIcon className="size-4" />
            Batalla de modelos
          </Link>
        </div>

        <nav
          aria-label="Conversaciones"
          className="mt-6 min-h-0 flex-1 overflow-y-auto px-3"
        >
          <p className="flex justify-between px-3 pb-2 text-xs font-medium text-muted-foreground">
            Conversaciones
            {chats.length > 0 && (
              <span className="tabular-nums">{chats.length}</span>
            )}
          </p>

          <ul className="flex flex-col gap-0.5">
            {chats.map((chat) => {
              const active = chat.id === activeId

              return (
                <li
                  key={chat.id}
                  className="group relative"
                >
                  <Link
                    href={`${SITE.routes.chat}/${chat.id}`}
                    onClick={onClose}
                    aria-current={active ? "page" : undefined}
                    className={`block truncate rounded-lg py-2 pr-9 pl-3 text-sm transition-colors ${
                      active
                        ? "bg-muted font-medium text-foreground"
                        : "text-muted-foreground hover:bg-muted hover:text-foreground"
                    }`}
                  >
                    {chat.title}
                  </Link>
                  <div className="absolute top-1/2 right-1.5 -translate-y-1/2 transition-opacity focus-within:opacity-100 has-aria-expanded:opacity-100 md:opacity-0 md:group-hover:opacity-100">
                    <ChatMenu
                      title={chat.title}
                      onRename={(title) => onRename(chat.id, title)}
                      onDelete={() => onDelete(chat.id)}
                    />
                  </div>
                </li>
              )
            })}
          </ul>

          {chats.length === 0 && (
            <p className="px-3 pt-1 text-sm leading-relaxed text-muted-foreground">
              Tus conversaciones aparecerán aquí.
            </p>
          )}
        </nav>

        <div className="p-3">{footer}</div>
      </aside>
    </>
  )
}
