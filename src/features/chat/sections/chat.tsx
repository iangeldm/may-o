"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { TooltipProvider } from "@/components/ui/tooltip"
import { SITE } from "@/config/site"
import {
  type Effort,
  type Profile,
  type SettingsTab,
  UserMenu,
  findProvider
} from "@/features/user"
import { ChatSidebar } from "../components/sidebar/chat-sidebar"
import { useChatList } from "../hooks/use-chat-list"
import { useModels } from "../hooks/use-models"
import type { ChatMessage, ChatSummary } from "../types"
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
  const { chats, moveToTop, rename, remove } = useChatList(initialChats)
  const { models, failedProviders } = useModels(profile)

  const [newChatId, setNewChatId] = useState(() => crypto.randomUUID())
  const [sidebarOpen, setSidebarOpen] = useState(false) // Solo en móvil.
  const [modelId, setModelId] = useState(profile.defaultModel)
  const [effort, setEffort] = useState<Effort>(profile.defaultEffort)
  const [settingsTab, setSettingsTab] = useState<SettingsTab | null>(null)

  const activeId = chatId ?? newChatId

  function openSettings(tab: SettingsTab | null) {
    setSettingsTab(tab)
    setSidebarOpen(false)
  }

  function startNewChat() {
    setSidebarOpen(false)
    if (!chatId) setNewChatId(crypto.randomUUID())
  }

  async function removeChat(id: string) {
    const error = await remove(id)
    if (error) return error

    if (id === activeId) {
      startNewChat()
      router.push(SITE.routes.chat)
    }
  }

  return (
    <TooltipProvider delayDuration={300}>
      <div className="flex h-dvh">
        <ChatSidebar
          chats={chats}
          activeId={activeId}
          open={sidebarOpen}
          onClose={() => setSidebarOpen(false)}
          onNewChat={startNewChat}
          onRename={rename}
          onDelete={removeChat}
          footer={
            <UserMenu
              profile={profile}
              models={models.map((item) => ({
                id: item.id,
                name: `${item.name} · ${findProvider(item.source)?.name ?? item.source}`
              }))}
              settingsTab={settingsTab}
              onSettingsTabChange={openSettings}
            />
          }
        />

        <Conversation
          key={activeId}
          chatId={activeId}
          initialMessages={initialMessages}
          models={models}
          failedProviders={failedProviders}
          modelId={modelId}
          onModelChange={setModelId}
          effort={effort}
          onEffortChange={setEffort}
          hasProvider={profile.providers.length > 0}
          onNeedKey={() => openSettings("providers")}
          onFinished={moveToTop}
          onOpenSidebar={() => setSidebarOpen(true)}
          onNewChat={startNewChat}
          title={chats.find((chat) => chat.id === activeId)?.title}
          onRename={(title) => rename(activeId, title)}
          onDelete={() => removeChat(activeId)}
        />
      </div>
    </TooltipProvider>
  )
}
