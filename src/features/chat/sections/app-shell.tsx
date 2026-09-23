"use client"

import type { ReactNode } from "react"
import { useState } from "react"
import { TooltipProvider } from "@/components/ui/tooltip"
import {
  type Profile,
  type SettingsTab,
  UserMenu,
  findProvider
} from "@/features/user"
import { ChatSidebar } from "../components/sidebar/chat-sidebar"
import { useChatList } from "../hooks/use-chat-list"
import { useModels } from "../hooks/use-models"
import type { ModelInfo } from "../libs/models"
import type { ChatSummary } from "../types"

/** Lo que el marco le pasa a la pantalla de adentro. */
export interface Shell {
  models: ModelInfo[]
  failedProviders: string[]
  chats: ChatSummary[]
  moveToTop: (id: string, title: string) => void
  rename: (id: string, title: string) => Promise<string | undefined>
  remove: (id: string) => Promise<string | undefined>
  openSidebar: () => void
  openSettings: (tab: SettingsTab) => void
}

interface AppShellProps {
  profile: Profile
  chats: ChatSummary[]
  /** La conversación abierta (se resalta en el sidebar). */
  activeChatId?: string
  onNewChat?: () => void
  /** Tras borrar una conversación (p. ej. para salir de la abierta). */
  onChatDeleted?: (id: string) => void
  children: (shell: Shell) => ReactNode
}

/**
 * El marco de la app: sidebar con las conversaciones, menú de usuario y
 * configuración. El chat y la batalla van dentro.
 */
export function AppShell({
  profile,
  chats: initialChats,
  activeChatId,
  onNewChat,
  onChatDeleted,
  children
}: AppShellProps) {
  const { chats, moveToTop, rename, remove } = useChatList(initialChats)
  const { models, failedProviders } = useModels(profile)
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [settingsTab, setSettingsTab] = useState<SettingsTab | null>(null)

  function openSettings(tab: SettingsTab | null) {
    setSettingsTab(tab)
    setSidebarOpen(false)
  }

  function startNewChat() {
    setSidebarOpen(false)
    onNewChat?.()
  }

  async function removeChat(id: string) {
    const error = await remove(id)
    if (error) return error
    onChatDeleted?.(id)
  }

  return (
    <TooltipProvider delayDuration={300}>
      <div className="flex h-dvh">
        <ChatSidebar
          chats={chats}
          activeId={activeChatId}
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

        {children({
          models,
          failedProviders,
          chats,
          moveToTop,
          rename,
          remove: removeChat,
          openSidebar: () => setSidebarOpen(true),
          openSettings
        })}
      </div>
    </TooltipProvider>
  )
}
