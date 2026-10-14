"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { ArchiveIcon, LoaderCircleIcon, MessageSquareIcon } from "lucide-react"
import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList
} from "@/components/ui/command"
import { SITE } from "@/config/site"
import { useChatSearch } from "../hooks/use-chat-search"
import { searchSnippet } from "../libs/search-snippet"
import type { ChatSummary } from "../types"

interface SearchDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Las del sidebar: se muestran antes de escribir. */
  recentChats: ChatSummary[]
}

/** Buscador de conversaciones (Ctrl + K): por título y por lo que se dijo. */
export function SearchDialog({
  open,
  onOpenChange,
  recentChats
}: SearchDialogProps) {
  const router = useRouter()
  const [query, setQuery] = useState("")
  const { results, failed } = useChatSearch(query)
  const searching = query.trim() !== ""

  function openChat(id: string) {
    onOpenChange(false)
    setQuery("")
    router.push(`${SITE.routes.chat}/${id}`)
  }

  return (
    <CommandDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Buscar conversaciones"
      description="Busca por título o por lo que se dijo en ellas."
      className="rounded-2xl! shadow-lg sm:max-w-xl"
    >
      {/* Los resultados ya vienen filtrados del servidor. */}
      <Command
        shouldFilter={false}
        className="rounded-2xl!"
      >
        <CommandInput
          value={query}
          onValueChange={setQuery}
          placeholder="Buscar conversaciones…"
          maxLength={SITE.limits.chat.searchLength}
        />
        <CommandList className="max-h-[min(60vh,26rem)]">
          {searching && results === null && (
            <div className="flex items-center justify-center gap-2 py-8 text-sm text-muted-foreground">
              <LoaderCircleIcon className="size-4 animate-spin" />
              Buscando…
            </div>
          )}

          {searching && results?.length === 0 && (
            <CommandEmpty>
              {failed
                ? "No pudimos buscar. Intenta de nuevo."
                : "Ninguna conversación coincide."}
            </CommandEmpty>
          )}

          {searching && results && results.length > 0 && (
            <CommandGroup heading="Resultados">
              {results.map((chat) => (
                <CommandItem
                  key={chat.id}
                  value={chat.id}
                  onSelect={() => openChat(chat.id)}
                  className="items-start gap-3 py-2.5 [&>svg:last-child]:hidden"
                >
                  {chat.archived ? (
                    <ArchiveIcon className="mt-0.5 text-muted-foreground" />
                  ) : (
                    <MessageSquareIcon className="mt-0.5 text-muted-foreground" />
                  )}
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="truncate font-medium">{chat.title}</span>
                    {chat.snippet && (
                      <Snippet
                        text={chat.snippet}
                        query={query}
                      />
                    )}
                  </span>
                  {(chat.projectName || chat.archived) && (
                    <span className="mt-0.5 shrink-0 text-xs text-muted-foreground">
                      {chat.archived ? "Archivada" : chat.projectName}
                    </span>
                  )}
                </CommandItem>
              ))}
            </CommandGroup>
          )}

          {!searching && recentChats.length > 0 && (
            <CommandGroup heading="Recientes">
              {recentChats.slice(0, 8).map((chat) => (
                <CommandItem
                  key={chat.id}
                  value={chat.id}
                  onSelect={() => openChat(chat.id)}
                  className="gap-3 py-2 [&>svg:last-child]:hidden"
                >
                  <MessageSquareIcon className="text-muted-foreground" />
                  <span className="truncate">{chat.title}</span>
                  {chat.project && (
                    <span className="ml-auto shrink-0 text-xs text-muted-foreground">
                      {chat.project.name}
                    </span>
                  )}
                </CommandItem>
              ))}
            </CommandGroup>
          )}
        </CommandList>
      </Command>
    </CommandDialog>
  )
}

/** El pedazo del mensaje que coincide, con lo buscado resaltado. */
function Snippet({ text, query }: { text: string; query: string }) {
  const { before, match, after } = searchSnippet(text, query)

  return (
    <span className="line-clamp-2 text-xs leading-relaxed text-muted-foreground">
      {before}
      {match && (
        <mark className="rounded-sm bg-foreground/10 px-0.5 text-foreground">
          {match}
        </mark>
      )}
      {after}
    </span>
  )
}
