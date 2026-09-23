"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { SITE } from "@/config/site"
import type { Effort, Profile } from "@/features/user"
import type { ChatMessage, ChatSummary } from "../types"
import { AppShell } from "./app-shell"
import { Conversation } from "./conversation"

interface ChatProps {
  /** Sin id: conversación nueva (su id se crea aquí una vez, así no cambia al revalidar). */
  chatId?: string
  initialMessages: ChatMessage[]
  chats: ChatSummary[]
  profile: Profile
}

/** Pantalla del chat: sidebar + conversación. Guarda el estado de la pantalla. */
export function Chat({
  chatId,
  initialMessages,
  chats: initialChats,
  profile
}: ChatProps) {
  const router = useRouter()
  const [newChatId, setNewChatId] = useState(() => crypto.randomUUID())
  const [modelId, setModelId] = useState(profile.defaultModel)
  const [effort, setEffort] = useState<Effort>(profile.defaultEffort)

  const activeId = chatId ?? newChatId

  function startNewChat() {
    if (!chatId) setNewChatId(crypto.randomUUID())
  }

  function leaveDeleted(id: string) {
    if (id !== activeId) return
    startNewChat()
    router.push(SITE.routes.chat)
  }

  return (
    <AppShell
      profile={profile}
      chats={initialChats}
      activeChatId={activeId}
      onNewChat={startNewChat}
      onChatDeleted={leaveDeleted}
    >
      {(shell) => (
        <Conversation
          key={activeId}
          chatId={activeId}
          initialMessages={initialMessages}
          models={shell.models}
          failedProviders={shell.failedProviders}
          modelId={modelId}
          onModelChange={setModelId}
          effort={effort}
          onEffortChange={setEffort}
          hasProvider={profile.providers.length > 0}
          onNeedKey={() => shell.openSettings("providers")}
          onFinished={shell.moveToTop}
          onOpenSidebar={shell.openSidebar}
          onNewChat={startNewChat}
          title={shell.chats.find((chat) => chat.id === activeId)?.title}
          onRename={(title) => shell.rename(activeId, title)}
          onDelete={() => shell.remove(activeId)}
        />
      )}
    </AppShell>
  )
}
